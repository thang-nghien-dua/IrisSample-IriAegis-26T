import { useEffect, useRef, useState } from 'react'
import PortalShell from '../portal/PortalShell.jsx'
import LogoutDialog from './LogoutDialog.jsx'
import { useServer } from './Session.jsx'
import { STUDENT_GROUPS, STUDENT_PAGES } from './student/pages.js'
import { PasswordReminder } from './student/Password.jsx'

/** Khung của sinh viên: menu riêng, không có màn quản lý. Đường dẫn lạ hoặc của giảng viên đều về trang điểm danh QR. */
export default function StudentPortal({ page, code, connection }) {
  const { student } = useServer(), [leaving, setLeaving] = useState(false), main = useRef(null)
  const { id, Page } = STUDENT_PAGES.find(item => item.id === page) || STUDENT_PAGES[0]
  useEffect(() => { main.current?.querySelector('h1')?.focus({ preventScroll: true }) }, [id])
  return <PortalShell items={STUDENT_PAGES} groups={STUDENT_GROUPS} homeHref="#/app/student" settingsHref={null} activeId={id} connection={connection} actor={{ name: student.full_name || student.student_id, role: 'STUDENT' }} onLogout={() => setLeaving(true)}>
    {id !== 'password' && <PasswordReminder />}
    <div ref={main} key={id}><Page code={code} /></div>
    {leaving && <LogoutDialog onClose={() => setLeaving(false)} />}
  </PortalShell>
}
