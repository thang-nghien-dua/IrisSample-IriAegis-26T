export const MAX_ENROLL = 100

// Nhận mỗi dòng một mã hoặc cách nhau bằng dấu phẩy, chấm phẩy, khoảng trắng.
export function parseStudentIds(text) {
  const all = String(text || '').split(/[\s,;]+/).filter(Boolean)
  const ids = [...new Set(all)]
  const repeated = ids.filter(id => all.indexOf(id) !== all.lastIndexOf(id))
  return { ids, total: all.length, duplicates: all.length - ids.length, repeated }
}
