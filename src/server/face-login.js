import { ApiError } from './client.js'
import { faceRejectionMessage } from './contract.js'

// Đăng nhập giảng viên bước 2 (issue #53). Server chỉ so một tấm ảnh với khuôn mặt đã đăng ký,
// không kiểm tra 3 bước, nên web chỉ gửi ảnh của lượt vừa qua đủ 3 bước.
export const FACE_LOGIN_PATH = '/auth/face-verify'
export const FACE_LOGIN_TIMEOUT = 60000
export const NO_FACE_ENROLLED_MESSAGE = 'Tài khoản chưa đăng ký khuôn mặt nên chưa đăng nhập được. Liên hệ Super Admin để đăng ký khuôn mặt.'

const BAD_PHOTO = ['FACE_NOT_DETECTED', 'FACE_QUALITY_FAILED', 'INVALID_IMAGE']

/** Chỉ nhận khi server báo khớp rõ ràng và cấp đủ hai token. */
export function readFaceLogin(result) {
  if (result?.matched !== true) throw new ApiError('Khuôn mặt không khớp với tài khoản.', 200, 'FACE_VERIFICATION_FAILED')
  if (!result.access_token || !result.refresh_token) throw new ApiError('Phản hồi xác thực khuôn mặt thiếu token.', 200, 'INVALID_RESPONSE')
  return result
}

/** restart: token tạm không dùng được nữa, phải nhập lại mật khẩu. Còn lại quét lại từ bước 1. */
export function faceLoginFailure(error) {
  const { status, code, details } = error
  if (code === 'TOO_MANY_FACE_ATTEMPTS') return { restart: true, message: 'Khuôn mặt không khớp quá số lần cho phép. Nhập lại mật khẩu để thử tiếp.' }
  if (status === 401) return { restart: true, message: 'Đã quá thời gian quét mặt. Nhập lại mật khẩu để thử tiếp.' }
  if (status === 403) return { restart: true, message: error.message }
  if (code === 'FACE_VERIFICATION_FAILED') {
    const left = details?.remaining_attempts
    return { restart: false, message: `Khuôn mặt không khớp với tài khoản.${Number.isFinite(left) ? ` Còn ${left} lần thử.` : ''}` }
  }
  if (code === 'MULTIPLE_FACES') return { restart: false, message: 'Có nhiều khuôn mặt trong ảnh. Chỉ để một người trong khung hình.' }
  if (BAD_PHOTO.includes(code)) return { restart: false, message: faceRejectionMessage(error) }
  return { restart: false, message: error.message || 'Chưa so được khuôn mặt. Hãy thử lại.' }
}
