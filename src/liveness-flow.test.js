import test from 'node:test'
import assert from 'node:assert/strict'
import { LivenessStateMachine, angleDistance } from './liveness/liveness-state-machine.js'
import { FLASH_LIMITS, FLASH_PROFILE, backgroundMean, evaluateFlash, FlashSampler, lockCamera } from './liveness/flash-challenge.js'
import { EyeCalibration, eyeAspectRatio } from './liveness/landmark-input.js'
import { analyzeFramePixels, FRAME_QUALITY_LIMITS } from './liveness/frame-quality.js'

function frames() {
  const logic = new LivenessStateMachine(0); let now = 0, index = 0
  const frame = (values = {}) => { now += 34; index++; return logic.process({ count: 1, inFrame: true, timestamp: index, yaw: 0, pitch: 0, roll: 0, noseX: 100 + index * .2, noseY: 100, eyeRatio: .5, noseRatio: .5, eyeLeft: .95, eyeRight: .95, ...values }, now) }
  return { logic, frame, get now() { return now } }
}
function blink(d) { d.frame(); d.frame(); d.frame(); d.frame(); d.frame({ eyeLeft: .05, eyeRight: .05 }); d.frame() }
function turn(d) { d.frame({ yaw: -18, noseRatio: .4 }); d.frame({ yaw: 18, noseRatio: .6 }); d.frame(); d.frame(); d.frame() }
const gray = { r: 100, g: 100, b: 100 }
const colors = [{ id: 'red', rgb: [255, 0, 0] }, { id: 'green', rgb: [0, 230, 64] }, { id: 'blue', rgb: [0, 0, 255] }]
const row = (face, background = gray) => ({ ...face, background, count: 3 })
const samples = { baseline: row(gray), red: row({ r: 110, g: 98, b: 98 }), green: row({ r: 98, g: 108, b: 100 }), blue: row({ r: 98, g: 98, b: 110 }) }

