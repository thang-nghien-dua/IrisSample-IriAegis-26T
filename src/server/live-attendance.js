import { faceRejectionMessage } from './contract.js'

// Điểm danh trực tiếp (issue #52): gửi mã môn + ảnh vừa qua 3 bước, server Nhóm 1 tự tìm
// sinh viên trong lớp và ghi điểm danh. Server tự lấy ngày giờ (UTC+7), nên chỉ dùng cho hôm nay.
export const LIVE_IDENTIFY_PATH = '/attendance/face/identify'
// Nhận diện trong cả lớp chậm hơn so khớp một người, nên chờ lâu hơn mặc định 20 giây.
export const LIVE_IDENTIFY_TIMEOUT = 60000

const NOT_IN_CLASS = ['FACE_MISMATCH', 'FACE_VERIFICATION_FAILED', 'FACE_NOT_MATCHED']
const BAD_PHOTO = ['FACE_NOT_DETECTED', 'FACE_QUALITY_FAILED', 'INVALID_IMAGE']
// Lớp chưa có sinh viên hoặc dữ liệu khuôn mặt: quét lại cũng không được, phải dừng.
const CLASS_NOT_READY = ['NOT_ENROLLED', 'MISSING_VECTOR_512', 'MISSING_MODEL_512', 'MODEL_MISMATCH']
const CLASS_NOT_READY_MESSAGE = 'Chưa có sinh viên nào trong môn này có ảnh khuôn mặt dùng được. Vào Sinh viên, đăng ký (hoặc chụp lại) ảnh khuôn mặt cho sinh viên của môn, rồi mở lại điểm danh trực tiếp.'
const nameOf = student => student?.full_name || student?.student_id || ''

/**
 * Nhận diện một ảnh đã qua 3 bước trong danh sách lớp. Luôn trả về một kết quả, không ném lỗi:
 * - recorded | already: có người, `student`, `time`
 * - unknown | ambiguous | not-enrolled | rejected | spoof: không ghi nhận, quét người tiếp theo
 * - stopped: không quét tiếp được (lớp chưa sẵn sàng, hết phiên, không có quyền, không thấy môn)
 * - error: server lỗi, mất mạng hoặc quá giờ. Không báo thành công; chờ giảng viên bấm quét tiếp.
 */
export async function identifyInClass({ api, subjectId, image, signal, roster = [] }) {
  const body = new FormData()
  body.set('image', image, 'face.jpg')
  body.set('subject_id', subjectId)
  try {
    return readIdentify(await api.request(LIVE_IDENTIFY_PATH, { method: 'POST', body, signal, timeout: LIVE_IDENTIFY_TIMEOUT }), roster)
  } catch (error) {
    if (signal?.aborted) throw error
    return readFailure(error)
  }
}

function readFailure(error) {
  const { status, code } = error
  if (status === 401) return { kind: 'stopped', message: 'Phiên đăng nhập đã hết. Đăng nhập lại rồi mở điểm danh trực tiếp.' }
  if (CLASS_NOT_READY.includes(code)) return { kind: 'stopped', message: CLASS_NOT_READY_MESSAGE }
  if ([403, 404, 405].includes(status)) return { kind: 'stopped', message: error.message }
  if (code === 'MULTIPLE_FACES') return { kind: 'rejected', message: 'Có nhiều khuôn mặt trong ảnh. Chỉ để một người trong khung hình.' }
  if (code === 'FACE_QUALITY_FAILED' && error.details?.reason === 'SPOOF_DETECTED') return { kind: 'spoof', message: error.message }
  if (BAD_PHOTO.includes(code)) return { kind: 'rejected', message: faceRejectionMessage(error) }
  if (code === 'AMBIGUOUS_MATCH') return { kind: 'ambiguous' }
  if (code === 'STUDENT_NOT_ENROLLED') return { kind: 'not-enrolled', message: error.message }
  if (NOT_IN_CLASS.includes(code)) return { kind: 'unknown' }
  // 5xx, mất mạng, quá giờ, hoặc web gửi thiếu dữ liệu (VALIDATION_ERROR, MISSING_IMAGE).
  return { kind: 'error', message: error.message || 'Không kết nối được server.' }
}

function readIdentify(response, roster) {
  const id = response?.student_id || response?.checkin?.student_id
  if (!id) return { kind: 'unknown' }
  const student = { ...roster.find(row => row.student_id === id), student_id: id, ...(response.full_name ? { full_name: response.full_name } : {}) }
  const already = response.already_checked_in === true || response.created === false
  return { kind: already ? 'already' : 'recorded', student, time: response.checkin_time || response.checkin?.checkin_time || '—' }
}

/** Camera làm gì sau kết quả: dừng hẳn, giữ camera chờ bấm quét tiếp, hoặc tự sang người tiếp theo. */
export const liveNextStep = outcome => outcome.kind === 'stopped' ? { stop: true } : outcome.kind === 'error' ? { hold: true } : null

export const liveOutcomeText = (outcome, { spoofCount = 0 } = {}) => ({
  recorded: { tone: 'success', title: `Đã ghi nhận: ${nameOf(outcome.student)}`, text: `${outcome.student?.student_id} · ${outcome.time}` },
  already: { tone: 'info', title: `${nameOf(outcome.student)} đã điểm danh`, text: `Đã ghi nhận lúc ${outcome.time || '—'}, không ghi thêm lượt.` },
  unknown: { tone: 'danger', title: 'Không nhận ra sinh viên trong lớp', text: 'Không ghi nhận. Người này chưa đăng ký môn hoặc chưa có ảnh mẫu.' },
  'not-enrolled': { tone: 'danger', title: 'Sinh viên chưa đăng ký môn này', text: `Không ghi nhận. ${outcome.message || ''}`.trim() },
  ambiguous: { tone: 'warning', title: 'Chưa chắc là ai, không ghi nhận', text: 'Khuôn mặt giống nhiều sinh viên. Nhìn thẳng, đứng gần hơn rồi thử lại, hoặc điểm danh từng người.' },
  rejected: { tone: 'warning', title: 'Ảnh chưa đạt, không ghi nhận', text: outcome.message },
  spoof: { tone: 'danger', title: 'Server nghi là ảnh giả, không ghi nhận',
    text: spoofCount >= 2 ? `${outcome.message || ''} Nếu đây là người thật, hãy dùng điểm danh thủ công cho người này.`.trim() : outcome.message || 'Hãy dùng khuôn mặt trực tiếp và thử lại.' },
  stopped: { tone: 'danger', title: 'Đã dừng điểm danh trực tiếp', text: outcome.message },
  error: { tone: 'danger', title: 'Chưa nhận diện được, chưa ghi nhận', text: `${outcome.message} Bấm "Quét tiếp" để thử lại; gửi lại không tạo thêm lượt.` },
})[outcome.kind]
