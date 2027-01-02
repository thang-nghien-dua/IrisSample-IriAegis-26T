import { BookOpen, ClipboardList, QrCode, Settings2, UserCheck, UserCircle } from '../../ui/icons'
import StudentCheckin from './Checkin.jsx'
import StudentCourses from './Courses.jsx'
import StudentFace from './Face.jsx'
import StudentHistory from './History.jsx'
import StudentPassword from './Password.jsx'
import StudentProfile from './Profile.jsx'

/** Các trang của sinh viên, theo thứ tự trong menu. Trang có id "history" mở ở #/app/student/history. */
export const STUDENT_PAGES = [
  { id: 'checkin', href: '#/app/student', label: 'Điểm danh QR', icon: QrCode, Page: StudentCheckin },
  { id: 'history', href: '#/app/student/history', label: 'Lịch sử điểm danh', icon: ClipboardList, Page: StudentHistory },
  { id: 'courses', href: '#/app/student/courses', label: 'Môn đang học', icon: BookOpen, Page: StudentCourses },
  { id: 'profile', href: '#/app/student/profile', label: 'Thông tin cá nhân', icon: UserCircle, Page: StudentProfile },
  { id: 'face', href: '#/app/student/face', label: 'Khuôn mặt của tôi', icon: UserCheck, Page: StudentFace },
  { id: 'password', href: '#/app/student/password', label: 'Đổi mật khẩu', icon: Settings2, Page: StudentPassword },
]
export const STUDENT_GROUPS = [
  ['Học tập', ['checkin', 'history', 'courses']],
  ['Tài khoản', ['profile', 'face', 'password']],
]