test('group 4 port: ordered blink → both sides → center → measured flash; no early completion', () => {
  const d = frames(); blink(d); assert.equal(d.logic.state, 'turn')
  turn(d); assert.equal(d.logic.state, 'flash')
  d.logic.flashResult(evaluateFlash(colors, samples)); assert.equal(d.logic.state, 'active_passed')
  const early = frames(); early.logic.flashResult({ passed: true }); assert.equal(early.logic.state, 'waiting')
})
test('group 4 port: wink, closed from start, turning during blink do not complete blink', () => {
  for (const bad of [{ eyeLeft: .05 }, { eyeLeft: .05, eyeRight: .05 }]) {
    const d = frames(); for (let i = 0; i < 12; i++) d.frame(bad)
    assert.equal(d.logic.state, 'blink')
  }
  const d = frames(); d.frame(); d.frame(); d.frame(); d.frame(); d.frame({ yaw: 18 }); d.frame({ eyeLeft: .05, eyeRight: .05 }); d.frame()
  assert.equal(d.logic.state, 'blink')
})
test('group 4 port: both turns without perspective change never reach flash', () => {
  const d = frames(); blink(d)
  for (const yaw of [-18, 18, 0, 0, 0]) d.frame({ yaw })
  assert.equal(d.logic.state, 'turn')
})
test('group 4 port: multiple faces reset, face loss during flash fails, deadline and splice fail', () => {
  const d = frames(); blink(d); d.frame({ count: 2 }); assert.equal(d.logic.state, 'waiting')
  const e = frames(); blink(e); turn(e); e.frame({ count: 0 }); assert.equal(e.logic.state, 'failed')
  const f = frames(); f.frame(); f.frame({ pitch: 30 }); assert.equal(f.logic.state, 'failed')
  const g = frames(); g.logic.tick(25001); assert.equal(g.logic.state, 'failed')
  const h = frames(); h.frame(); h.logic.tick(1900); assert.equal(h.logic.state, 'failed')
})
test('group 4 port: frozen feature sequence fails before accepting a replay sequence', () => {
  const d = frames(); for (let i = 0; i < 32; i++) d.frame({ noseX: 100 })
  assert.equal(d.logic.state, 'failed')
  assert.match(d.logic.message, /đứng hình/)
})
test('flash 12 màu: thiếu mẫu, không phản xạ, sai thứ tự màu và quá chói đều không đạt', () => {
  assert.equal(evaluateFlash(colors, samples).passed, true)
  assert.equal(evaluateFlash(colors, { ...samples, blue: undefined }).passed, false)
  assert.equal(evaluateFlash(colors, { ...samples, blue: { ...samples.blue, background: null } }).passed, false)
  assert.equal(evaluateFlash([], samples).passed, false)
  assert.equal(evaluateFlash(colors, { baseline: samples.baseline, red: samples.baseline, green: samples.baseline, blue: samples.baseline }).passed, false)
  assert.equal(evaluateFlash(colors, { ...samples, red: samples.green, green: samples.blue, blue: samples.red }).passed, false)
  const glare = row({ r: 250, g: 250, b: 250 })
  assert.match(evaluateFlash(colors, { ...samples, red: glare, green: glare, blue: glare }).reason, /quá chói/)
})
test('flash 12 màu: ngưỡng Nhóm 4 @078f168, cho hụt một màu nhưng chặn phông nền đổi màu mạnh hơn mặt', () => {
  assert.equal(FLASH_PROFILE.sourceRevision, '078f168a8458996ed86781dd11f76fbf465fd711')
  assert.deepEqual(FLASH_LIMITS, { faceShift: .3, backgroundLead: 1.5, averageShift: .35, spoofBackground: 3, spoofRatio: 1.6 })
  const oneMissed = evaluateFlash(colors, { ...samples, green: samples.baseline })
  assert.equal(oneMissed.aligned, 2); assert.equal(oneMissed.passed, true)
  assert.equal(evaluateFlash(colors, { ...samples, green: samples.baseline, blue: samples.baseline }).passed, false)
  // Cả ảnh sáng lên đều nhau (đèn phòng, tự chỉnh sáng) không phải phản xạ màu.
  const brighter = row({ r: 130, g: 130, b: 130 })
  assert.equal(evaluateFlash(colors, { ...samples, red: brighter, green: brighter, blue: brighter }).passed, false)
  const tinted = key => row(samples[key], { r: 100 + (samples[key].r - 100) * 2, g: 100 + (samples[key].g - 100) * 2, b: 100 + (samples[key].b - 100) * 2 })
  const filter = evaluateFlash(colors, { ...samples, red: tinted('red'), green: tinted('green'), blue: tinted('blue') })
  assert.equal(filter.passed, false); assert.match(filter.reason, /Phông nền/)
})
test('flash 12 màu: phông nền chỉ tính ngoài khung mặt nới 12%; mặt kín khung thì lấy hai góc trên', () => {
  const width = 100, height = 100, data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(x >= 20 && x < 80 && y >= 20 && y < 80 ? [200, 0, 0, 255] : [10, 20, 30, 255], (y * width + x) * 4)
  assert.deepEqual(backgroundMean(data, width, height, { x: .25, y: .25, w: .5, h: .5 }), { r: 10, g: 20, b: 30 })
  assert.deepEqual(backgroundMean(data, width, height, { x: 0, y: 0, w: 1, h: 1 }), { r: 10, g: 20, b: 30 })
})
test('flash: waits for presented colors, settling frames and three distinct samples per phase', () => {
  const flash = new FlashSampler(0, colors)
  flash.add(samples.baseline, 40, .04); flash.add(samples.baseline, 70, .04)
  assert.equal(flash.samples.baseline.count, 1)
  flash.add(samples.baseline, 80, .08); flash.add(samples.baseline, 120, .12)
  assert.equal(flash.phase(150).color, 'red')
  flash.add(samples.red, 300, .3); assert.equal(flash.samples.red, undefined)
  // A delayed paint starts its own settling interval.
  let now = 450
  for (const [index, { id }] of colors.entries()) {
    flash.present(id, now, now / 1000)
    flash.add(samples[id], now + 150, (now + 150) / 1000); assert.equal(flash.samples[id], undefined)
    for (const ms of [210, 300, 400]) flash.add(samples[id], now + ms, (now + ms) / 1000)
    assert.equal(flash.phase(now + 449).color, id)
    assert.equal(flash.phase(now + 450).color, colors[index + 1]?.id || 'off')
    now += 480
  }
  assert.equal(flash.phase(now).done, false); assert.equal(flash.result().passed, false)
  flash.present('off', now, now / 1000)
  assert.equal(flash.phase(now + 219).done, false); assert.equal(flash.phase(now + 220).done, true)
  assert.equal(flash.result().passed, true)
  assert.deepEqual(flash.result().trace.map(item => item.phase), ['baseline', 'red', 'green', 'blue'].flatMap(key => [key, key, key]))
})
test('camera: requested manual mode is verified and restored; unsupported is never declared locked', async () => {
  let settings = { exposureMode: 'continuous', whiteBalanceMode: 'continuous' }
  const track = { readyState: 'live', getCapabilities: () => ({ exposureMode: ['continuous', 'manual'], whiteBalanceMode: ['continuous', 'manual'] }), getSettings: () => settings,
    applyConstraints: async options => { settings = { ...settings, ...options.advanced[0] } } }
  const lock = await lockCamera(track); assert.equal(lock.exposure, true); assert.equal(lock.whiteBalance, true)
  await lock.release(); assert.equal(settings.exposureMode, 'continuous')
  const missing = await lockCamera({ readyState: 'live' }); assert.equal(missing.exposure, false); assert.equal(missing.whiteBalance, false); await missing.release()
})
test('eye adapter: session calibration handles different eyes without hardcoded 0.85 blink', () => {
  const eyes = new EyeCalibration(), open = { earLeft: .18, earRight: .2, blinkLeft: .2, blinkRight: .25, yaw: 0 }
  for (let i = 0; i < 8; i++) eyes.measure(open, i * 100)
  assert.ok(eyes.measure(open, 900).eyeLeft >= .75)
  const closed = eyes.measure({ ...open, earLeft: .06, earRight: .06, blinkLeft: .55, blinkRight: .6 }, 1000)
  assert.ok(closed.eyeLeft <= .15 && closed.eyeRight <= .15)
  eyes.reset(); assert.equal(eyes.measure({ ...open, blinkLeft: .9, blinkRight: .9 }, 1100).calibrating, true)
})
test('eye geometry respects non-square input aspect ratio', () => {
  const px = [{ x: 100, y: 100 }, { x: 120, y: 85 }, { x: 180, y: 85 }, { x: 200, y: 100 }, { x: 180, y: 115 }, { x: 120, y: 115 }]
  for (const [w, h] of [[1280, 720], [720, 1280]]) assert.ok(Math.abs(eyeAspectRatio(px.map(p => ({ x: p.x / w, y: p.y / h })), [0,1,2,3,4,5], w, h) - .3) < 1e-8)
})

