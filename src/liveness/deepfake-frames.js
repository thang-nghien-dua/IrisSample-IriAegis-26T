// Gom khung hình cho model deepfake 6 kênh của Nhóm 4 (Doc/DeepFake/Logic_Deepfake_6ch.md):
// chụp mỗi 150 ms trong lúc chớp mắt và quay đầu, giữ tối đa 12 khung hình gần nhất.
export const DEEPFAKE_LIMITS = Object.freeze({ interval: 150, maxFrames: 12, minFrames: 2, expand: .25 })

// TẠM TẮT từ 30/12/2026 theo yêu cầu của Nhóm 4: model task1.5 chặn nhầm người thật.
// Bật lại: đặt VITE_DEEPFAKE_CHECK=on trong .env.local rồi chạy lại web (hoặc build lại).
// Chỉ bản chạy Playwright (VITE_STREAM_SECURITY_TEST=1) mới đọc cờ window, để test được cả hai trạng thái.
export function deepfakeEnabled(win = globalThis.window, env = import.meta.env) {
  return env?.VITE_DEEPFAKE_CHECK === 'on' || (env?.VITE_STREAM_SECURITY_TEST === '1' && win?.__aegisDeepfake === 'on')
}

/** Khung mặt nới 25% mỗi phía, kẹp trong ảnh; cùng cách cắt với _crop_and_preprocess của Nhóm 4. */
export function deepfakeCrop(bbox, width, height) {
  const padX = bbox.w * DEEPFAKE_LIMITS.expand, padY = bbox.h * DEEPFAKE_LIMITS.expand
  const x = Math.trunc(Math.max(0, (bbox.x - padX) * width)), y = Math.trunc(Math.max(0, (bbox.y - padY) * height))
  const right = Math.trunc(Math.min(width, (bbox.x + bbox.w + padX) * width)), bottom = Math.trunc(Math.min(height, (bbox.y + bbox.h + padY) * height))
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) }
}

export class DeepfakeFrames {
  constructor(createCanvas = () => document.createElement('canvas')) {
    this.createCanvas = createCanvas; this.frames = []; this.spare = []; this.last = -Infinity
  }
  get count() { return this.frames.length }
  capture(video, now) {
    if (now - this.last < DEEPFAKE_LIMITS.interval) return false
    this.last = now
    const canvas = this.frames.length >= DEEPFAKE_LIMITS.maxFrames ? this.frames.shift() : this.spare.pop() || this.createCanvas()
    if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
    if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    this.frames.push(canvas)
    return true
  }
  /** API /ai/detect-deepfake không nhận khung mặt nên phải cắt trước. Mọi khung hình cắt cùng một vùng để giữ đúng chuyển động. */
  crops(bbox) {
    return this.frames.map(frame => {
      const region = deepfakeCrop(bbox, frame.width, frame.height), canvas = this.createCanvas()
      canvas.width = region.width; canvas.height = region.height
      canvas.getContext('2d').drawImage(frame, region.x, region.y, region.width, region.height, 0, 0, region.width, region.height)
      return canvas
    })
  }
  /** Lượt mới hoặc đổi người: bỏ hết khung hình cũ, giữ canvas để dùng lại. */
  clear() { this.spare.push(...this.frames); this.frames = []; this.last = -Infinity }
  /** Trả bộ nhớ canvas ngay (Safari iPhone giới hạn tổng bộ nhớ canvas). */
  release() { this.clear(); for (const canvas of this.spare) { canvas.width = 0; canvas.height = 0 } this.spare = [] }
}
