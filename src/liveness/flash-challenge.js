// Nháy 3-4 màu ngẫu nhiên từ bộ 12 màu, Nhóm 4 nhánh task1.5 @ 078f168
// (liveness_backend/main.py: evaluate_multicolor_flash_cycle, extract_face_core_rgb,
// extract_background_rgb; Doc/Flash/Logic_Flash_12_Mau_Web.md).
// Server chọn màu; Web đo phản xạ trên mặt và phông nền rồi chấm theo đúng công thức, ngưỡng của họ.
// Khác bản gốc: mỗi màu lấy trung bình ít nhất ba khung hình thay vì một ảnh JPEG.
export const FLASH_TIMING = Object.freeze({ baseline: 150, settle: 200, color: 450, recovery: 220 })
export const FLASH_LIMITS = Object.freeze({ faceShift: .30, backgroundLead: 1.5, averageShift: .35, spoofBackground: 3, spoofRatio: 1.6 })
export const FLASH_PROFILE = Object.freeze({ sourceRevision: '078f168a8458996ed86781dd11f76fbf465fd711', stimulus: 'face-contour-perimeter', maxLuma: 240 })

const CHANNELS = ['r', 'g', 'b']
const validRGB = row => !!row && CHANNELS.every(key => Number.isFinite(row[key]) && row[key] >= 0 && row[key] <= 255)
const toVector = row => CHANNELS.map(key => row[key])
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0)
const luma = row => .299 * row.r + .587 * row.g + .114 * row.b

/** Hướng màu đã trừ trung bình, để thay đổi độ sáng đồng đều không được tính là phản xạ. */
function colorDirection(rgb) {
  const mean = (rgb[0] + rgb[1] + rgb[2]) / 3, centered = rgb.map(value => value - mean)
  const norm = Math.hypot(...centered)
  return norm > 1e-6 ? centered.map(value => value / norm) : [0, 0, 0]
}

/**
 * colors: [{ id, name, rgb }] theo đúng thứ tự server trả.
 * samples: { baseline, [id]: { r, g, b, background: { r, g, b }, count } }.
 */
export function evaluateFlash(colors, samples) {
  const details = { colors: colors.map(color => color.id), samples,
    counts: Object.fromEntries(['baseline', ...colors.map(color => color.id)].map(key => [key, samples[key]?.count || 0])) }
  const complete = row => row?.count > 0 && validRGB(row) && validRGB(row.background)
  if (!colors.length || !complete(samples.baseline) || !colors.every(color => complete(samples[color.id]))) {
    return { ...details, passed: false, reason: 'Không đủ mẫu ánh sáng trên khuôn mặt. Hãy thử lại.' }
  }
  if (colors.every(color => luma(samples[color.id]) > FLASH_PROFILE.maxLuma)) return { ...details, passed: false, reason: 'Vùng mặt quá chói để kiểm tra phản xạ.' }
  const baseFace = toVector(samples.baseline), baseBackground = toVector(samples.baseline.background)
  const steps = colors.map(color => {
    const direction = colorDirection(color.rgb), row = samples[color.id]
    const face = dot(toVector(row).map((value, index) => value - baseFace[index]), direction)
    const background = dot(toVector(row.background).map((value, index) => value - baseBackground[index]), direction)
    return { id: color.id, face, background,
      aligned: face >= FLASH_LIMITS.faceShift && face - background >= -FLASH_LIMITS.backgroundLead,
      backgroundSpoof: background > FLASH_LIMITS.spoofBackground && background > Math.max(face, 0) * FLASH_LIMITS.spoofRatio }
  })
  const aligned = steps.filter(step => step.aligned).length
  const required = Math.max(2, colors.length - 1)
  const shift = steps.reduce((sum, step) => sum + step.face, 0) / steps.length
  const report = { ...details, steps, aligned, required, shift }
  if (steps.filter(step => step.backgroundSpoof).length >= required) {
    return { ...report, passed: false, reason: 'Phông nền đổi màu mạnh hơn khuôn mặt. Tránh ngồi sát tường bóng, gương hoặc màn hình khác rồi thử lại.' }
  }
  const passed = aligned >= required && shift >= FLASH_LIMITS.averageShift
  return { ...report, passed, reason: passed ? '' : `Phản xạ ánh sáng không đạt: ${aligned}/${colors.length} màu, cần ít nhất ${required}. Chưa xác nhận liveness; đây chưa phải kết quả FAKE từ MiniVision.` }
}

