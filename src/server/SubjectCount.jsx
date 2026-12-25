import { useResource } from './hooks.js'

// Danh sách môn của server chưa trả sĩ số, nên đọc `total` từ danh sách ghi danh. Khi API có student_count thì dùng luôn.
export function SubjectCount({ id, count, fallback = '' }) {
  const ready = Number.isInteger(count)
  const resource = useResource(ready ? null : `/subjects/${encodeURIComponent(id)}/students?limit=1&offset=0`)
  const total = ready ? count : resource.data?.total
  return total === undefined ? resource.loading ? 'Đang đếm sĩ số…' : fallback : `${total} sinh viên`
}
