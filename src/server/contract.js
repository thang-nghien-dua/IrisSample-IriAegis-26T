// Follow the delivered Group 1 Python source unless YAML-only testing is requested.
export const API_PROFILE = import.meta.env?.VITE_API_PROFILE || 'legacy-source'
export const legacySource = API_PROFILE === 'legacy-source'
const pick = (values, keys) => Object.fromEntries(keys.filter(key => values[key] !== undefined).map(key => [key, values[key]]))
const nonempty = value => value !== '' && value !== undefined && value !== null

export function loginBody(identifier, password) {
  const value = identifier.trim()
  return { [value.includes('@') ? 'email' : 'username']: value, password }
}
export function resetBody(email, token, password, repeat, profile = API_PROFILE) {
  return profile === 'legacy-source' ? { email, token, new_password: password, confirm_password: repeat } : { email, reset_token: token, new_password: password }
}
export function changePasswordBody(current, password, repeat, profile = API_PROFILE) {
  return profile === 'legacy-source' ? { old_password: current, new_password: password, confirm_password: repeat } : { current_password: current, new_password: password }
}
export function entityBody(entity, values, { editing = false, role = 'ADMIN', subjectId, repeat, profile = API_PROFILE } = {}) {
  const keys = entity === 'courses'
    ? ['subject_id', 'subject_name', 'time_slot', 'instructor_id', 'subject_status', 'semester_start_date', 'semester_end_date', 'credits', 'description']
    : entity === 'admins'
      ? ['email', 'password', 'full_name', 'admin_id', 'admin_code', 'phone', 'role']
      : ['student_id', 'full_name', 'email', 'phone', 'class_name', ...(editing ? [] : ['checkin_password', 'subject_id'])]
  const body = pick(values, keys)
  if (editing) delete body[entity === 'courses' ? 'subject_id' : 'student_id']
  for (const key of ['admin_id', 'admin_code', 'checkin_password', 'subject_id']) if (!nonempty(body[key])) delete body[key]
  if (entity === 'courses') {
    if (role !== 'SUPER_ADMIN') delete body.instructor_id
    else if (!nonempty(body.instructor_id)) delete body.instructor_id
  }
  // Trường tùy chọn mới của server Nhóm 1: thêm mới thì bỏ ô trống, khi sửa thì gửi null để xóa giá trị cũ.
  for (const key of ['credits', 'class_name', ...(entity === 'courses' ? ['description'] : [])]) {
    if (!(key in body)) continue
    const value = String(body[key] ?? '').trim()
    if (value) body[key] = key === 'credits' ? Number(value) : value
    else if (editing) body[key] = null
    else delete body[key]
  }
  if (entity === 'admins') {
    body.role ||= 'ADMIN'
    if (profile === 'legacy-source') { body.role = 'ADMIN'; body.confirm_password = repeat; delete body.admin_id }
  }
  if (entity === 'students' && subjectId && !editing) body.subject_id = subjectId
  return body
}
// PUT /admins/{id}: chỉ gửi trường đã đổi; ADMIN gửi role hoặc is_active sẽ bị server từ chối cả yêu cầu.
export function adminUpdateBody(row, values, role) {
  const keys = ['full_name', 'email', 'admin_code', 'phone', 'date_of_birth', 'gender', 'description', ...(role === 'SUPER_ADMIN' ? ['role', 'is_active'] : [])]
  const body = {}
  for (const key of keys) {
    const value = typeof values[key] === 'string' ? values[key].trim() || null : values[key]
    if (value !== undefined && value !== (row[key] ?? null)) body[key] = value
  }
  if (values.password) body.password = values.password
  return body
}
export function reportBody(from, to) { return Object.fromEntries(Object.entries({ date_from: from, date_to: to }).filter(([, value]) => nonempty(value))) }
export function attendanceBody(values) { return pick(values, ['student_id', 'subject_id', 'checkin_date', 'checkin_time', 'uuid']) }
export function attendanceFaceBody(values, image = 'face.jpg') { return { image, ...attendanceBody(values) } }
export function sortValue(value, profile = API_PROFILE) {
  return profile === 'legacy-source' && value ? `${value.replace(/^-/, '')}:${value.startsWith('-') ? 'desc' : 'asc'}` : value
}
// Group 1 sends Face-service quality rejections (mask, sunglasses, blur...) as FACE_NOT_DETECTED
// with the specific Vietnamese reason in message; FACE_QUALITY_FAILED is the code proposed to Group 1.
export const NO_FACE_MESSAGE = 'Không phát hiện được khuôn mặt trong ảnh. Vui lòng chụp lại.'
export function faceRejectionMessage(error) {
  const reason = String(error?.message || '').replace(/^\s*face[\s-]*service\s*:\s*/i, '').trim()
  const generic = !reason || !/[\u00C0-\u1EF9]/.test(reason)
    || /server|face[\s-]*service|no face|align|không (phát hiện|tìm thấy)( được)? khuôn mặt/i.test(reason)
  return generic ? NO_FACE_MESSAGE : reason
}