export class FlashSampler {
  constructor(now, colors) {
    this.colors = colors; this.order = ['baseline', ...colors.map(color => color.id), 'off']
    this.stage = 'baseline'; this.requestedAt = now; this.presentedAt = now
    this.presentedMediaTime = -Infinity; this.samples = {}; this.lastTimestamp = -Infinity; this.trace = []
    this.presentations = []; this.skipped = { awaitingPaint: 0, settling: 0, staleTimestamp: 0, invalidRGB: 0 }
  }
  // The UI acknowledges each color after commit and two animation frames. This
  // bounds paint scheduling; it cannot confirm physical display/camera latency.
  present(color, now, mediaTime, display) {
    if (color !== this.stage || this.presentedAt !== null) return
    this.presentedAt = now; this.presentedMediaTime = mediaTime
    this.presentations.push({ color, requestedAtMs: this.requestedAt, acknowledgedAtMs: now, mediaTime,
      delayMs: now - this.requestedAt, ...(display ? { display } : {}) })
  }
  phase(now) {
    if (this.failure) return { color: 'off', sample: null, done: true }
    const elapsed = this.presentedAt === null ? null : now - this.presentedAt
    if (this.stage === 'off') {
      this.complete = elapsed !== null && elapsed >= FLASH_TIMING.recovery
      return { color: 'off', sample: null, done: this.complete }
    }
    const hold = this.stage === 'baseline' ? FLASH_TIMING.baseline : FLASH_TIMING.color
    if (elapsed !== null && elapsed >= hold && this.samples[this.stage]?.count >= 3) {
      this.stage = this.order[this.order.indexOf(this.stage) + 1]
      this.requestedAt = now; this.presentedAt = null
      return { color: this.stage, sample: null, done: false }
    }
    if ((elapsed === null && now - this.requestedAt > 1200) || elapsed > 1200) {
      this.failure = 'Không lấy đủ frame theo màu đã hiển thị. Hãy giữ trang ở phía trước và thử lại.'
      return { color: 'off', sample: null, done: true }
    }
    const settled = elapsed !== null && elapsed >= (this.stage === 'baseline' ? 0 : FLASH_TIMING.settle)
    return { color: this.stage, sample: settled ? this.stage : null, done: false }
  }
  /** rgb: { r, g, b, background: { r, g, b } } của một khung hình. */
  add(rgb, now, timestamp, metadata) {
    const phase = this.phase(now)
    const settle = this.stage === 'baseline' ? 0 : FLASH_TIMING.settle / 1000
    if (!phase.sample) { this.skipped[this.presentedAt === null ? 'awaitingPaint' : 'settling']++; return }
    if (timestamp <= this.lastTimestamp || timestamp < this.presentedMediaTime + settle) { this.skipped.staleTimestamp++; return }
    this.lastTimestamp = timestamp
    if (!validRGB(rgb) || !validRGB(rgb.background)) { this.skipped.invalidRGB++; return }
    const previous = this.samples[phase.sample], count = (previous?.count || 0) + 1
    const average = (before, value) => Object.fromEntries(CHANNELS.map(key => [key, ((before?.[key] || 0) * (count - 1) + value[key]) / count]))
    this.samples[phase.sample] = { ...average(previous, rgb), background: average(previous?.background, rgb.background), count }
    this.trace.push({ phase: phase.sample, afterDisplayMs: Math.round(now - this.presentedAt),
      timestamp, mediaAfterDisplayMs: Number.isFinite(this.presentedMediaTime) ? (timestamp - this.presentedMediaTime) * 1000 : null,
      frameMetadata: Object.fromEntries(['captureTime', 'presentationTime', 'expectedDisplayTime', 'presentedFrames', 'processingDuration'].filter(key => Number.isFinite(metadata?.[key])).map(key => [key, metadata[key]])),
      r: rgb.r, g: rgb.g, b: rgb.b, background: { ...rgb.background } })
    this.trace = this.trace.slice(-128)
  }
  result() {
    const report = { ...evaluateFlash(this.colors, this.samples), trace: [...this.trace], presentations: [...this.presentations], skipped: { ...this.skipped }, timing: FLASH_TIMING, limits: FLASH_LIMITS, profile: FLASH_PROFILE }
    if (this.failure || !this.complete) return { ...report, passed: false, reason: this.failure || 'Chưa hoàn thành các pha ánh sáng.' }
    return report
  }
}

