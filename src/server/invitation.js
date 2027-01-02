// Server Nhóm 1 tự tạo tài khoản khi thêm sinh viên có email và trả invitation_status.
// not_configured và mail_failed: tài khoản đã có nhưng không ai biết mật khẩu, nên phải đặt lại.
const RESET_HINT = 'Nhờ quản trị hệ thống đặt lại mật khẩu rồi báo cho sinh viên.'
const NOTICES = {
  sent: email => ({ tone: 'success', title: 'Đã gửi email tài khoản', children: `Tài khoản và mật khẩu đăng nhập đã được gửi tới ${email}.` }),
  no_email: () => ({ tone: 'warning', title: 'Chưa tạo tài khoản đăng nhập', children: 'Sinh viên chưa có email nên chưa đăng nhập được.' }),
  not_configured: () => ({ tone: 'warning', title: 'Chưa gửi được email', children: `Tài khoản đã tạo nhưng server chưa bật gửi email. ${RESET_HINT}` }),
  mail_failed: email => ({ tone: 'warning', title: 'Chưa gửi được email', children: `Tài khoản đã tạo nhưng không gửi được email tới ${email}. ${RESET_HINT}` }),
  conflict: () => ({ tone: 'warning', title: 'Chưa tạo tài khoản đăng nhập', children: 'Sinh viên hoặc email này đã có tài khoản từ trước. Hồ sơ sinh viên vẫn được lưu.' }),
  failed: () => ({ tone: 'warning', title: 'Chưa tạo được tài khoản đăng nhập', children: 'Hồ sơ sinh viên vẫn được lưu. Nhờ quản trị hệ thống tạo tài khoản cho sinh viên.' }),
}
// Server cũ không trả trạng thái, hoặc trạng thái lạ: không đoán kết quả gửi email.
export function invitationNotice(result, submitted) {
  const status = result?.invitation_status
  return Object.hasOwn(NOTICES, status) ? NOTICES[status](submitted?.email || 'email đã nhập') : null
}
