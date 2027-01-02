import { useEffect, useRef, useState } from 'react'
import { BookOpen, CalendarCheck, ClipboardList, Database, Home, Mail, Settings2, ShieldCheck, UserCircle, Users } from '../ui/icons'
import { LoadingState, PageHeader } from '../ui'
import PortalShell from '../portal/PortalShell.jsx'
import { ServerProvider, useServer } from './Session.jsx'
import ServerAuth from './Auth.jsx'
import { ServerCatalog, ServerDetail } from './Catalog.jsx'
import { ServerAttendance, ServerReports } from './Attendance.jsx'
import { ServerEmail, ServerProfile, ServerSettings } from './Operations.jsx'
import { ServerHome } from './Home.jsx'
import { useConnection } from './use-connection.js'
import ServerBackups from './Backups.jsx'
import StudentPortal from './StudentPortal.jsx'
import LogoutDialog from './LogoutDialog.jsx'
import ServerAuditLog from './AuditLog.jsx'
import { Unavailable } from './common.jsx'
import './server.css'

function Content({ path }) {
  const { api, actor, student, restoring } = useServer(), connection = useConnection(api), [leaving, setLeaving] = useState(false), main = useRef(null)
  const [route, query = ''] = path.replace(/^#\/?app\/?/, '').split('?'), [page = 'home', rawId] = route.split('/'), params = new URLSearchParams(query)
  let id = ''
  try { id = decodeURIComponent(rawId || '') } catch { /* Invalid route is handled as missing record. */ }
  useEffect(() => { main.current?.querySelector('h1')?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [path, actor])
  useEffect(() => { setLeaving(false) }, [actor?.admin_id])
  if (restoring) return <div className="aegis-ui"><LoadingState label="Đang khôi phục phiên đăng nhập…" /></div>
  if (student) return <StudentPortal page={page === 'student' ? id : ''} connection={connection.status} code={page === 'qr' ? params.get('code') || '' : ''} />
  if (!actor) return <ServerAuth key={page} page={page} />
  const nav = [['home', 'Môn phụ trách', Home], ['courses', 'Môn học', BookOpen], ['students', 'Sinh viên', Users], ['attendance', 'Điểm danh', CalendarCheck], ['reports', 'Lịch sử & báo cáo', ClipboardList], ['email', 'Gửi báo cáo', Mail], ...(actor.role === 'SUPER_ADMIN' ? [['admins', 'Tài khoản & phân quyền', ShieldCheck], ['backups', 'Sao lưu & khôi phục', Database], ['audit', 'Nhật ký thao tác', ClipboardList]] : []), ['profile', 'Hồ sơ của tôi', UserCircle], ['settings', 'Kết nối', Settings2]]
  let content
  if (actor.is_first_login === 1) content = <ServerProfile required />
  else if (page === 'admins' && actor.role !== 'SUPER_ADMIN') content = <><PageHeader title="Không có quyền truy cập" /><Unavailable title="Chỉ Quản trị hệ thống được quản lý tài khoản">Xem và sửa thông tin của bạn tại <a href="#/app/profile">Hồ sơ của tôi</a>.</Unavailable></>
  else if (page === 'backups') content = actor.role === 'SUPER_ADMIN' ? <ServerBackups /> : <><PageHeader title="Không có quyền truy cập" /><Unavailable title="Chỉ Quản trị hệ thống được sao lưu và khôi phục">Liên hệ Quản trị hệ thống nếu cần khôi phục dữ liệu.</Unavailable></>
  else if (page === 'audit') content = actor.role === 'SUPER_ADMIN' ? <ServerAuditLog /> : <><PageHeader title="Không có quyền truy cập" /><Unavailable title="Chỉ Quản trị hệ thống được xem nhật ký thao tác">Liên hệ Quản trị hệ thống nếu cần tra cứu.</Unavailable></>
  else if (['courses', 'students', 'admins'].includes(page)) content = id ? <ServerDetail key={`${page}-${id}`} entity={page} id={id} params={params} /> : <ServerCatalog key={page} entity={page} params={params} />
  else if (page === 'attendance') content = <ServerAttendance key={query} params={params} />
  else if (page === 'reports') content = <ServerReports key={query} params={params} />
  else if (page === 'email') content = <ServerEmail key={query} params={params} />
  else if (page === 'profile') content = <ServerProfile />
  else if (page === 'qr') content = <><PageHeader title="Mã QR dành cho sinh viên" /><Unavailable title="Bạn đang đăng nhập tài khoản giảng viên">Sinh viên quét mã bằng điện thoại của mình. Để mở mã cho lớp, vào <a href="#/app/attendance">Điểm danh</a>.</Unavailable></>
  else if (page === 'student') content = <><PageHeader title="Trang dành cho sinh viên" /><Unavailable title="Bạn đang đăng nhập tài khoản giảng viên">Đăng xuất rồi đăng nhập bằng tài khoản sinh viên để xem trang này.</Unavailable></>
  else if (page === 'settings') content = <ServerSettings connection={connection} />
  else if (['home', 'login', 'forgot', 'reset', ''].includes(page)) content = <ServerHome />
  else content = <><PageHeader title="Chức năng chưa khả dụng" /><Unavailable title="Chưa có API tương ứng">Mống mắt và một số thao tác của app Android chưa có API cho Web.</Unavailable></>
  return <PortalShell items={nav.map(([id, label, icon]) => ({ id, label, icon, href: `#/app/${id}` }))} activeId={page} connection={connection.status} actor={{ ...actor, name: actor.full_name }} onLogout={() => setLeaving(true)}>
    <div ref={main} key={page}>{content}</div>
    {leaving && <LogoutDialog onClose={() => setLeaving(false)} />}
  </PortalShell>
}
export default function ServerPortal({ path }) { return <ServerProvider><Content path={path} /></ServerProvider> }
