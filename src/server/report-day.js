// Ghép danh sách ghi danh với lượt điểm danh của cùng môn và ngày.
export function dailyReportRows(students, receipts, subjectId, date) {
  const byStudent = new Map()
  for (const receipt of receipts) {
    if (!byStudent.has(String(receipt.student_id))) byStudent.set(String(receipt.student_id), receipt)
  }
  return students.map(student => {
    const receipt = byStudent.get(String(student.student_id))
    return {
      student_id: student.student_id,
      student_name: student.full_name || receipt?.student_name || student.student_id,
      subject_id: subjectId,
      checkin_date: date,
      checkin_id: receipt?.checkin_id,
      checkin_time: receipt?.checkin_time,
    }
  })
}