test('pose continuity: Euler wrap is a small motion; a real adjacent-frame jump still fails', () => {
  assert.equal(angleDistance(179, -179), 2)
  assert.equal(angleDistance(-179, 179), 2)
  const d = frames(); d.frame({ roll: 179 }); d.frame({ roll: -179 })
  assert.equal(d.logic.state, 'blink'); assert.equal(d.logic.snapshot().motion.roll, 2)
  d.frame({ roll: -140 }); assert.equal(d.logic.state, 'failed')
  assert.equal(d.logic.snapshot().motion.roll, 39)
})

test('pose tracking rejects a real 30-degree head tilt while accepting the Euler wrap', () => {
  const d = frames(); d.frame({ roll: 30 })
  assert.equal(d.logic.state, 'failed')
  assert.match(d.logic.message, /Đầu nghiêng quá lớn/)
})

test('pose continuity: recalibration discards stale pose and all challenge progress', () => {
  const d = frames(); blink(d); assert.equal(d.logic.state, 'turn')
  d.frame({ count: 0 })
  d.frame({ calibrating: true, pitch: 35, eyeLeft: undefined, eyeRight: undefined })
  assert.equal(d.logic.state, 'waiting'); assert.equal(d.logic.previous, null)
  d.frame({ pitch: 35 }); assert.equal(d.logic.state, 'blink')
  assert.equal(d.logic.left, false); assert.equal(d.logic.closed, false)
  assert.equal(d.logic.flashResult({ passed: true }).state, 'blink')
})

test('pose continuity: slow browser frame resets challenge instead of accusing a splice or accepting it', () => {
  const d = frames(); blink(d)
  const state = d.logic.process({ count: 1, inFrame: true, timestamp: 100, yaw: 0, pitch: 40, roll: 0 }, d.now + 400)
  assert.equal(state.state, 'waiting'); assert.equal(state.recalibrate, true)
  assert.equal(d.logic.previous, null); assert.equal(d.logic.flashResult({ passed: true }).state, 'waiting')
})

test('eye adapter: unstable startup pose cannot establish a baseline; stable pose can', () => {
  const eyes = new EyeCalibration()
  const sample = { earLeft: .2, earRight: .2, blinkLeft: .15, blinkRight: .15, yaw: 0, pitch: 0, roll: 0 }
  for (let i = 0; i < 12; i++) assert.equal(eyes.measure({ ...sample, pitch: i % 2 ? 35 : 0 }, i * 100).calibrating, true)
  for (let i = 0; i < 8; i++) eyes.measure(sample, 1200 + i * 100)
  assert.equal(eyes.measure(sample, 2100).calibrating, false)
})

