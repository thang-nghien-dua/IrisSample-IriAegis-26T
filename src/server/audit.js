// Mã hành động do server Nhóm 1 ghi. Mã chưa có tên tiếng Việt thì hiện nguyên mã.
export const AUDIT_ACTIONS = {
  STUDENT_CREATE: 'Thêm sinh viên', STUDENT_UPDATE: 'Sửa sinh viên', STUDENT_DELETE: 'Xóa sinh viên',
  SUBJECT_CREATE: 'Thêm môn học', SUBJECT_UPDATE: 'Sửa môn học', SUBJECT_DELETE: 'Xóa môn học',
  ENROLLMENT_CREATE: 'Ghi danh', ENROLLMENT_DELETE: 'Hủy ghi danh',
  ATTENDANCE_RECORD: 'Điểm danh thủ công', ATTENDANCE_FACE: 'Điểm danh khuôn mặt', ATTENDANCE_IDENTIFY: 'Điểm danh trực tiếp', CHECKIN_DELETE: 'Xóa lượt điểm danh',
  ADMIN_CREATE: 'Thêm tài khoản', ADMIN_UPDATE: 'Sửa tài khoản', ADMIN_DELETE: 'Xóa tài khoản',
  ADMIN_FACE_REGISTER: 'Đăng ký khuôn mặt giảng viên', ADMIN_FACE_LOGIN: 'Đăng nhập bằng khuôn mặt', ADMIN_FACE_VERIFY: 'So khớp khuôn mặt giảng viên',
  SYSTEM_BACKUP_CREATE: 'Tạo bản sao lưu', SYSTEM_BACKUP_DELETE: 'Xóa bản sao lưu', SYSTEM_BACKUP_RESTORE: 'Khôi phục dữ liệu',
  DEMO_DATA_SEED: 'Nạp dữ liệu demo',
}
const TARGETS = { STUDENT: 'Sinh viên', SUBJECT: 'Môn', ENROLLMENT: 'Ghi danh', CHECKIN: 'Lượt điểm danh', ADMIN: 'Tài khoản', DATABASE: 'Dữ liệu' }

export const auditAction = action => AUDIT_ACTIONS[action] || action || '—'
export const auditActor = row => row.actor_type === 'SYSTEM' ? 'Hệ thống' : `${row.actor_type === 'STUDENT' ? 'Sinh viên ' : ''}${row.actor_id || '—'}`
// Đối tượng ghi danh có dạng mã môn/mã sinh viên; server ghi UNKNOWN khi không xác định được.
export function auditTarget(row) {
  const id = !row.target_id || row.target_id === 'UNKNOWN' ? 'không xác định' : row.target_id
  if (row.target_type === 'ENROLLMENT' && id.includes('/')) {
    const [subject, ...student] = id.split('/')
    return `Sinh viên ${student.join('/')} · Môn ${subject}`
  }
  return `${TARGETS[row.target_type] || row.target_type || ''} ${id}`.trim()
}
