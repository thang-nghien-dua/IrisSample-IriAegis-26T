import { attendanceBody, faceRejectionMessage } from './contract.js'
import { unwrap } from './client.js'

// Điểm danh trực tiếp (issue #52) cần API Nhóm 1 nhận subject_id + ảnh rồi tự tìm
// sinh viên trong lớp. API này chưa có: để trống đường dẫn thì dùng kết quả giả,
// không ghi gì lên server. Khi Nhóm 1 chốt, đặt đường dẫn và sửa readIdentify.
export const LIVE_IDENTIFY_PATH = ''
export const liveIdentifyIsMock = () => !LIVE_IDENTIFY_PATH

const clock = () => new Date().toTimeString().slice(0, 8)
const nameOf = student => student?.full_name || student?.student_id || ''

/**
 * Nhận diện một ảnh đã qua 3 bước trong danh sách lớp.
 * recorded: Map student_id → giờ đã ghi nhận (server + lượt trực tiếp này).
 * Trả về { kind: 'recorded' | 'already' | 'unknown' | 'rejected', student?, time?, message? }.
 */
export async function identifyInClass({ api, subjectId, date, image, signal, roster = [], recorded = new Map(), turn = 0 }) {
  if (liveIdentifyIsMock()) return mockIdentify({ roster, recorded, signal, turn })
  const body = new FormData()
  body.set('image', image, 'face.jpg')
  const request = { subject_id: subjectId, checkin_date: date, checkin_time: clock(), uuid: crypto.randomUUID() }
  Object.entries(attendanceBody(request)).forEach(([key, value]) => body.set(key, value))
  try {
    return readIdentify(await api.request(LIVE_IDENTIFY_PATH, { method: 'POST', body, signal }), roster, request.checkin_time)
  } catch (error) {
    if (['FACE_NOT_DETECTED', 'FACE_QUALITY_FAILED'].includes(error.code)) return { kind: 'rejected', message: faceRejectionMessage(error) }
    if (error.status === 404 || ['FACE_VERIFICATION_FAILED', 'STUDENT_NOT_IDENTIFIED', 'FACE_NOT_MATCHED'].includes(error.code)) return { kind: 'unknown' }
    throw error
  }
}

// Dự kiến theo đề xuất gửi Nhóm 1: mã, họ tên, giờ và đã điểm danh trước đó chưa.
function readIdentify(response, roster, fallbackTime) {
  const checkin = unwrap(response, 'checkin') || {}
  const id = response?.student?.student_id || checkin.student_id
  if (!id) return { kind: 'unknown' }
  const student = response?.student || roster.find(row => row.student_id === id) || { student_id: id, full_name: checkin.student_name }
  return { kind: response?.created === false || response?.already_checked_in ? 'already' : 'recorded', student, time: checkin.checkin_time || fallbackTime }
}

/**
 * Kết quả giả: lần lượt từng sinh viên trong lớp; ai đã ghi nhận thì báo đã điểm danh.
 * Có thể đặt trước globalThis.__aegisLiveMock = ['unknown', 'mask', 'SV002', ...] để thử
 * từng trường hợp (dùng trong test Playwright và khi demo).
 */
export async function mockIdentify({ roster, recorded, signal, turn }) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 600)
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Đã hủy', 'AbortError')) }, { once: true })
  })
  const scripted = Array.isArray(globalThis.__aegisLiveMock) ? globalThis.__aegisLiveMock.shift() : undefined
  if (scripted === 'unknown') return { kind: 'unknown' }
  if (scripted === 'mask') return { kind: 'rejected', message: 'Phát hiện đeo khẩu trang. Vui lòng bỏ khẩu trang để lộ rõ mũi và miệng rồi chụp lại.' }
  const student = scripted ? roster.find(row => row.student_id === scripted) : roster.length ? roster[turn % roster.length] : null
  if (!student) return { kind: 'unknown' }
  if (recorded.has(student.student_id)) return { kind: 'already', student, time: recorded.get(student.student_id) }
  return { kind: 'recorded', student, time: clock() }
}

export const liveOutcomeText = outcome => ({
  recorded: { tone: 'success', title: `Đã ghi nhận: ${nameOf(outcome.student)}`, text: `${outcome.student?.student_id} · ${outcome.time}` },
  already: { tone: 'info', title: `${nameOf(outcome.student)} đã điểm danh`, text: `Đã ghi nhận lúc ${outcome.time || '—'}, không ghi thêm lượt.` },
  unknown: { tone: 'danger', title: 'Không nhận ra sinh viên trong lớp', text: 'Không ghi nhận. Người này chưa đăng ký môn hoặc chưa có ảnh mẫu.' },
  rejected: { tone: 'warning', title: 'Ảnh chưa đạt, không ghi nhận', text: outcome.message },
  error: { tone: 'danger', title: 'Chưa nhận diện được', text: outcome.message },
})[outcome.kind]
