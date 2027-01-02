import { ApiError } from './client.js'

export const STUDENT_FACE_PATH = '/student/me/face'
export const STUDENT_FACE_REQUEST_PATH = '/student/me/face-request'
export const FACE_REQUEST_TIMEOUT = 60000
export const MAX_FACE_PHOTO = 5 * 1024 * 1024
export const subjectFaceRequestsPath = subjectId => `/subjects/${encodeURIComponent(subjectId)}/face-requests`
export const faceRequestPhotoPath = (subjectId, requestId) => `${subjectFaceRequestsPath(subjectId)}/${encodeURIComponent(requestId)}/photo`

// pending là yêu cầu chưa hết hạn theo đồng hồ server; không suy diễn thời hạn hay lượt từ đồng hồ máy.
export function studentFaceStatus(data) {
  if (!data || ['pending', 'needs_update', 'registered'].some(key => typeof data[key] !== 'boolean')) return null
  if (data.pending) return 'pending'
  if (data.needs_update) return 'update'
  return data.registered ? 'registered' : 'new'
}

export function studentFaceBody(frame) {
  if (!(frame instanceof Blob) || frame.type !== 'image/jpeg' || !frame.size || frame.size > MAX_FACE_PHOTO) {
    throw new Error('Ảnh phải là JPEG không quá 5 MiB. Vui lòng quét lại.')
  }
  const body = new FormData()
  body.set('photo', frame, 'face.jpg')
  return body
}

export async function submitStudentFace(api, frame, signal) {
  const result = await api.request(STUDENT_FACE_REQUEST_PATH, {
    method: 'POST', body: studentFaceBody(frame), signal, timeout: FACE_REQUEST_TIMEOUT,
  })
  if (result?.pending !== true) throw new ApiError('Server chưa xác nhận yêu cầu. Kiểm tra trạng thái trước khi gửi lại.', 0, 'INVALID_RESPONSE')
  return result
}

const QUALITY_MESSAGES = [
  [/BLUR|FOCUS/i, 'Ảnh bị mờ. Giữ yên điện thoại rồi quét lại.'],
  [/MASK|CLOTH|MOUTH|NOSE/i, 'Mũi hoặc miệng bị che. Bỏ vật che rồi quét lại.'],
  [/SUNGLASSES|EYE/i, 'Chưa thấy rõ hai mắt. Tháo kính râm, mở mắt rồi quét lại.'],
  [/OCCLU|COVER/i, 'Khuôn mặt bị che. Bỏ vật che rồi quét lại.'],
  [/DARK|BRIGHT|LIGHT/i, 'Ánh sáng chưa phù hợp. Đứng nơi sáng đều rồi quét lại.'],
  [/SPOOF/i, 'Ảnh chưa đạt kiểm tra người thật. Vui lòng quét lại.'],
  [/POSE|ANGLE|FRONTAL|TURN/i, 'Góc mặt chưa phù hợp. Nhìn thẳng vào camera rồi quét lại.'],
  [/SMALL|FAR|SIZE/i, 'Khuôn mặt chưa đủ rõ trong khung. Vui lòng quét lại.'],
]
const FAILURE_MESSAGES = {
  FACE_ALREADY_REGISTERED: 'Khuôn mặt đã được đăng ký. Hãy kiểm tra lại trạng thái.',
  FACE_NOT_DETECTED: 'Không phát hiện khuôn mặt trong ảnh. Vui lòng quét lại.',
  MULTIPLE_FACES: 'Có nhiều khuôn mặt trong ảnh. Chỉ để một người trong khung hình.',
  INVALID_IMAGE: 'Ảnh không hợp lệ. Vui lòng quét lại.',
  FACE_DUPLICATE: 'Khuôn mặt đã thuộc sinh viên khác.',
  RATE_LIMITED: 'Bạn đã hết 5 lượt gửi hôm nay. Hãy thử lại vào ngày mai (giờ Việt Nam).',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
}

export function studentFaceError(error) {
  const code = error?.code
  if (code === 'FACE_QUALITY_FAILED') {
    const reason = String(error.details?.reason || '')
    return QUALITY_MESSAGES.find(([pattern]) => pattern.test(reason))?.[1]
      || `Ảnh khuôn mặt chưa đạt yêu cầu.${reason ? ` Lý do: ${reason}.` : ''} Vui lòng quét lại.`
  }
  if (error?.status === 429) return FAILURE_MESSAGES.RATE_LIMITED
  if (error?.status === 403) return FAILURE_MESSAGES.FORBIDDEN
  return FAILURE_MESSAGES[code] || error?.message || 'Không gửi được yêu cầu. Kiểm tra trạng thái trước khi thử lại.'
}

export function faceDecisionReason(reason) {
  return FAILURE_MESSAGES[reason] || (reason ? `Không xử lý được (${reason}).` : 'Không xử lý được yêu cầu.')
}

export function readFaceRequests(data) {
  if (!Array.isArray(data?.items)) return null
  const ids = new Set()
  for (const row of data.items) {
    if (!row || typeof row.request_id !== 'string' || !row.request_id || ids.has(row.request_id)
      || typeof row.student_id !== 'string' || typeof row.full_name !== 'string'
      || typeof row.requested_at !== 'string' || typeof row.replaces_existing !== 'boolean') return null
    ids.add(row.request_id)
  }
  return data.items
}

export function faceDecisionBody(requestId, action) {
  if (typeof requestId !== 'string' || !requestId || !['approve', 'reject'].includes(action)) throw new Error('Yêu cầu xét duyệt không hợp lệ.')
  return { approve: action === 'approve' ? [requestId] : [], reject: action === 'reject' ? [requestId] : [] }
}

// HTTP 200 có thể chứa lỗi từng sinh viên. Không kết luận thành công chỉ dựa vào HTTP status.
export function readFaceDecision(result) {
  if (!Array.isArray(result?.approved) || !Array.isArray(result?.rejected) || !Array.isArray(result?.failed)
    || result.approved.some(id => typeof id !== 'string') || result.rejected.some(id => typeof id !== 'string')
    || result.failed.some(row => !row || typeof row.reason !== 'string' || (row.student_id !== null && typeof row.student_id !== 'string'))) {
    throw new ApiError('Phản hồi xét duyệt không đầy đủ. Tải lại danh sách trước khi thao tác lại.', 200, 'INVALID_RESPONSE')
  }
  const parts = []
  if (result.approved.length) parts.push(`Đã duyệt ${result.approved.length} yêu cầu.`)
  if (result.rejected.length) parts.push(`Đã từ chối ${result.rejected.length} yêu cầu.`)
  for (const row of result.failed) parts.push(`${row.student_id ? `${row.student_id}: ` : ''}${faceDecisionReason(row.reason)}`)
  if (!parts.length) parts.push('Không có yêu cầu nào được xử lý. Kiểm tra lại danh sách.')
  return { tone: result.failed.length || !result.approved.length && !result.rejected.length ? 'warning' : 'success', message: parts.join(' ') }
}

export function requestedAtLabel(value) {
  const time = new Date(value)
  return Number.isNaN(time.getTime()) ? 'Không rõ thời gian' : new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
  }).format(time)
}