test('tracking: brief profile loss preserves the turn step; sustained loss and multiple faces reset it', () => {
  const d = frames(); blink(d)
  d.frame({ count: 0 }); const recovered = d.frame({ yaw: -18, noseRatio: .4 })
  assert.equal(recovered.state, 'turn'); assert.equal(recovered.left, true)
  const multiple = d.frame({ count: 2 }); assert.equal(multiple.state, 'waiting'); assert.equal(multiple.recalibrate, true)
  const e = frames(); blink(e)
  for (let i = 0; i < 17; i++) e.frame({ count: 0 })
  assert.equal(e.logic.state, 'waiting'); assert.match(e.logic.restartReason, /500 ms/)
})

test('tracking: stable low frame rate is not treated as a fresh interruption at every frame', () => {
  const logic = new LivenessStateMachine(0)
  for (let i = 1; i <= 8; i++) {
    const state = logic.process({ timestamp: i * .3, count: 1, inFrame: true, calibrating: i <= 4,
      yaw: 0, pitch: 0, roll: 0, noseX: 100 + i, noseY: 100, eyeRatio: .5, noseRatio: .5, eyeLeft: 1, eyeRight: 1 }, i * 300)
    assert.notEqual(state.recalibrate, true)
  }
  assert.equal(logic.state, 'blink')
})

test('tracking guidance distinguishes supported face conditions and preserves the cause at timeout', () => {
  const cases = [
    [{ count: 0, faceIssue: 'noFace' }, 'Chưa phát hiện khuôn mặt.'],
    [{ count: 0, faceIssue: 'lowLight' }, 'Khuôn mặt chưa đủ sáng.'],
    [{ count: 1, inFrame: false, faceIssue: 'position' }, 'Hãy đến gần camera hơn'],
    [{ count: 2, inFrame: false, faceIssue: 'multiple' }, 'Chỉ để một người trong khung hình.'],
  ]
  for (const [sample, message] of cases) {
    const d = frames()
    assert.match(d.frame(sample).message, new RegExp(message))
  }
  const noFace = frames()
  noFace.frame({ count: 0, faceIssue: 'noFace' })
  assert.equal(noFace.logic.tick(25001).message, 'Chưa phát hiện khuôn mặt. Hãy nhìn về camera và đưa khuôn mặt vào giữa khung hình.')
})

test('frame quality measurements identify low light and soft focus without classifying a clear pattern', () => {
  const makePixels = (value, checker = false) => {
    const size = FRAME_QUALITY_LIMITS.sampleSize
    const data = new Uint8ClampedArray(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4
        const pixel = checker && (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? value - 18 : value
        data[offset] = pixel; data[offset + 1] = pixel; data[offset + 2] = pixel; data[offset + 3] = 255
      }
    }
    return data
  }
  const dark = analyzeFramePixels(makePixels(20), 32, 32)
  const blurry = analyzeFramePixels(makePixels(100), 32, 32)
  const clear = analyzeFramePixels(makePixels(100, true), 32, 32)
  assert.ok(dark.luminance < FRAME_QUALITY_LIMITS.lowLightLuminance)
  assert.ok(blurry.sharpness < FRAME_QUALITY_LIMITS.lowSharpnessVariance)
  assert.ok(clear.sharpness > FRAME_QUALITY_LIMITS.lowSharpnessVariance)
})

test('flash: missing presentation or fresh frames times out and reports counts, never a pass', () => {
  const flash = new FlashSampler(0, colors)
  flash.add(samples.baseline, 40, .04); flash.add(samples.baseline, 80, .08); flash.add(samples.baseline, 120, .12)
  assert.equal(flash.phase(150).color, 'red')
  flash.phase(1400)
  const result = flash.result(); assert.equal(result.passed, false)
  assert.equal(result.counts.baseline, 3); assert.equal(result.counts.red, 0)
  assert.match(result.reason, /frame/)
})

test('watchdog: a fresh result after slow inference is not a camera stall; duplicate frames still stall', () => {
  const logic = new LivenessStateMachine(0)
  assert.notEqual(logic.process({ timestamp: .1, count: 0 }, 2200).state, 'failed')
  assert.equal(logic.lastFrameAt, 2200)
  assert.equal(logic.process({ timestamp: .1, count: 0 }, 4100).state, 'failed')
  const expired = new LivenessStateMachine(0)
  assert.equal(expired.process({ timestamp: 25.1, count: 1 }, 25100).state, 'failed')
})

test('watchdog: switching frame clock discards every challenge step without extending its deadline', () => {
  const d = frames(); blink(d); turn(d)
  const started = d.logic.started
  d.logic.reacquire(900, 'Callback video không cấp frame')
  assert.equal(d.logic.state, 'waiting'); assert.equal(d.logic.left, false); assert.equal(d.logic.previous, null)
  assert.equal(d.logic.started, started); assert.equal(d.logic.flashResult({ passed: true }).state, 'waiting')
  assert.equal(d.logic.tick(25001).state, 'failed')
})
