import { useCallback, useEffect, useState } from 'react'

export const CONNECTION_LABELS = { checking: 'Đang kiểm tra', online: 'Đã kết nối', offline: 'Mất kết nối' }

// Server có trả lời (kể cả 4xx) là còn kết nối. Lỗi mạng, quá thời gian và 5xx (proxy không tới được server) là mất kết nối.
export function useConnection(api) {
  const [state, setState] = useState({ status: 'checking', checkedAt: null }), [attempt, setAttempt] = useState(0)
  const check = useCallback(() => { setState(previous => ({ ...previous, status: 'checking' })); setAttempt(count => count + 1) }, [])
  useEffect(() => {
    const controller = new AbortController()
    const run = () => {
      if (document.hidden) return
      api.request('/health', { public: true, signal: controller.signal }).then(() => true, error => error.status > 0 && error.status < 500).then(online => {
        if (!controller.signal.aborted) setState({ status: online ? 'online' : 'offline', checkedAt: new Date() })
      })
    }
    run()
    const timer = setInterval(run, 60000)
    window.addEventListener('online', run); window.addEventListener('offline', run); document.addEventListener('visibilitychange', run)
    return () => {
      controller.abort(); clearInterval(timer)
      window.removeEventListener('online', run); window.removeEventListener('offline', run); document.removeEventListener('visibilitychange', run)
    }
  }, [api, attempt])
  return { ...state, check }
}
