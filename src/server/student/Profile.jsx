import { EmptyState, PageHeader } from '../../ui'

// Issue #102: thay phần "Đang làm" bằng nội dung trang. Đường dẫn và menu đã khai báo sẵn ở pages.js.
export default function StudentProfile() {
  return <>
    <PageHeader title="Thông tin cá nhân" />
    <EmptyState title="Đang làm">Trang này chưa có nội dung.</EmptyState>
  </>
}
