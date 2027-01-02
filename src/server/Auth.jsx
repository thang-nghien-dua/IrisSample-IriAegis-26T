import { useState } from 'react'
import { Button, Field, Notice } from '../ui'
import CameraApp from '../App.jsx'
import logo from '../assets/android/ic_app_logo.png'
import { useTask } from './use-task.js'
import { useServer } from './Session.jsx'
import { RequestError } from './common.jsx'
import { resetBody } from './contract.js'
import { useStepFocus } from './hooks.js'
import { faceLoginFailure } from './face-login.js'

/** Bước 2 của giảng viên: đủ chớp mắt, quay đầu, nháy màu rồi mới gửi ảnh so khuôn mặt. */
function FaceLogin({ pending, onRestart }) {
  const { verifyFaceLogin } = useServer(), focus = useStepFocus('face')
  async function verify(_preview, _evidence, { frame, signal }) {
    try { await verifyFaceLogin(pending.faceToken, frame, signal) }
    catch (error) {
      if (signal.aborted) throw error
      const failure = faceLoginFailure(error)
      if (failure.restart) { onRestart(failure.message); return }
      throw new Error(failure.message, { cause: error })
    }
    window.location.hash = '/app/home'
  }
  return <section className="portal-face-flow">
    <h1 ref={focus} tabIndex={-1}>Quét khuôn mặt</h1>
    <p className="portal-auth-tagline">{pending.account.full_name || pending.account.email}</p>
    <CameraApp embedded livenessRequired autoCapture onCapture={verify} />
    <div className="ui-actions"><Button variant="quiet" onClick={() => onRestart('')}>Quay lại đăng nhập</Button></div>
  </section>
}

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
  const { login, api, sessionError, loginNotice } = useServer(), task = useTask()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [repeat, setRepeat] = useState(''), [token, setToken] = useState(''), [sent, setSent] = useState(false), [expires, setExpires] = useState(120)
  // Token tạm chỉ nằm trong bộ nhớ của màn này: tải lại trang hoặc quay lại là mất.
  const [pending, setPending] = useState(null)
  const forgot = page === 'forgot', reset = page === 'reset'
  async function submit(event) {
    event.preventDefault(); setSent(false)
    task.run(async signal => {
      if (forgot) { const result = await api.request('/auth/forgot-password', { method: 'POST', public: true, signal, body: { email: email.trim() } }); setExpires(result.expires_in ?? 120); setSent(true); return }
      if (reset) {
        if (password !== repeat) throw new Error('Hai mật khẩu không khớp.')
        await api.request('/auth/reset-password', { method: 'POST', public: true, signal, body: resetBody(email.trim(), token.trim(), password, repeat) }); setSent(true); setPassword(''); setRepeat(''); return
      }
      const next = await login(email.trim(), password, signal)
      // Sinh viên giữ nguyên địa chỉ: nếu vừa mở từ mã QR thì mã còn nằm trong đó.
      if (next?.student) return
      if (next) { setPassword(''); setPending(next); return }
      window.location.hash = '/app/home'
    })
  }
  return <div className="aegis-ui portal-auth"><main className="portal-auth-main"><div className="portal-auth-form">
    <a className="portal-auth-brand" href="#/app/login"><img src={logo} alt="" />IriFace</a>
    {pending ? <FaceLogin pending={pending} onRestart={message => { setPending(null); task.setError(message) }} /> : <>
    <p className="portal-auth-tagline">{page === 'qr' ? 'Đăng nhập tài khoản sinh viên để điểm danh' : 'Hệ thống quản lý lớp học và điểm danh'}</p>
    <h1>{forgot ? 'Quên mật khẩu' : reset ? 'Đặt lại mật khẩu' : 'Đăng nhập'}</h1>
    <RequestError error={task.error || sessionError} />
    {loginNotice && !task.error && <Notice tone="success">{loginNotice}</Notice>}
    {sent && <Notice tone="success">{forgot ? `Nếu email tồn tại, mã đặt lại đã được gửi. Mã có hiệu lực ${expires} giây.` : 'Đã cập nhật mật khẩu. Bạn có thể đăng nhập lại.'}</Notice>}
    <form className="portal-form" onSubmit={submit}>
      <Field label={forgot || reset || page === 'qr' ? 'Email' : 'Email hoặc mã tài khoản'} type={forgot || reset ? 'email' : 'text'} autoComplete="username" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} required />
      {reset && <Field label="Mã đặt lại từ email" value={token} onChange={e => setToken(e.target.value)} required />}
      {!forgot && <Field label={reset ? 'Mật khẩu mới' : 'Mật khẩu'} type="password" autoComplete={reset ? 'new-password' : 'current-password'} minLength={reset ? 6 : undefined} hint={reset ? 'Tối thiểu 6 ký tự' : undefined} value={password} onChange={e => setPassword(e.target.value)} required />}
      {reset && <Field label="Nhập lại mật khẩu" type="password" autoComplete="new-password" value={repeat} onChange={e => setRepeat(e.target.value)} required />}
      <Button type="submit" busy={task.busy}>{forgot ? 'Gửi yêu cầu đặt lại' : reset ? 'Lưu mật khẩu mới' : 'Đăng nhập'}</Button>
    </form>
    <div className="server-auth-links">{forgot ? <a href="#/app/reset">Tôi đã có mã đặt lại</a> : !reset && <a href="#/app/forgot">Quên mật khẩu?</a>}{(forgot || reset) && <a href="#/app/login">Quay lại đăng nhập</a>}</div>
    <details className="portal-help"><summary>Kết nối server</summary><ConnectionForm /></details>
    <div className="portal-auth-links"><a href="#/camera">Camera độc lập</a></div>
    </>}
  </div></main></div>
}
