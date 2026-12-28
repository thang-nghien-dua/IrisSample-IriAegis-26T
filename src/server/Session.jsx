import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, createApiClient, normalizeBaseURL, unwrap } from './client.js'
import { readBaseURL } from './config.js'
import { loginBody } from './contract.js'

const Context = createContext(null)
function readTokens() { try { return JSON.parse(sessionStorage.getItem('aegis.server-session') || 'null') } catch { return null } }
// /auth/login và /auth/me của Nhóm 1 dùng chung cho sinh viên (trả `student` thay cho `admin`); web chỉ dành cho giảng viên và quản trị.
const STUDENT_MESSAGE = 'Tài khoản sinh viên không dùng được trên web này. Vui lòng đăng nhập bằng ứng dụng điện thoại.'
export const useServer = () => useContext(Context)
export function ServerProvider({ children }) {
  const tokens = useRef(readTokens()), [actor, setActor] = useState(null), [baseURL, setBase] = useState(readBaseURL)
  const [restoring, setRestoring] = useState(!!tokens.current), [sessionError, setSessionError] = useState('')
  function setTokens(value) {
    tokens.current = value
    try { value ? sessionStorage.setItem('aegis.server-session', JSON.stringify(value)) : sessionStorage.removeItem('aegis.server-session') } catch { /* Memory session remains usable. */ }
  }
  const api = useMemo(() => createApiClient({ baseURL, getTokens: () => tokens.current, setTokens,
    onExpired: () => { setActor(null); setSessionError('Phiên đã hết hạn. Vui lòng đăng nhập lại.') } }), [baseURL])
  useEffect(() => {
    if (!tokens.current) return
    const controller = new AbortController()
    api.request('/auth/me', { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return
      if (data.student) { setTokens(null); setSessionError(STUDENT_MESSAGE); return }
      setActor(unwrap(data, 'admin')); setSessionError('')
    }).catch(error => { if (!controller.signal.aborted) setSessionError(error.message) }).finally(() => { if (!controller.signal.aborted) setRestoring(false) })
    return () => controller.abort()
  }, [api])
  async function login(identifier, password, signal) {
    let result
    try { result = await api.request('/auth/login', { method: 'POST', public: true, signal, body: { ...loginBody(identifier, password), login_method: 'password' } }) }
    catch (error) {
      if (error.code === 'FACE_NOT_REGISTERED') {
        setTokens(null); setActor(null); setSessionError('')
        throw new Error('Tài khoản cần hoàn tất đăng ký khuôn mặt. Hãy cập nhật server rồi thử lại.', { cause: error })
      }
      throw error
    }
    if (result.student) {
      setTokens(null); setActor(null); setSessionError('')
      throw new Error(STUDENT_MESSAGE)
    }
    setTokens(null); setActor(null); setSessionError('')
    const account = result.admin
    if (account?.role === 'SUPER_ADMIN') {
      if (typeof result.access_token !== 'string' || !result.access_token || typeof result.refresh_token !== 'string' || !result.refresh_token) {
        throw new Error('Phản hồi đăng nhập thiếu token hoặc thông tin quản trị viên.')
      }
      setTokens({ access_token: result.access_token, refresh_token: result.refresh_token })
      setActor(account); setSessionError('')
      return { requiresFaceVerification: false }
    }
    if (result.requires_face_enrollment === true) {
      if (account?.has_face_embedding !== false || typeof result.face_enrollment_token !== 'string' || !result.face_enrollment_token.trim()) {
        throw new Error('Server trả phản hồi đăng ký khuôn mặt không hợp lệ.')
      }
      return { mode: 'enroll', token: result.face_enrollment_token, account }
    }
    if (!account || account.has_face_embedding !== true
      || typeof result.access_token !== 'string' || !result.access_token
      || typeof result.refresh_token !== 'string' || !result.refresh_token) {
      throw new Error('Server chưa cấp phiên đăng nhập bằng mật khẩu hợp lệ.')
    }
    setTokens({ access_token: result.access_token, refresh_token: result.refresh_token })
    setActor(account); setSessionError('')
    return { requiresFaceVerification: false }
  }
  async function beginFaceLogin(identifier, signal) {
    const result = await api.request('/auth/face-login', {
      method: 'POST',
      public: true,
      signal,
      body: { email: identifier.trim() },
    })
    if (result.requires_face_verification !== true
      || typeof result.face_verify_token !== 'string' || !result.face_verify_token.trim()
      || result.admin?.has_face_embedding !== true) {
      throw new Error('Server chưa trả token đăng nhập bằng khuôn mặt hợp lệ.')
    }
    return { mode: 'login', token: result.face_verify_token, account: result.admin }
  }
  async function completeFaceEnrollment(faceEnrollmentToken, image, signal) {
    if (!(image instanceof Blob) || !image.size) throw new ApiError('Không có ảnh của lượt quét vừa hoàn tất. Hãy quét lại.', 0, 'INVALID_IMAGE')
    const form = new FormData()
    form.append('image', image, image.type === 'image/png' ? 'face.png' : 'face.jpg')
    const result = await api.requestWithToken('/auth/face-enroll', { method: 'POST', token: faceEnrollmentToken, signal, body: form })
    if (result.enrolled !== true) throw new ApiError('Server chưa xác nhận đăng ký khuôn mặt.', 200, 'INVALID_RESPONSE')
    if (typeof result.access_token !== 'string' || !result.access_token
      || typeof result.refresh_token !== 'string' || !result.refresh_token || !result.admin?.has_face_embedding) {
      throw new ApiError('Phản hồi đăng ký khuôn mặt thiếu token hoặc thông tin quản trị viên.', 200, 'INVALID_RESPONSE')
    }
    setTokens({ access_token: result.access_token, refresh_token: result.refresh_token })
    setActor(result.admin); setSessionError('')
    return result.admin
  }
  async function verifyFaceLogin(faceVerifyToken, image, signal) {
    if (!(image instanceof Blob) || !image.size) throw new ApiError('Không có ảnh của lượt quét vừa hoàn tất. Hãy quét lại.', 0, 'INVALID_IMAGE')
    const form = new FormData()
    form.append('image', image, image.type === 'image/png' ? 'face.png' : 'face.jpg')
    const result = await api.requestWithToken('/auth/face-verify', { method: 'POST', token: faceVerifyToken, signal, body: form })
    if (result.matched !== true) {
      if (result.matched === false) throw new ApiError('Khuôn mặt không khớp.', 422, 'FACE_VERIFICATION_FAILED', result.details)
      throw new ApiError('Server trả kết quả xác thực khuôn mặt không hợp lệ.', 200, 'INVALID_RESPONSE')
    }
    if (typeof result.access_token !== 'string' || !result.access_token
      || typeof result.refresh_token !== 'string' || !result.refresh_token || !result.admin) {
      throw new ApiError('Phản hồi xác thực khuôn mặt thiếu token hoặc thông tin quản trị viên.', 200, 'INVALID_RESPONSE')
    }
    setTokens({ access_token: result.access_token, refresh_token: result.refresh_token })
    setActor(result.admin); setSessionError('')
    return result.admin
  }
  async function refreshActor() { setActor(unwrap(await api.request('/auth/me'), 'admin')) }
  function clearSession() { setTokens(null); setActor(null); setSessionError(''); window.location.hash = '/app/login' }
  async function logout(signal) {
    await api.request('/auth/logout', { method: 'POST', signal, body: { refresh_token: tokens.current?.refresh_token } })
    clearSession()
  }
  function configure(value) {
    const next = normalizeBaseURL(value)
    localStorage.setItem('aegis.api-base', next); clearSession(); setBase(next)
  }
  return <Context.Provider value={{ api, baseURL, configure, actor, restoring, sessionError, login, beginFaceLogin, completeFaceEnrollment, verifyFaceLogin, logout, clearSession, refreshActor }}>{children}</Context.Provider>
}
