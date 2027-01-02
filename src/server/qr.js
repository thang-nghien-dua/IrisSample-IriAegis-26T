// Điểm danh bằng mã QR. Server Nhóm 1 sinh mã "IRIQR1.<mã phiên>.<chu kỳ 15 giây>.<chữ ký HMAC>",
// web chỉ bọc mã đó vào một đường dẫn để camera điện thoại mở được. Khóa ký nằm ở server,
// nên web không tự tạo hay kiểm tra mã; server quyết định mã còn hạn, đúng môn, đúng giờ.
export const QR_SESSIONS_PATH = '/attendance/qr/sessions'
export const QR_SCAN_PATH = '/student/me/qr-scan'
export const QR_CHECKIN_PATH = '/student/me/qr-checkin'
export const QR_CHECKIN_TIMEOUT = 60000

const CODE = /IRIQR1\.[a-f0-9]{32}\.[0-9]{1,12}\.[a-f0-9]{64}(?![a-f0-9])/

export const qrLink = (code, { origin, pathname }) => `${origin}${pathname}#/app/qr?code=${code}`

/** Nhận cả đường dẫn của web lẫn mã trần do ứng dụng Android hiện. Chỉ lấy mã, không mở đường dẫn lạ. */
export const readQrCode = text => CODE.exec(String(text || ''))?.[0] || ''

/** Điện thoại không mở được địa chỉ chỉ có trên máy giảng viên. */
export const isLocalAddress = hostname => /^(localhost|127(\.\d+){3}|\[?::1\]?)$/.test(hostname)

const SCHEDULE_HINT = 'Mã QR chỉ dùng được đúng ngày học, trong 15 phút đầu giờ hoặc 15 phút sau khi tan học.'
const OPEN_MESSAGES = {
  NOT_CLASS_TIME: `Chưa tới giờ điểm danh của môn này. ${SCHEDULE_HINT}`,
  FORBIDDEN: 'Chỉ giảng viên phụ trách môn mới mở được mã QR.',
  SUBJECT_NOT_FOUND: 'Không tìm thấy môn học này trên server.',
  QR_CLOSED: 'Mã QR đã đóng hoặc đã hết giờ.',
}
/** Lỗi phía giảng viên. retry: mất mạng hoặc server lỗi tạm thời, tự thử lại; còn lại thì dừng. */
export function qrSessionFailure({ status, code, message }) {
  if (!status || status >= 500 || status === 429) return { retry: true, message: 'Mất kết nối server, đang thử lại…' }
  return { retry: false, message: OPEN_MESSAGES[code] || message || 'Không mở được mã QR.' }
}

const STUDENT_MESSAGES = {
  QR_INVALID: 'Đây không phải mã QR điểm danh.',
  QR_EXPIRED: 'Mã QR đã đổi. Quét lại mã đang hiện trên màn hình lớp.',
  TICKET_EXPIRED: 'Đã hết thời gian quét mặt hoặc giảng viên đã đóng mã. Quét lại mã QR.',
  NOT_ENROLLED: 'Bạn không có trong danh sách lớp của môn này.',
  NOT_CLASS_TIME: `Chưa tới giờ điểm danh. ${SCHEDULE_HINT}`,
  FACE_NOT_REGISTERED: 'Bạn chưa đăng ký ảnh khuôn mặt. Báo giảng viên để đăng ký.',
  CHECKIN_CANCELLED: 'Lượt điểm danh hôm nay của bạn đã bị giảng viên hủy. Liên hệ giảng viên.',
  TOO_MANY_ATTEMPTS: 'Khuôn mặt không khớp quá 5 lần. Nhờ giảng viên điểm danh cho bạn.',
  FACE_NOT_DETECTED: 'Không thấy rõ khuôn mặt trong ảnh. Hãy quét lại.',
  INVALID_FACE: 'Ảnh khuôn mặt chưa dùng được. Hãy quét lại.',
  MULTIPLE_FACES: 'Có nhiều khuôn mặt trong ảnh. Chỉ để một người trong khung hình.',
  FACE_SERVICE_ERROR: 'Server chưa so được khuôn mặt. Hãy thử lại.',
  QR_UNAVAILABLE: 'Server điểm danh đang bận. Hãy thử lại.',
}
// Các API QR chỉ trả mã lý do, không kèm câu tiếng Việt như API nhận diện trong lớp.
const QUALITY_MESSAGES = [
  [/SPOOF/, 'Server nghi là ảnh giả. Dùng khuôn mặt trực tiếp và quét lại.'],
  [/MASK|CLOTH|MOUTH|NOSE/, 'Mũi hoặc miệng đang bị che. Bỏ khẩu trang, khăn rồi quét lại.'],
  [/SUNGLASSES|EYE/, 'Chưa thấy rõ hai mắt. Tháo kính râm, mở mắt rồi quét lại.'],
  [/OCCLU|COVER/, 'Khuôn mặt đang bị che. Bỏ vật che rồi quét lại.'],
  [/DARK|BRIGHT|LIGHT/, 'Ánh sáng chưa phù hợp. Đứng nơi sáng đều rồi quét lại.'],
  [/BLUR|FOCUS/, 'Ảnh bị mờ. Giữ yên điện thoại rồi quét lại.'],
]
const FACE_RETRY = ['FACE_NOT_MATCHED', 'FACE_NOT_DETECTED', 'INVALID_FACE', 'MULTIPLE_FACES', 'FACE_QUALITY_FAILED', 'FACE_SERVICE_ERROR', 'QR_UNAVAILABLE']

/** Lỗi phía sinh viên. retryFace: vé còn dùng được, quét lại mặt; ngược lại phải quay về quét mã. */
export function studentQrFailure(error) {
  const { status, code, details } = error
  if (code === 'FACE_NOT_MATCHED') {
    const left = details?.attempts_left
    if (left === 0) return { retryFace: false, message: STUDENT_MESSAGES.TOO_MANY_ATTEMPTS }
    return { retryFace: true, message: `Khuôn mặt không khớp với tài khoản.${Number.isFinite(left) ? ` Còn ${left} lần thử.` : ''}` }
  }
  if (code === 'FACE_QUALITY_FAILED') {
    const known = QUALITY_MESSAGES.find(([pattern]) => pattern.test(details?.reason || ''))
    return { retryFace: true, message: known?.[1] || 'Ảnh khuôn mặt chưa đạt. Nhìn thẳng, đứng nơi đủ sáng rồi quét lại.' }
  }
  return { retryFace: !status || FACE_RETRY.includes(code), message: STUDENT_MESSAGES[code] || error.message || 'Chưa điểm danh được. Hãy thử lại.' }
}
