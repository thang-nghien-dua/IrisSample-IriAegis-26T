export const MAX_ENROLL = 100

// Nhận mỗi dòng một mã hoặc cách nhau bằng dấu phẩy, chấm phẩy, khoảng trắng.
export function parseStudentIds(text) {
  const all = String(text || '').split(/[\s,;]+/).filter(Boolean)
  const ids = [...new Set(all)]
  return { ids, duplicates: all.length - ids.length }
}
