import { useEffect, useRef, useState } from 'react'
import { Button, LoadingState, Notice } from '../ui'
import { Camera } from '../ui/icons'
import CameraApp from '../App.jsx'
import logo from '../assets/android/ic_app_logo.png'
import { useServer } from './Session.jsx'
import { useStepFocus } from './hooks.js'
import { useTask } from './use-task.js'
import { RequestError } from './common.jsx'
import { QrScanner } from './QrScanner.jsx'
import { QR_CHECKIN_PATH, QR_CHECKIN_TIMEOUT, QR_SCAN_PATH, readQrCode, studentQrFailure } from './qr.js'

/** Quét mặt sau khi quét mã: đủ chớp mắt, quay đầu, nháy màu rồi mới gửi ảnh kèm vé. */
function FaceCheckin({ ticket, onDone, onRestart }) {
  const { api } = useServer(), focus = useStepFocus('face')
  const [left, setLeft] = useState(ticket.ticket_seconds)
  useEffect(() => {
    const end = ticket.receivedAt + ticket.ticket_seconds * 1000
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000)
    return () => clearInterval(timer)
  }, [ticket])
  async function submit(_preview, _evidence, { frame, signal }) {
    const body = new FormData(); body.set('ticket', ticket.ticket); body.set('image', frame, 'face.jpg')
    try { onDone(await api.request(QR_CHECKIN_PATH, { method: 'POST', body, signal, timeout: QR_CHECKIN_TIMEOUT })) }
    catch (error) {
      if (signal.aborted) throw error
      const failure = studentQrFailure(error)
      if (!failure.retryFace) { onRestart(failure.message); return }
      throw new Error(failure.message, { cause: error })
    }
  }
  return <section className="portal-face-flow">
    <h1 ref={focus} tabIndex={-1}>Quét khuôn mặt</h1>
    <p className="portal-auth-tagline">{ticket.subject_name || ticket.subject_id} · {left ? `còn ${left} giây` : 'đã hết giờ, quét lại mã QR'}</p>
    <CameraApp embedded livenessRequired autoCapture checkingLabel="Đang điểm danh…" onCapture={submit} />
    <div className="ui-actions"><Button variant="quiet" onClick={() => onRestart('')}>Quét lại mã QR</Button></div>
  </section>
}

/** Sinh viên chỉ có một việc trên web: quét mã QR của lớp rồi quét mặt. Các màn quản lý vẫn chỉ dành cho giảng viên. */
export default function StudentPortal({ code }) {
  const { api, student, logout, clearSession } = useServer(), task = useTask()
  // step: start | scan | sending | face | done
  const [step, setStep] = useState(code ? 'sending' : 'start'), [error, setError] = useState(''), [ticket, setTicket] = useState(null), [done, setDone] = useState(null)
  const request = useRef(null)
  async function send(value) {
    request.current?.abort()
    const controller = request.current = new AbortController()
    setError(''); setStep('sending')
    try {
      const result = await api.request(QR_SCAN_PATH, { method: 'POST', body: { code: value }, signal: controller.signal })
      if (controller.signal.aborted) return
      if (result.already_checked_in) { setDone({ ...result, status: 'already_exists' }); setStep('done'); return }
      setTicket({ ...result, receivedAt: Date.now() }); setStep('face')
    } catch (failure) {
      if (!controller.signal.aborted) restart(studentQrFailure(failure).message)
    }
  }
  function restart(message) { setTicket(null); setError(message); setStep('start') }
  // Mở từ camera điện thoại: mã nằm trong đường dẫn. Gửi xong thì bỏ khỏi thanh địa chỉ để tải lại trang không gửi mã cũ.
  const sendLinked = useRef(send)
  useEffect(() => {
    if (!code) return
    window.history.replaceState(null, '', '#/app/qr')
    const value = readQrCode(code)
    if (value) sendLinked.current(value)
    else { setError('Đường dẫn điểm danh không đúng. Quét lại mã QR trên màn hình lớp.'); setStep('start') }
  }, [code])
  useEffect(() => () => request.current?.abort(), [])
  return <div className="aegis-ui portal-auth student-portal"><main className="portal-auth-main"><div className="portal-auth-form">
    <span className="portal-auth-brand"><img src={logo} alt="" />IriAegis</span>
    {step === 'face' ? <FaceCheckin ticket={ticket} onRestart={restart} onDone={result => { setDone(result); setStep('done') }} /> : <>
      <p className="portal-auth-tagline">{[student.full_name, student.student_id].filter(Boolean).join(' · ')}</p>
      <h1>{step === 'done' ? 'Đã điểm danh' : 'Điểm danh bằng mã QR'}</h1>
      {step === 'start' && <><RequestError error={error} /><Button icon={Camera} className="student-main-action" onClick={() => { setError(''); setStep('scan') }}>Quét mã QR</Button></>}
      {step === 'scan' && <QrScanner onCode={send} onCancel={() => setStep('start')} />}
      {step === 'sending' && <LoadingState label="Đang kiểm tra mã QR…" />}
      {step === 'done' && <><Notice tone="success" title={done.subject_name || done.subject_id}>{done.status === 'already_exists' ? 'Bạn đã được điểm danh buổi này từ trước, không ghi thêm lượt.' : `Ghi nhận lúc ${done.checkin_time}, ngày ${String(done.checkin_date).split('-').reverse().join('/')}.`}</Notice><Button variant="secondary" onClick={() => restart('')}>Quét mã khác</Button></>}
    </>}
    <div className="student-account">
      <RequestError error={task.error} />
      {task.error ? <Button variant="quiet" onClick={clearSession}>Chỉ xóa phiên trên thiết bị</Button> : <Button variant="quiet" busy={task.busy} onClick={() => task.run(logout)}>Đăng xuất</Button>}
    </div>
  </div></main></div>
}
