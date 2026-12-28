import { useState } from 'react'
import { Button, Field, Notice } from '../ui'
import CameraApp from '../App.jsx'
import logo from '../assets/android/ic_app_logo.png'
import { useTask } from './use-task.js'
import { useServer } from './Session.jsx'
import { RequestError } from './common.jsx'
import { resetBody } from './contract.js'

export function ConnectionForm({ onChecked }) {
  const { baseURL, configure, api } = useServer(), task = useTask()
  const [url, setURL] = useState(baseURL), [healthy, setHealthy] = useState(false)
  return <form className="portal-form" onSubmit={event => { event.preventDefault(); task.run(async () => configure(url)) }}>
    <Field label="Địa chỉ API" type="url" required value={url} onChange={event => { setURL(event.target.value); setHealthy(false) }} hint="Nhập địa chỉ API kết thúc bằng /api/v1. Đổi địa chỉ sẽ đăng xuất khỏi phiên hiện tại. Ví dụ server trên máy này: http://localhost:5000/api/v1" />
    <RequestError error={task.error} />
    {healthy && <Notice tone="success">Server hiện tại đã phản hồi kiểm tra kết nối.</Notice>}
    <div className="ui-actions"><Button type="submit" busy={task.busy}>Lưu địa chỉ</Button><Button variant="secondary" disabled={url !== baseURL} busy={task.busy} onClick={() => task.run(async signal => { await api.request('/health', { public: true, signal }); setHealthy(true) }).finally(() => onChecked?.())}>Kiểm tra kết nối hiện tại</Button></div>
    {url !== baseURL && <p className="ui-hint" role="status">Lưu địa chỉ trước khi kiểm tra.</p>}
  </form>
}
export default function ServerAuth({ page = 'login' }) {
  const { login, beginFaceLogin, completeFaceEnrollment, verifyFaceLogin, api, sessionError } = useServer(), task = useTask()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [repeat, setRepeat] = useState(''), [token, setToken] = useState(''), [sent, setSent] = useState(false), [expires, setExpires] = useState(120)
  const [loginStage, setLoginStage] = useState('password'), [faceLogin, setFaceLogin] = useState(null), [faceAttempt, setFaceAttempt] = useState(0), [faceMessage, setFaceMessage] = useState('')
  const forgot = page === 'forgot', reset = page === 'reset'
  async function submit(event) {
    event.preventDefault(); setSent(false)
    task.run(async signal => {
      if (forgot) { const result = await api.request('/auth/forgot-password', { method: 'POST', public: true, signal, body: { email: email.trim() } }); setExpires(result.expires_in ?? 120); setSent(true); return }
      if (reset) {
        if (password !== repeat) throw new Error('Hai mật khẩu không khớp.')
        await api.request('/auth/reset-password', { method: 'POST', public: true, signal, body: resetBody(email.trim(), token.trim(), password, repeat) }); setSent(true); setPassword(''); setRepeat(''); return
      }
      const result = await login(email.trim(), password, signal)
      setPassword('')
      if (result.mode === 'enroll') {
        setFaceLogin(result); setLoginStage('face'); setFaceMessage(''); setFaceAttempt(value => value + 1)
        return
      }
      window.location.hash = '/app/home'
    })
  }
  async function startFaceLogin() {
    if (!email.trim()) { task.setError('Nhập email hoặc mã tài khoản trước khi đăng nhập bằng khuôn mặt.'); return }
    task.run(async signal => {
      const result = await beginFaceLogin(email.trim(), signal)
      setFaceLogin(result); setLoginStage('face'); setFaceMessage(''); setFaceAttempt(value => value + 1)
    })
  }
  async function submitFace(_image, _liveness, capture) {
    return task.run(async signal => {
      const frame = capture?.frame
      if (!(frame instanceof Blob)) throw new Error('Không nhận được ảnh camera gốc của lượt quét. Hãy quét lại.')
      setFaceMessage('')
      try {
        if (faceLogin.mode === 'enroll') await completeFaceEnrollment(faceLogin.token, frame, signal)
        else await verifyFaceLogin(faceLogin.token, frame, signal)
        window.location.hash = '/app/home'
      } catch (error) {
        if (faceLogin.mode === 'login' && error.code === 'FACE_VERIFICATION_FAILED') {
          const remaining = error.details?.remaining_attempts
          if (typeof remaining === 'number' && Number.isFinite(remaining) && remaining <= 0) {
            setFaceLogin(null); setLoginStage('password')
            task.setError('Đã hết số lần xác thực khuôn mặt. Hãy nhập lại email rồi thử lại.')
            return
          }
          setFaceMessage(typeof remaining === 'number' && Number.isFinite(remaining)
            ? `Khuôn mặt không khớp. Còn ${remaining} lần thử. Hãy quét lại từ bước đầu.`
            : 'Khuôn mặt không khớp. Hãy quét lại từ bước đầu.')
          setFaceAttempt(value => value + 1)
          return
        }
        if (error.code === 'TOO_MANY_FACE_ATTEMPTS' || error.code === 'INVALID_TOKEN') {
          setFaceLogin(null); setLoginStage('password')
          task.setError(error.code === 'TOO_MANY_FACE_ATTEMPTS'
            ? 'Đã vượt quá số lần thử. Hãy nhập email rồi bắt đầu lại.'
            : faceLogin.mode === 'enroll'
              ? 'Token đăng ký đã hết hạn. Vui lòng nhập lại mật khẩu.'
              : 'Token đăng nhập bằng khuôn mặt đã hết hạn. Hãy nhập email rồi bắt đầu lại.')
          return
        }
        if (faceLogin.mode === 'enroll' && error.code === 'FACE_ALREADY_REGISTERED') {
          setFaceLogin(null); setLoginStage('password')
          task.setError('Khuôn mặt đã được đăng ký. Hãy đăng nhập bằng mật khẩu.')
          return
        }
        if (['FACE_QUALITY_FAILED', 'FACE_NOT_DETECTED', 'MULTIPLE_FACES', 'INVALID_IMAGE', 'INVALID_FACE_IMAGE'].includes(error.code)) {
          setFaceMessage(error.message)
          setFaceAttempt(value => value + 1)
          return
        }
        throw error
      }
    })
  }
  function returnToLogin() {
    task.cancel()
    setFaceLogin(null); setLoginStage('password'); setFaceMessage(''); task.setError('')
  }
  const loggingInWithFace = page === 'login' && loginStage === 'face' && faceLogin
  return <div className="aegis-ui portal-auth"><main className="portal-auth-main"><div className="portal-auth-form">
    <a className="portal-auth-brand" href="#/app/login"><img src={logo} alt="" />IriAegis</a>
    {!loggingInWithFace && <><p className="portal-auth-tagline">Hệ thống quản lý lớp học và điểm danh</p>
      <h1>{forgot ? 'Quên mật khẩu' : reset ? 'Đặt lại mật khẩu' : 'Đăng nhập'}</h1>
      <RequestError error={task.error || sessionError} />
      {sent && <Notice tone="success">{forgot ? `Nếu email tồn tại, mã đặt lại đã được gửi. Mã có hiệu lực ${expires} giây.` : 'Đã cập nhật mật khẩu. Bạn có thể đăng nhập lại.'}</Notice>}
      <form className="portal-form" onSubmit={submit}>
        <Field label={forgot || reset ? 'Email' : 'Email hoặc mã tài khoản'} type={forgot || reset ? 'email' : 'text'} autoComplete="username" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} required />
        {reset && <Field label="Mã đặt lại từ email" value={token} onChange={e => setToken(e.target.value)} required />}
        {!forgot && <Field label={reset ? 'Mật khẩu mới' : 'Mật khẩu'} type="password" autoComplete={reset ? 'new-password' : 'current-password'} minLength={reset ? 6 : undefined} hint={reset ? 'Tối thiểu 6 ký tự' : undefined} value={password} onChange={e => setPassword(e.target.value)} required />}
        {reset && <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} required />}
        <Button type="submit" busy={task.busy}>{forgot ? 'Gửi yêu cầu đặt lại' : reset ? 'Lưu mật khẩu mới' : 'Đăng nhập'}</Button>
        {page === 'login' && <Button type="button" variant="secondary" disabled={!email.trim()} busy={task.busy} onClick={startFaceLogin}>Đăng nhập bằng khuôn mặt</Button>}
      </form>
      <div className="server-auth-links">{forgot ? <a href="#/app/reset">Tôi đã có mã đặt lại</a> : !reset && <a href="#/app/forgot">Quên mật khẩu?</a>}{(forgot || reset) && <a href="#/app/login">Quay lại đăng nhập</a>}</div>
    </>}
    {loggingInWithFace && <section className="portal-face-flow">
      <h1>{faceLogin.mode === 'enroll' ? 'Đăng ký khuôn mặt' : 'Đăng nhập bằng khuôn mặt'}</h1>
      <p>{faceLogin.account.full_name || faceLogin.account.email || faceLogin.account.admin_code}</p>
      <p>{faceLogin.mode === 'enroll'
        ? 'Hoàn tất kiểm tra liveness để lưu khuôn mặt và hoàn tất đăng nhập.'
        : 'Hoàn tất kiểm tra liveness để xác thực và đăng nhập.'}</p>
      <RequestError error={faceMessage || task.error || sessionError} />
      <CameraApp key={faceAttempt} embedded livenessRequired onCapture={submitFace} />
      <div className="ui-actions"><Button variant="secondary" onClick={returnToLogin}>Quay lại đăng nhập</Button></div>
    </section>}
    <details className="portal-help"><summary>Kết nối server</summary><ConnectionForm /></details>
    {!loggingInWithFace && <div className="portal-auth-links"><a href="#/camera">Camera độc lập</a></div>}
  </div></main></div>
}