export function sampleFaceCore(canvas, box) {
  if (!box) return null
  const x = Math.max(0, Math.floor(box.originX + box.width * .22)), y = Math.max(0, Math.floor(box.originY + box.height * .22))
  const width = Math.min(canvas.width - x, Math.floor(box.width * .56)), height = Math.min(canvas.height - y, Math.floor(box.height * .56))
  if (width < 12 || height < 12) return null
  const { data } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(x, y, width, height)
  let r = 0, g = 0, b = 0, count = 0
  for (let py = 0; py < height; py += 4) for (let px = 0; px < width; px += 4) {
    const i = (py * width + px) * 4
    r += data[i]; g += data[i + 1]; b += data[i + 2]; count++
  }
  return count ? { r: r / count, g: g / count, b: b / count } : null
}

/** Trung bình RGB ngoài khung mặt đã nới 12%; mặt kín khung hình thì lấy hai góc trên. box theo tỉ lệ 0..1. */
export function backgroundMean(data, width, height, box) {
  const x1 = (box.x - box.w * .12) * width, x2 = (box.x + box.w * 1.12) * width
  const y1 = (box.y - box.h * .12) * height, y2 = (box.y + box.h * 1.12) * height
  const mean = keep => {
    let r = 0, g = 0, b = 0, count = 0
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (!keep(x + .5, y + .5)) continue
      const i = (y * width + x) * 4
      r += data[i]; g += data[i + 1]; b += data[i + 2]; count++
    }
    return count ? { r: r / count, g: g / count, b: b / count } : null
  }
  return mean((x, y) => x < x1 || x > x2 || y < y1 || y > y2)
    || mean((x, y) => y < Math.max(4, height / 10) && (x < Math.max(4, width / 10) || x > width - Math.max(4, width / 10)))
}

/** Phông nền chỉ cần màu trung bình nên đọc trên bản thu nhỏ, không đọc hết điểm ảnh của khung hình. */
export function sampleBackground(canvas, box, scratch) {
  if (!box || !canvas.width || !canvas.height) return null
  const scale = Math.min(1, 160 / Math.max(canvas.width, canvas.height))
  const width = Math.max(1, Math.round(canvas.width * scale)), height = Math.max(1, Math.round(canvas.height * scale))
  if (scratch.width !== width) scratch.width = width
  if (scratch.height !== height) scratch.height = height
  const context = scratch.getContext('2d', { willReadFrequently: true })
  context.drawImage(canvas, 0, 0, width, height)
  return backgroundMean(context.getImageData(0, 0, width, height).data, width, height,
    { x: box.originX / canvas.width, y: box.originY / canvas.height, w: box.width / canvas.width, h: box.height / canvas.height })
}

export async function lockCamera(track) {
  let capabilities, original
  try { capabilities = track.getCapabilities?.() || {}; original = track.getSettings?.() || {} } catch { capabilities = {}; original = {} }
  const requested = {}, restore = {}
  for (const key of ['exposureMode', 'whiteBalanceMode']) {
    if (capabilities[key]?.includes('manual') && original[key]) { requested[key] = 'manual'; restore[key] = original[key] }
  }
  let released = false
  const release = async () => {
    if (released) return
    released = true
    if (Object.keys(restore).length && track.readyState === 'live') {
      try { await track.applyConstraints({ advanced: [restore] }) } catch { /* Track/driver may stop while restoring. */ }
    }
  }
  let applied = false
  try { if (Object.keys(requested).length) { await track.applyConstraints({ advanced: [requested] }); applied = true } } catch { /* Same as Android: no assumed hardware lock; still measure reflection. */ }
  let settings
  try { settings = track.getSettings?.() || {} } catch { settings = {} }
  return { exposure: applied && requested.exposureMode === 'manual' && settings.exposureMode === 'manual', whiteBalance: applied && requested.whiteBalanceMode === 'manual' && settings.whiteBalanceMode === 'manual', release }
}
