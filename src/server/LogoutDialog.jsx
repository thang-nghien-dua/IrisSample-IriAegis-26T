import { Button, Dialog } from '../ui'
import { RequestError } from './common.jsx'
import { useServer } from './Session.jsx'
import { useTask } from './use-task.js'

export default function LogoutDialog({ onClose }) {
  const { logout, clearSession } = useServer(), task = useTask()
  return <Dialog open title="Đăng xuất?" onClose={() => { if (!task.busy) onClose() }} footer={<><Button variant="secondary" disabled={task.busy} onClick={onClose}>Hủy</Button><Button busy={task.busy} onClick={() => task.run(logout)}>Đăng xuất</Button></>}>{!task.error && <p>Bạn sẽ thoát khỏi phiên làm việc trên trình duyệt này và cần đăng nhập lại để tiếp tục.</p>}<RequestError error={task.error} />{task.error && <><p>Chưa xác nhận thu hồi token trên server. Bạn vẫn có thể xóa phiên khỏi trình duyệt này.</p><Button variant="secondary" onClick={clearSession}>Chỉ xóa phiên trên thiết bị</Button></>}</Dialog>
}
