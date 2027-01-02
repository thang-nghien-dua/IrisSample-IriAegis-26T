import { normalizeTimeSlot, parseSemesterDate, SUBJECT_STATUSES } from './validation.js'

// Chỉ đổi chữ hiển thị. Mã vai trò, trạng thái và chuỗi lịch gửi server giữ nguyên.
export const ROLE_LABELS = { SUPER_ADMIN: 'Quản trị hệ thống', ADMIN: 'Giảng viên', STUDENT: 'Sinh viên' }
export const roleLabel = role => ROLE_LABELS[role] || role || 'Chưa cập nhật'
export const ROLE_OPTIONS = [
  { value: 'ADMIN', label: ROLE_LABELS.ADMIN },
  { value: 'SUPER_ADMIN', label: ROLE_LABELS.SUPER_ADMIN },
]
export const statusLabel = status => SUBJECT_STATUSES[status] || status || 'Chưa cập nhật'

const SLOT = /^(.+) - (\d{2}:\d{2}) đến (\d{2}:\d{2})$/
function parseSlot(raw) {
  const match = SLOT.exec(normalizeTimeSlot(raw).value || '')
  return match && { day: match[1], start: match[2], end: match[3] }
}
export function timeSlotLabel(raw) {
  const slot = parseSlot(raw)
  // Lịch cũ sai định dạng vẫn hiện nguyên văn để người dùng biết mà sửa.
  return slot ? `${slot.day}, ${slot.start}–${slot.end}` : String(raw || '').trim() || 'Chưa có lịch học'
}

// Môn có lịch đúng thứ của ngày đang xem và ngày đó nằm trong học kỳ (nếu môn có nhập ngày học kỳ).
export function lessonsOn(subjects, date) {
  const weekday = date.getDay() === 0 ? 'Chủ nhật' : `Thứ ${date.getDay() + 1}`
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return subjects.map(row => ({ row, slot: parseSlot(row.time_slot) })).filter(({ row, slot }) => {
    if (!slot || slot.day !== weekday) return false
    const start = parseSemesterDate(row.semester_start_date), end = parseSemesterDate(row.semester_end_date)
    return !(start && day < start.getTime()) && !(end && day > end.getTime())
  }).sort((a, b) => a.slot.start.localeCompare(b.slot.start))
}

// Danh sách dài thì chỉ hiện hai buổi sắp tới (hoặc đang diễn ra) để ô tìm kiếm không bị đẩy xuống.
export const TODAY_LIMIT = 2
export function nextLessons(lessons, date) {
  const now = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  const next = lessons.findIndex(({ slot }) => slot.end > now)
  const start = Math.min(next < 0 ? lessons.length : next, Math.max(0, lessons.length - TODAY_LIMIT))
  return lessons.slice(start, start + TODAY_LIMIT)
}

// Server chỉ có ngày bắt đầu/kết thúc, không có tên học kỳ, nên lọc theo thời gian.
export const SEMESTER_LABELS = { current: 'Đang diễn ra', upcoming: 'Sắp bắt đầu', ended: 'Đã kết thúc', none: 'Chưa có thời gian' }
export function semesterState(row, date) {
  const start = parseSemesterDate(row.semester_start_date), end = parseSemesterDate(row.semester_end_date)
  if (!start && !end) return 'none'
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  if (start && day < start.getTime()) return 'upcoming'
  return end && day > end.getTime() ? 'ended' : 'current'
}
