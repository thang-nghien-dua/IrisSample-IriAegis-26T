import { useEffect, useState } from 'react'
import { Button, EmptyState, LoadingState, Notice } from '../ui'
import { useServer } from './Session.jsx'
import { useStepFocus } from './hooks.js'
import { useTask } from './use-task.js'
import { RequestError } from './common.jsx'
import { QrCode } from './QrCode.jsx'
import { QR_SESSIONS_PATH, isLocalAddress, qrLink, qrSessionFailure } from './qr.js'

const POLL_SECONDS = 5
const RETRY_SECONDS = 3
const sessionPath = id => `${QR_SESSIONS_PATH}/${encodeURIComponent(id)}`

/** Mở phiên QR rồi tải lại đều đặn: mã đổi mỗi 15 giây, số đã điểm danh cập nhật mỗi 5 giây. */
function useQrSession(course, attempt) {
  const { api } = useServer()
  const [state, setState] = useState({ session: null, stale: false, warning: '', error: '' })
  useEffect(() => {
    const controller = new AbortController(), { signal } = controller
    let timer, id, staleAt = 0, busy = false
    setState({ session: null, stale: false, warning: '', error: '' })
    async function load() {
      if (busy || signal.aborted) return
      busy = true; clearTimeout(timer)
      let wait = RETRY_SECONDS
      try {
        const session = id
          ? await api.request(sessionPath(id), { signal, timeout: 8000 })
          : await api.request(QR_SESSIONS_PATH, { method: 'POST', body: { subject_id: course }, signal })
        if (signal.aborted) return
        id = session.qr_session_id
        // Server còn nhận mã của chu kỳ ngay trước, quá đó thì mã trên màn hình vô dụng.
        staleAt = Date.now() + (session.refresh_in + session.rotate_seconds) * 1000
        setState({ session, stale: false, warning: '', error: '' })
        wait = Math.max(1, Math.min(session.refresh_in, POLL_SECONDS))
      } catch (error) {
        if (signal.aborted) return
        const failure = qrSessionFailure(error)
        if (!failure.retry) { setState({ session: null, stale: false, warning: '', error: failure.message }); return }
        setState(previous => ({ ...previous, stale: Date.now() > staleAt, warning: failure.message }))
      } finally { busy = false }
      timer = setTimeout(load, wait * 1000)
    }
    const visible = () => { if (!document.hidden && id) load() }
    load()
    document.addEventListener('visibilitychange', visible)
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visible) }
  }, [api, course, attempt])
  return state
}

export function QrAttendance({ course, subjectName, schedule, onBack }) {
  const { api } = useServer(), task = useTask(), focus = useStepFocus('qr')
  const [attempt, setAttempt] = useState(0)
  const { session, stale, warning, error } = useQrSession(course, attempt)
  const close = () => task.run(async signal => {
    await api.request(`${sessionPath(session.qr_session_id)}/close`, { method: 'POST', signal })
    onBack()
  })
  return (
    <section className="server-workflow live-attendance qr-attendance">
      <Button className="server-attendance-back" variant="quiet" onClick={onBack}>← Danh sách lớp</Button>
      <div className="server-attendance-card">
        <h1 ref={focus} tabIndex={-1}>Điểm danh bằng mã QR</h1>
        <div className="live-attendance-body">
          <div className="live-attendance-info">
            <div className="server-person-context"><div className="server-person-copy">
              <strong>{subjectName || course}</strong>
              <span>{course} · {schedule}</span>
            </div></div>
          </div>
          <div className="live-attendance-camera">
            {error ? <>
              <Notice tone="danger" title="Không có mã QR đang mở">{error}</Notice>
              <Button variant="secondary" onClick={() => setAttempt(count => count + 1)}>Mở lại mã QR</Button>
            </> : !session ? <LoadingState label={warning || 'Đang mở mã QR…'} /> : <>
              {stale ? <div className="qr-code qr-code--stale"><LoadingState label="Đang chờ mã mới…" /></div>
                : <QrCode text={qrLink(session.code, window.location)} label={`Mã QR điểm danh môn ${session.subject_name || course}`} />}
              <p className="qr-caption">Mở camera điện thoại và quét mã, sau đó quét mặt.</p>
            </>}
          </div>
          <div className="live-attendance-result">
            {session && isLocalAddress(window.location.hostname) && <Notice tone="warning" title="Điện thoại chưa mở được mã này">Trang đang chạy bằng địa chỉ riêng của máy này. Mở web bằng link công khai rồi mở lại mã QR.</Notice>}
            {session && warning && <Notice tone="warning">{warning}</Notice>}
          </div>
          {session && <div className="live-attendance-list">
            <p className="qr-count" role="status"><strong>{session.checked_in}/{session.enrolled}</strong> đã điểm danh</p>
            <h2 className="live-attendance-heading">Vừa điểm danh</h2>
            {session.recent.length ? <ol className="live-attendance-log" aria-label="Sinh viên vừa điểm danh">
              {session.recent.map(row => <li key={row.student_id}><span><strong>{row.full_name || row.student_id}</strong><small>MSSV: {row.student_id}</small></span><time>{row.checkin_time}</time></li>)}
            </ol> : <EmptyState title="Chưa có ai điểm danh" />}
            <RequestError error={task.error} />
            <Button variant="secondary" busy={task.busy} onClick={close}>Đóng mã QR</Button>
            <p className="qr-expiry">Mã tự đóng lúc {new Date(session.expires_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}.</p>
          </div>}
        </div>
      </div>
    </section>
  )
}
