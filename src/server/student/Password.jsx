import { EmptyState, PageHeader } from '../../ui'

// Issue #99: thay phần "Đang làm" bằng nội dung trang. Đường dẫn và menu đã khai báo sẵn ở pages.js.
export default function StudentPassword() {
  return <>
    <PageHeader title="Đổi mật khẩu" />
    <EmptyState title="Đang làm">Trang này chưa có nội dung.</EmptyState>
  </>
}
