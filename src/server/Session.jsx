import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createApiClient, normalizeBaseURL, unwrap } from './client.js'
import { readBaseURL } from './config.js'
import { loginBody } from './contract.js'
import { FACE_LOGIN_PATH, FACE_LOGIN_TIMEOUT, NO_FACE_ENROLLED_MESSAGE, readFaceLogin } from './face-login.js'

const Context = createContext(null)
const SESSION_KEY = 'aegis.server-session', STUDENT_SESSION_KEY = 'aegis.student-session'
// Phiên sinh viên để ở localStorage: camera điện thoại mở mỗi mã QR trong một tab mới, sessionStorage thì lần nào cũng phải đăng nhập lại
// và mã 15 giây sẽ hết hạn. Phiên giảng viên vẫn chỉ sống trong một tab.
function readTokens() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(STUDENT_SESSION_KEY) || 'null') } catch { return null } }
export const useServer = () => useContext(Context)
export function ServerProvider({ children }) {
  const tokens = useRef(readTokens()), [actor, setActor] = useState(null), [student, setStudent] = useState(null), [baseURL, setBase] = useState(readBaseURL)
  const [restoring, setRestoring] = useState(!!tokens.current), [sessionError, setSessionError] = useState(''), [loginNotice, setLoginNotice] = useState('')
  function setTokens(value) {
    tokens.current = value
    try {
      sessionStorage.removeItem(SESSION_KEY)
      if (value?.student) localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(value))
      else if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value))
      else localStorage.removeItem(STUDENT_SESSION_KEY)
    } catch { /* Memory session remains usable. */ }
  }
  const api = useMemo(() => createApiClient({ baseURL, getTokens: () => tokens.current, setTokens,
    onExpired: () => { setActor(null); setStudent(null); setSessionError('Phiên đã hết hạn. Vui lòng đăng nhập lại.') } }), [baseURL])
  useEffect(() => {
    if (!tokens.current) return
    const controller = new AbortController()
    api.request('/auth/me', { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return
      // /auth/login và /auth/me của Nhóm 1 dùng chung cho sinh viên: trả `student` thay cho `admin`.
      if (data.student) setStudent(data.student)
      else setActor(unwrap(data, 'admin'))
      setSessionError('')
    }).catch(error => { if (!controller.signal.aborted) setSessionError(error.message) }).finally(() => { if (!controller.signal.aborted) setRestoring(false) })
    return () => controller.abort()
  }, [api])
  async function login(identifier, password, signal) {
    let result
    try { result = await api.request('/auth/login', { method: 'POST', public: true, signal, body: loginBody(identifier, password) }) }
    catch (error) { throw error.code === 'FACE_NOT_REGISTERED' ? new Error(NO_FACE_ENROLLED_MESSAGE, { cause: error }) : error }
    // Bỏ phiên cũ còn sót: chưa quét đúng mặt thì tải lại trang cũng không vào được.
    setTokens(null); setSessionError(''); setLoginNotice('')
    if (result.requires_face_verification) {
      if (!result.face_verify_token) throw new Error('Phản hồi đăng nhập thiếu token xác thực khuôn mặt.')
      return { faceToken: result.face_verify_token, account: result.admin || {} }
    }
    if (!result.access_token || !result.refresh_token) throw new Error('Phản hồi đăng nhập thiếu token.')
    if (result.student) {
      // Sinh viên chỉ vào được khung riêng (StudentPortal), không thấy màn quản lý.
      setTokens({ access_token: result.access_token, refresh_token: result.refresh_token, student: true })
      setStudent(result.student)
      return { student: true }
    }
    const account = result.admin || unwrap(await api.requestWithToken('/auth/me', { token: result.access_token, signal }), 'admin')
    // Server cấp token ngay cho giảng viên chưa đăng ký khuôn mặt, nên web phải tự chặn. Super Admin chỉ cần mật khẩu.
    if (account.role !== 'SUPER_ADMIN') throw new Error(NO_FACE_ENROLLED_MESSAGE)
    openSession(result, account)
    return null
  }
  function openSession(result, account) {
    setTokens({ access_token: result.access_token, refresh_token: result.refresh_token })
    setActor(account); setSessionError('')
  }
  /** Bước 2: gửi ảnh vừa qua đủ 3 bước kèm token tạm. Chỉ lưu phiên khi server báo khớp. */
  async function verifyFaceLogin(faceToken, image, signal) {
    const body = new FormData(); body.set('image', image, 'face.jpg')
    const result = readFaceLogin(await api.requestWithToken(FACE_LOGIN_PATH, { method: 'POST', token: faceToken, body, signal, timeout: FACE_LOGIN_TIMEOUT }))
    const account = result.admin || unwrap(await api.requestWithToken('/auth/me', { token: result.access_token, signal }), 'admin')
    if (signal?.aborted) throw new DOMException('Đã hủy', 'AbortError')
    openSession(result, account)
  }
  async function refreshActor() { setActor(unwrap(await api.request('/auth/me'), 'admin')) }
  function clearSession() { setTokens(null); setActor(null); setStudent(null); setSessionError(''); window.location.hash = '/app/login' }
  /** Kết thúc phiên kèm câu báo ở màn đăng nhập, ví dụ sau khi đổi mật khẩu (server đã hủy mọi phiên cũ). */
  function endSession(message) { clearSession(); setLoginNotice(message) }
  async function logout(signal) {
    await api.request('/auth/logout', { method: 'POST', signal, body: { refresh_token: tokens.current?.refresh_token } })
    clearSession()
  }
  function configure(value) {
    const next = normalizeBaseURL(value)
    localStorage.setItem('aegis.api-base', next); clearSession(); setBase(next)
  }
  return <Context.Provider value={{ api, baseURL, configure, actor, student, restoring, sessionError, login, verifyFaceLogin, logout, clearSession, endSession, loginNotice, refreshActor }}>{children}</Context.Provider>
}
