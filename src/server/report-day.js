import { normalizeTimeSlot, parseSemesterDate } from './validation.js'

const STATUS_LABEL = {
  present: 'Có mặt',
  pending: 'Chưa điểm danh',
  absent: 'Vắng',
}
export const reportStatusLabel = row => STATUS_LABEL[row.status] + (row.enrolled ? '' : ' (ngoài danh sách lớp)')

// Chỉ kết luận vắng khi lịch hợp lệ và buổi học đã kết thúc theo giờ Việt Nam.
export function sessionFinished(subject, date, now = Date.now()) {
  if (!subject || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false
  const day = parseSemesterDate(date)
  const start = parseSemesterDate(subject.semester_start_date)
  const end = parseSemesterDate(subject.semester_end_date)
  const slot = normalizeTimeSlot(subject.time_slot).value?.match(/^(Thứ [2-7]|Chủ nhật) - (\d{2}:\d{2}) đến (\d{2}:\d{2})$/)
  if (!day || !start || !end || !slot || day < start || day > end) return false
  const weekday = day.getUTCDay() === 0 ? 'Chủ nhật' : 'Thứ ' + (day.getUTCDay() + 1)
  if (weekday !== slot[1]) return false
  const endsAt = Date.parse(date + 'T' + slot[3] + ':00+07:00')
  return Number.isFinite(endsAt) && now >= endsAt
}

// Ghép danh sách ghi danh với lượt điểm danh của cùng môn và ngày.
// Hủy ghi danh vẫn giữ lịch sử, nên lượt của người không còn trong danh sách được xếp cuối chứ không bỏ.
export function dailyReportRows(students, receipts, subjectId, date, subject, now = Date.now()) {
  const byStudent = new Map()
  for (const receipt of receipts) {
    if (!byStudent.has(String(receipt.student_id))) byStudent.set(String(receipt.student_id), receipt)
  }
  const finished = sessionFinished(subject, date, now)
  const enrolledIds = new Set(students.map(student => String(student.student_id)))
  const others = [...byStudent.values()].filter(receipt => !enrolledIds.has(String(receipt.student_id)))
  return [...students, ...others].map(student => {
    const receipt = byStudent.get(String(student.student_id))
    return {
      student_id: student.student_id,
      student_name: student.full_name || receipt?.student_name || receipt?.full_name || student.student_id,
      enrolled: enrolledIds.has(String(student.student_id)),
      subject_id: subjectId,
      checkin_date: date,
      checkin_id: receipt?.checkin_id,
      checkin_time: receipt?.checkin_time,
      status: receipt ? 'present' : finished ? 'absent' : 'pending',
    }
  })
}
