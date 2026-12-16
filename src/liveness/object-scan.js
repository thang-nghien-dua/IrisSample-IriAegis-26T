// Quét vật thể gian lận song song khi đang xác thực (Nhóm 4 task 1.3, Object_Detection_Web.md):
// khoảng 2 khung hình/giây gửi POST /api/v1/ai/detect-spoof-object, không gửi chồng request.
import { detectSpoofObject } from './client.js'

export const OBJECT_SCAN_INTERVAL_MS = 500

export class ObjectScanner {
  constructor({ detect = detectSpoofObject, interval = OBJECT_SCAN_INTERVAL_MS, onDetected = () => {} } = {}) {
    this.detect = detect; this.interval = interval; this.onDetected = onDetected
    this.controller = new AbortController()
    this.busy = false; this.last = -Infinity
    this.scans = 0; this.errors = 0; this.unavailable = false; this.stopped = false; this.found = null
  }

  /** Gọi mỗi khung hình; tự giãn cách và bỏ qua khi request trước chưa xong. */
  maybeScan(now, makeBlob) {
    if (this.stopped || this.unavailable || this.busy || now - this.last < this.interval) return false
    this.busy = true; this.last = now
    Promise.resolve().then(makeBlob)
      .then(blob => this.detect(blob, { signal: this.controller.signal }))
      .then(result => {
        if (this.stopped) return
        this.scans++
        if (result.detected) { this.found = result; this.onDetected(result) }
      })
      .catch(error => this.#failure(error))
      .finally(() => { this.busy = false })
    return true
  }

  /** Lượt quét cuối trên ảnh sắp gửi xác thực. null nếu dịch vụ không có API này hoặc lỗi mạng. */
  async final(blob) {
    if (this.unavailable) return null
    try {
      const result = await this.detect(blob, { signal: this.controller.signal })
      this.scans++
      return result
    } catch (error) { this.#failure(error); return null }
  }

  #failure(error) {
    if (this.stopped || error?.name === 'AbortError') return
    this.errors++
    // Server Nhóm 4 bản cũ (task 1.2) chưa có API quét vật thể: dừng quét, không chặn người dùng.
    if ([404, 405].includes(error?.status)) this.unavailable = true
  }

  stop() { this.stopped = true; this.controller.abort() }

  report() { return { scans: this.scans, errors: this.errors, unavailable: this.unavailable, detected: this.found?.label || null } }
}

export function spoofObjectMessage(result) {
  return `Phát hiện ${result?.labelVi || 'vật thể lạ'} trước camera. Hãy cất thiết bị/ảnh đi và để khuôn mặt thật trước camera.`
}
