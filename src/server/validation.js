// Kiểm tra dữ liệu trước khi gửi server (BUG-SRV-001, 002, 003, 005 của Nhóm 6).
// Server Nhóm 1 vẫn phải tự kiểm tra; phần này chỉ chặn sớm và báo lỗi rõ cho người dùng.
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/
const PHONE = /^(0|\+84)\d{9}$/
const NAME = /^[\p{L}\p{M}]+([ .'-][\p{L}\p{M}]+)*\.?$/u
const MIN_YEAR = 2020
const maxYear = () => new Date().getFullYear() + 5

const filled = value => typeof value === 'string' ? value.trim() !== '' : value !== undefined && value !== null

// Nhận DD/MM/YYYY (hoặc YYYY-MM-DD server cũ trả về), trả Date hoặc null nếu sai định dạng hoặc ngày không tồn tại (31/02...).
export function parseSemesterDate(value) {
  const text = String(value || '').trim(), vn = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text), iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!vn && !iso) return null
  const [day, month, year] = vn ? [Number(vn[1]), Number(vn[2]), Number(vn[3])] : [Number(iso[3]), Number(iso[2]), Number(iso[1])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}

function semesterError(value) {
  const date = parseSemesterDate(value)
  if (!date) return 'Ngày không hợp lệ. Nhập đúng dạng DD/MM/YYYY và là ngày có thật.'
  const year = date.getUTCFullYear()
  if (year < MIN_YEAR || year > maxYear()) return `Năm học kỳ phải từ ${MIN_YEAR} đến ${maxYear()}.`
  return ''
}

export function phoneValue(value) { return String(value || '').replace(/[\s.-]/g, '') }

// Trả về { tên_trường: 'thông báo' }; rỗng nghĩa là hợp lệ. Chỉ kiểm tra trường có giá trị.
export function validateEntity(entity, values) {
  const errors = {}
  const text = key => String(values[key] ?? '').trim().replace(/\s+/g, ' ')
  if (filled(values.full_name) && (!NAME.test(text('full_name')) || text('full_name').length < 2 || text('full_name').length > 100)) errors.full_name = 'Họ tên chỉ gồm chữ cái và khoảng trắng, từ 2 đến 100 ký tự.'
  if (filled(values.email) && !EMAIL.test(text('email'))) errors.email = 'Email không đúng định dạng, ví dụ: ten@truong.edu.vn.'
  if (filled(values.phone) && !PHONE.test(phoneValue(values.phone))) errors.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 (hoặc +84).'
  if (entity === 'courses' || entity === 'subjects') {
    for (const key of ['semester_start_date', 'semester_end_date']) if (filled(values[key])) { const error = semesterError(text(key)); if (error) errors[key] = error }
    const start = parseSemesterDate(values.semester_start_date), end = parseSemesterDate(values.semester_end_date)
    if (start && end && !errors.semester_start_date && !errors.semester_end_date && end <= start) errors.semester_end_date = 'Ngày kết thúc phải sau ngày bắt đầu học kỳ.'
  }
  return errors
}

// Kiểm tra mọi dòng CSV trước khi gửi; trả danh sách lỗi dạng "Dòng 3 – Email: ...".
const LABELS = { full_name: 'Họ tên', email: 'Email', phone: 'Số điện thoại', semester_start_date: 'Bắt đầu học kỳ', semester_end_date: 'Kết thúc học kỳ' }
export function validateImportRows(type, rows) {
  return rows.flatMap((row, index) => Object.entries(validateEntity(type, row)).map(([key, message]) => `Dòng ${index + 2} – ${LABELS[key] || key}: ${message}`))
}
