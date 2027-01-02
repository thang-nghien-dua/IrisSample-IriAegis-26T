import { useEffect, useRef, useState } from 'react'
import { Button, LoadingState } from '../ui'
import { RequestError } from './common.jsx'
import { readQrCode } from './qr.js'

const SCAN_MS = 150
const SCAN_SIZE = 720

function cameraMessage(error) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return 'Camera cần địa chỉ HTTPS. Mở lại trang bằng link https.'
  if (error?.name === 'NotAllowedError') return 'Trình duyệt chưa được phép dùng camera. Cấp quyền trong cài đặt rồi thử lại.'
  if (error?.name === 'NotFoundError') return 'Không tìm thấy camera trên thiết bị này.'
  if (error?.name === 'NotReadableError') return 'Camera đang bận. Đóng ứng dụng khác đang dùng camera rồi thử lại.'
  return 'Không mở được camera. Hãy thử lại.'
}

/** Quét mã trong trang bằng camera sau. jsQR chạy được trên cả Safari iPhone, nơi chưa có BarcodeDetector. */
export function QrScanner({ onCode, onCancel }) {
  const video = useRef(null), found = useRef(onCode)
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [hint, setHint] = useState(''), [attempt, setAttempt] = useState(0)
  useEffect(() => { found.current = onCode })
  useEffect(() => {
    let stopped = false, stream, timer
    const element = video.current, canvas = document.createElement('canvas')
    const stop = () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(track => track.stop()); element.srcObject = null }
    setReady(false); setError(''); setHint('')
    async function start() {
      try {
        const [media, { default: jsQR }] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }),
          import('jsqr'),
        ])
        stream = media
        if (stopped) { media.getTracks().forEach(track => track.stop()); return }
        element.srcObject = media
        await element.play()
        if (stopped) return
        setReady(true)
        const context = canvas.getContext('2d', { willReadFrequently: true })
        const scan = () => {
          if (stopped) return
          const side = Math.min(element.videoWidth, element.videoHeight)
          if (side && element.readyState >= 2 && !document.hidden) {
            // Chỉ đọc ô vuông giữa khung hình, đúng phần sinh viên đang thấy.
            const size = canvas.width = canvas.height = Math.min(side, SCAN_SIZE)
            context.drawImage(element, (element.videoWidth - side) / 2, (element.videoHeight - side) / 2, side, side, 0, 0, size, size)
            const result = jsQR(context.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })
            const code = readQrCode(result?.data)
            if (code) { stop(); found.current(code); return }
            if (result?.data) setHint('Đây không phải mã QR điểm danh.')
          }
          timer = setTimeout(scan, SCAN_MS)
        }
        scan()
      } catch (failure) {
        if (stopped) { stream?.getTracks().forEach(track => track.stop()); return }
        stop(); setError(cameraMessage(failure))
      }
    }
    start()
    return stop
  }, [attempt])
  return <div className="qr-scanner">
    <div className="qr-scanner-view" hidden={!!error}><video ref={video} muted playsInline aria-label="Camera quét mã QR" />{!ready && <LoadingState label="Đang mở camera…" />}</div>
    {error ? <RequestError error={error} /> : <p role="status">{hint || 'Đưa mã QR trên màn hình lớp vào giữa khung.'}</p>}
    <div className="ui-actions">{error && <Button onClick={() => setAttempt(count => count + 1)}>Thử lại</Button>}<Button variant="secondary" onClick={onCancel}>Hủy</Button></div>
  </div>
}
