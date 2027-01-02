import { EmptyState, PageHeader } from '../../ui'

// Issue #103: thay phần "Đang làm" bằng nội dung trang. Đường dẫn và menu đã khai báo sẵn ở pages.js.
export default function StudentFace() {
  return <>
    <PageHeader title="Khuôn mặt của tôi" />
    <EmptyState title="Đang làm">Trang này chưa có nội dung.</EmptyState>
  </>
}
