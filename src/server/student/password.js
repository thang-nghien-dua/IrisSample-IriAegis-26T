// Issue #99: quy tắc đổi mật khẩu của sinh viên, theo POST /student/me/change-password của Nhóm 1.
export const STUDENT_PASSWORD_PATH = '/student/me/change-password'
export const STUDENT_PASSWORD_HREF = '#/app/student/password'
export const PASSWORD_MIN = 6, PASSWORD_MAX = 128
export const PASSWORD_CHANGED_MESSAGE = 'Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.'

/** Kiểm tra trước khi gửi, để sinh viên sửa ngay mà không phải chờ server. Trả câu báo lỗi, hoặc chuỗi rỗng nếu hợp lệ. */
export function studentPasswordProblem(current, next, repeat) {
  if (!current) return 'Nhập mật khẩu hiện tại.'
  if (next !== next.trim()) return 'Mật khẩu mới không được có khoảng trắng ở đầu hoặc cuối.'
  if (next.length < PASSWORD_MIN) return `Mật khẩu mới phải có ít nhất ${PASSWORD_MIN} ký tự.`
  if (next.length > PASSWORD_MAX) return `Mật khẩu mới tối đa ${PASSWORD_MAX} ký tự.`
  if (next === current) return 'Mật khẩu mới phải khác mật khẩu hiện tại.'
  if (next !== repeat) return 'Hai ô mật khẩu mới chưa giống nhau.'
  return ''
}

/** Server chỉ nhận đúng hai trường này; gửi thêm trường khác sẽ bị VALIDATION_ERROR. */
export const studentPasswordBody = (current, next) => ({ old_password: current, new_password: next })

const MESSAGES = {
  INVALID_OLD_PASSWORD: 'Mật khẩu hiện tại không đúng.',
  SAME_PASSWORD: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  VALIDATION_ERROR: `Mật khẩu mới phải từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự, không có khoảng trắng ở đầu hoặc cuối.`,
}
/** Câu báo dễ hiểu cho lỗi server trả về. Lỗi khác (mất mạng, server lỗi) giữ nguyên câu của client. */
export function studentPasswordFailure(error) {
  return MESSAGES[error?.code] || error?.message || 'Chưa đổi được mật khẩu. Vui lòng thử lại.'
}

/** Ưu tiên GET /student/me (mới nhất), chưa tải được thì dùng cờ trong phản hồi đăng nhập. */
export function mustChangePassword(me, student) {
  const fresh = me?.student?.must_change_password
  return typeof fresh === 'boolean' ? fresh : student?.must_change_password === true
}
