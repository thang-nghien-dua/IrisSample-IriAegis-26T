import { useResource } from './hooks.js'

// Server mới trả sẵn student_count. Server bản cũ chưa có thì đọc `total` từ danh sách ghi danh.
export function SubjectCount({ id, count, fallback = '' }) {
  const ready = Number.isInteger(count)
  const resource = useResource(ready ? null : `/subjects/${encodeURIComponent(id)}/students?limit=1&offset=0`)
  const total = ready ? count : resource.data?.total
  return total === undefined ? resource.loading ? 'Đang đếm sĩ số…' : fallback : `${total} sinh viên`
}
