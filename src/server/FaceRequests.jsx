import { useEffect, useState } from 'react'
import { Badge, Button, DataTable, Dialog, EmptyState, LoadingState, Notice } from '../ui'
import { useServer } from './Session.jsx'
import { useResource } from './hooks.js'
import { useTask } from './use-task.js'
import { RequestError, ResourceState } from './common.jsx'
import { FACE_REQUEST_TIMEOUT, subjectFaceRequestsPath, faceRequestPhotoPath, readFaceRequests, faceDecisionBody, readFaceDecision, requestedAtLabel } from './student-face.js'

// Ảnh chỉ tải khi mở một yêu cầu, dùng client xác thực có Bearer token.
// Object URL ở trong bộ nhớ, thu hồi khi đóng/rời trang; không đưa token vào src hoặc lưu ảnh.
function ReviewDialog({ subjectId, row, task, onClose, onDecision }) {
  const { api } = useServer()
  const [photo, setPhoto] = useState({ src: '', error: '', loaded: false }), [attempt, setAttempt] = useState(0)
  const url = faceRequestPhotoPath(subjectId, row.request_id)
  useEffect(() => {
    const controller = new AbortController()
    let objectURL = ''
    setPhoto({ src: '', error: '', loaded: false })
    api.request(url, { blob: true, signal: controller.signal }).then(blob => {
      if (controller.signal.aborted) return
      if (!blob || !blob.size || !/^image\/jpeg(?:;|$)/i.test(blob.type)) throw new Error('Server chưa trả ảnh JPEG hợp lệ.')
      objectURL = URL.createObjectURL(blob)
      setPhoto({ src: objectURL, error: '', loaded: false })
    }).catch(error => {
      if (!controller.signal.aborted) setPhoto({ src: '', error: error.message || 'Không tải được ảnh.' })
    })
    return () => {
      controller.abort()
      if (objectURL) URL.revokeObjectURL(objectURL)
    }
  }, [api, url, attempt])

  return <Dialog open title="Xét duyệt khuôn mặt" description={[row.full_name, row.student_id].filter(Boolean).join(' · ')}
    onClose={() => { if (!task.busy) onClose() }}
    footer={<>
      <Button variant="secondary" disabled={task.busy} onClick={onClose}>Đóng</Button>
      <Button variant="danger" disabled={!photo.loaded || !!photo.error || task.busy} onClick={() => onDecision('reject')}>Từ chối</Button>
      <Button busy={task.busy} disabled={!photo.loaded || !!photo.error} onClick={() => onDecision('approve')}>Duyệt</Button>
    </>}>
    <Badge tone="warning">{row.replaces_existing ? 'Cập nhật khuôn mặt' : 'Đăng ký mới'}</Badge>
    <p className="ui-hint">Gửi lúc {requestedAtLabel(row.requested_at)}</p>
    {photo.error ? <><RequestError error={photo.error} /><Button variant="secondary" onClick={() => setAttempt(value => value + 1)}>Thử tải ảnh lại</Button></>
      : photo.src ? <img className="server-photo" src={photo.src} alt={`Ảnh chờ duyệt của ${row.full_name || row.student_id}`}
          onLoad={() => setPhoto(current => ({ ...current, loaded: true }))}
          onError={() => setPhoto({ src: '', loaded: false, error: 'Không hiển thị được ảnh JPEG. Vui lòng tải lại.' })} />
        : <LoadingState label="Đang tải ảnh…" />}
    <p className="ui-hint">Chỉ duyệt sau khi đã đối chiếu đúng sinh viên.</p>
  </Dialog>
}

export default function FaceRequests({ subjectId }) {
  const { api } = useServer()
  const path = subjectFaceRequestsPath(subjectId)
  const resource = useResource(path), task = useTask()
  const [selected, setSelected] = useState(null), [notice, setNotice] = useState(null)

  function decide(action) {
    if (!selected) return
    const row = selected
    task.run(async signal => {
      setNotice(null)
      try {
        const result = await api.request(`${path}/decision`, {
          method: 'POST', body: faceDecisionBody(row.request_id, action), signal, timeout: FACE_REQUEST_TIMEOUT,
        })
        if (!signal.aborted) setNotice(readFaceDecision(result))
      } catch (error) {
        if (!signal.aborted) setNotice({ tone: 'danger', message: error.message || 'Không xử lý được yêu cầu.' })
      } finally {
        // Tải lại kể cả thất bại/timeout vì server có thể đã xử lý một phần; không tự gửi lại POST.
        if (!signal.aborted) { setSelected(null); resource.reload() }
      }
    })
  }

  const columns = [
    { key: 'full_name', label: 'Sinh viên', render: row => <><strong>{row.full_name || row.student_id}</strong><div className="ui-hint">{row.student_id}</div></> },
    { key: 'requested_at', label: 'Thời gian gửi', render: row => requestedAtLabel(row.requested_at) },
    { key: 'replaces_existing', label: 'Loại yêu cầu', render: row => <Badge tone={row.replaces_existing ? 'warning' : 'neutral'}>{row.replaces_existing ? 'Cập nhật' : 'Đăng ký mới'}</Badge> },
    { key: 'actions', label: 'Thao tác', render: row => <Button variant="secondary" disabled={task.busy} onClick={() => { setNotice(null); setSelected(row) }}>Xem và xét duyệt</Button> },
  ]

  return <section className="server-section">
    <div className="portal-section-heading">
      <h2>Yêu cầu đăng ký khuôn mặt</h2>
      <Button variant="secondary" disabled={resource.loading || task.busy} onClick={() => resource.reload()}>Tải lại yêu cầu</Button>
    </div>
    {notice && <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.message}</Notice>}
    <ResourceState resource={resource}>{data => {
      const rows = readFaceRequests(data)
      if (!rows) return <><RequestError error="Server chưa trả danh sách yêu cầu hợp lệ." /><Button variant="secondary" onClick={resource.reload}>Thử tải lại</Button></>
      return <DataTable caption="Yêu cầu đăng ký khuôn mặt đang chờ" rowKey="request_id" rows={rows} columns={columns} empty={<EmptyState title="Không có yêu cầu đang chờ" />} />
    }}</ResourceState>
    {selected && <ReviewDialog key={selected.request_id} subjectId={subjectId} row={selected} task={task} onClose={() => setSelected(null)} onDecision={decide} />}
  </section>
}
