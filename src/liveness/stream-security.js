// Chống giả lập luồng camera trên Web, lớp 1 + 2 của Nhóm 4 task 1.3:
// Long965/IrisSample-IriAegis-26T @ 30bdaf8 (nhánh task1.3_Stream_Liveness_detection,
// liveness_backend/static/js/stream_security.js, tài liệu Tich_hop_stream.md).
// Đây chỉ là chặn sớm ở trình duyệt; ai sửa được JS thì vẫn vượt được, nên
// kết quả cuối vẫn do server quyết định.

/** Lớp 1: tên camera ảo / phần mềm phát video làm webcam (so khớp chữ thường). */
export const VIRTUAL_CAMERA_KEYWORDS = Object.freeze([
  'virtual', 'obs', 'splitcam', 'manycam', 'snap camera',
  'iriun', 'droidcam', 'epoccam', 'xsplit', 'youcam',
  'fake', 'dummy', 'screen', 'capture', 'ndi', 'vcam', 'webcamoid',
  '.y4m', '.mjpeg', '.mp4', '.avi', '.mkv', 'file_device',
])

// Chỉ bản chạy Playwright (webServer.env VITE_STREAM_SECURITY_TEST=1) mới cho tắt kiểm tra:
// trình duyệt tự động hóa luôn có navigator.webdriver = true và camera giả lập.
// Bản build thật và server dev cho Nhóm 6 test không đọc cờ window này.
const TEST_BUILD = import.meta.env?.VITE_STREAM_SECURITY_TEST === '1'

/** Đang bật kiểm tra không? Ở bản test, chỉ bật khi test đặt window.__aegisStreamSecurity = 'on'. */
export function streamSecurityEnabled(win = globalThis.window) {
  return !TEST_BUILD || win?.__aegisStreamSecurity === 'on'
}

const isNative = fn => typeof fn === 'function' && Function.prototype.toString.call(fn).includes('[native code]')
const blocked = (code, reason, label = '') => Object.freeze({ safe: false, code, reason, label })

/**
 * Kiểm tra stream camera vừa mở. Trả { safe: true, label } hoặc
 * { safe: false, code: 'virtual-camera' | 'no-device' | 'automation' | 'hooked', reason }.
 */
export function checkStreamSecurity(stream, { nav = globalThis.navigator, win = globalThis.window, enabled = streamSecurityEnabled(win) } = {}) {
  if (!enabled) return Object.freeze({ safe: true, skipped: true })
  // Lớp 1: luồng và tên thiết bị.
  const track = stream?.getVideoTracks?.()?.[0]
  if (!track) return blocked('no-device', 'Không nhận được hình ảnh từ camera thật.')
  const label = String(track.label || '')
  const lower = label.toLowerCase()
  const keyword = VIRTUAL_CAMERA_KEYWORDS.find(word => lower.includes(word))
  if (keyword) return blocked('virtual-camera', `Phát hiện camera ảo hoặc video giả lập (${label}). Hãy dùng camera thật của thiết bị.`, label)
  const settings = typeof track.getSettings === 'function' ? track.getSettings() : {}
  if (!settings?.deviceId) return blocked('no-device', 'Camera không có định danh phần cứng hợp lệ. Hãy dùng camera thật của thiết bị.', label)
  // Lớp 2: trình duyệt tự động hóa và hàm mở camera bị ghi đè (F12, extension).
  if (nav?.webdriver) return blocked('automation', 'Phát hiện trình duyệt điều khiển tự động. Hãy mở trang bằng trình duyệt bình thường.', label)
  try {
    const devices = nav?.mediaDevices
    const prototype = win?.MediaDevices?.prototype?.getUserMedia
    const hooked = !isNative(devices?.getUserMedia)
      || (prototype !== undefined && !isNative(prototype))
      || (devices && Object.prototype.hasOwnProperty.call(devices, 'getUserMedia'))
    if (hooked) return blocked('hooked', 'Phát hiện can thiệp vào mã camera của trình duyệt. Hãy tải lại trang và không chỉnh sửa trang khi điểm danh.', label)
  } catch {
    return blocked('hooked', 'Không kiểm tra được tính toàn vẹn của camera trên trình duyệt này.', label)
  }
  return Object.freeze({ safe: true, label })
}

/** Ném lỗi (đã tắt camera) nếu stream không an toàn. Lỗi có code 'streamSecurity'. */
export function assertStreamSecurity(stream, options) {
  const result = checkStreamSecurity(stream, options)
  if (result.safe) return result
  stream?.getTracks?.().forEach(track => track.stop())
  const error = new Error(result.reason)
  error.code = 'streamSecurity'
  error.security = result
  throw error
}
