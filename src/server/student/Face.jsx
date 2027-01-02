import { useEffect, useState } from 'react'
import { Badge, Button, Dialog, EmptyState, Notice, PageHeader } from '../../ui'
import { Camera } from '../../ui/icons'
import CameraApp from '../../App.jsx'
import { useServer } from '../Session.jsx'
import { useResource } from '../hooks.js'
import { RequestError, ResourceState } from '../common.jsx'
import { useTask } from '../use-task.js'
import { STUDENT_FACE_PATH, studentFaceStatus, studentFaceBody, submitStudentFace, studentFaceError } from '../student-face.js'

const STATE = {
  new: { label: 'Chưa đăng ký', tone: 'neutral', detail: 'Chụp khuôn mặt trực tiếp để gửi giảng viên xét duyệt.', action: 'Đăng ký khuôn mặt' },
  pending: { label: 'Đang chờ duyệt', tone: 'warning', detail: 'Yêu cầu đang chờ giảng viên xét duyệt và sẽ hết hạn sau 24 giờ.' },
  registered: { label: 'Đã đăng ký', tone: 'success', detail: 'Hồ sơ khuôn mặt đã sẵn sàng cho điểm danh QR.' },
  update: { label: 'Cần cập nhật', tone: 'warning', detail: 'Hồ sơ khuôn mặt cũ cần cập nhật để điểm danh QR.', action: 'Cập nhật khuôn mặt' },
}

export default function StudentFace() {
  const { api } = useServer()
  const resource = useResource(STUDENT_FACE_PATH), task = useTask()
  const [capturing, setCapturing] = useState(false), [scan, setScan] = useState(null), [sent, setSent] = useState(false)
  const status = studentFaceStatus(resource.data), config = STATE[status], reload = resource.reload

  // Đọc lại trạng thái từ server khi chờ duyệt: duyệt, từ chối hoặc hết hạn đều hiện đúng.
  useEffect(() => {
    if (status !== 'pending') return
    const timer = setTimeout(() => { if (!document.hidden) reload() }, 20000)
    const visible = () => { if (!document.hidden) reload() }
    document.addEventListener('visibilitychange', visible)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', visible) }
  }, [status, reload])

  function closeCapture() { setCapturing(false); setScan(null) }
  function openCapture() { task.setError(''); setSent(false); setScan(null); setCapturing(true) }

  function save() {
    if (!scan || !config?.action || resource.loading) return
    task.run(async signal => {
      try {
        await submitStudentFace(api, scan.frame, signal)
        if (!signal.aborted) setSent(true)
      } catch (error) {
        if (!signal.aborted) task.setError(studentFaceError(error))
      } finally {
        if (!signal.aborted) {
          // Không giữ ảnh để gửi lại: kể cả ảnh mờ cũng tốn một lượt, lần sau phải quét mới.
          closeCapture()
          reload()
        }
      }
    })
  }

  return <>
    <PageHeader title="Khuôn mặt của tôi" />
    <section className="portal-form">
      <RequestError error={task.error} />
      {sent && (!status || status === 'pending') && <Notice tone="success">Đã gửi yêu cầu. Đang chờ duyệt.</Notice>}
      <ResourceState resource={resource}>{() => config ? <>
        <div><Badge tone={config.tone}>{config.label}</Badge></div>
        <p>{config.detail}</p>
        {config.action && <p className="ui-hint">Tối đa 5 lượt gửi mỗi ngày, kể cả ảnh không đạt chất lượng. Không dùng ảnh có sẵn.</p>}
        <div className="ui-actions">
          {config.action && <Button icon={Camera} disabled={task.busy} onClick={openCapture}>{config.action}</Button>}
          <Button variant="secondary" disabled={task.busy} onClick={reload}>Kiểm tra trạng thái</Button>
        </div>
      </> : <EmptyState title="Trạng thái không hợp lệ" action={<Button variant="secondary" onClick={reload}>Thử tải lại</Button>}>Server chưa trả đủ trạng thái khuôn mặt.</EmptyState>}</ResourceState>
    </section>
    {capturing && <Dialog open title={config?.action || 'Đăng ký khuôn mặt'} className="server-student-edit-dialog"
      onClose={() => { if (!task.busy) closeCapture() }}
      footer={scan && <>
        <Button variant="secondary" disabled={task.busy} onClick={() => setScan(null)}>Quét lại</Button>
        <Button busy={task.busy} disabled={!config?.action || resource.loading} onClick={save}>Gửi duyệt</Button>
      </>}>
      {scan ? <div className="portal-form">
        <img className="server-photo" src={scan.preview} alt="Ảnh khuôn mặt vừa quét" />
        <p className="ui-hint">Giảng viên phụ trách sẽ xem ảnh này để xét duyệt.</p>
      </div> : <div className="server-face-scan">
        <p className="ui-hint">Chỉ chủ tài khoản trực tiếp quét mặt.</p>
        <CameraApp embedded livenessRequired autoCapture onCapture={(preview, evidence, { frame }) => {
          if (evidence?.is_real !== true) throw new Error('Chưa hoàn thành xác thực khuôn mặt.')
          studentFaceBody(frame) // Kiểm tra JPEG trước khi cho phép gửi.
          setScan({ preview, frame })
        }} />
      </div>}
    </Dialog>}
  </>
}
