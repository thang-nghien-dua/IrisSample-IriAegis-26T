import { EmptyState, PageHeader } from '../../ui'

// Issue #101: thay phần "Đang làm" bằng nội dung trang. Đường dẫn và menu đã khai báo sẵn ở pages.js.
export default function StudentHistory() {
  return <>
    <PageHeader title="Lịch sử điểm danh" />
    <EmptyState title="Đang làm">Trang này chưa có nội dung.</EmptyState>
  </>
}
