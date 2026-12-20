import test from 'node:test'
import assert from 'node:assert/strict'
import { assertStreamSecurity, checkStreamSecurity } from './liveness/stream-security.js'
import { ObjectScanner, spoofObjectMessage } from './liveness/object-scan.js'
import { detectSpoofObject } from './liveness/client.js'

const nativeDevices = () => Object.create({ getUserMedia: Math.max })
const env = (patch = {}) => ({ enabled: true, win: {}, nav: { webdriver: false, mediaDevices: nativeDevices(), ...patch } })
function stream(label = 'FaceTime HD Camera', settings = { deviceId: 'cam-1' }) {
  const track = { label, stopped: false, getSettings: () => settings, stop() { this.stopped = true } }
  return { track, getVideoTracks: () => [track], getTracks: () => [track] }
}

test('lớp 1: camera thật qua, camera ảo/video giả bị chặn', () => {
  for (const label of ['FaceTime HD Camera', 'Integrated Camera', 'Front Camera', 'ACER HD User Facing', 'camera2 1, facing front', ''])
    assert.equal(checkStreamSecurity(stream(label), env()).safe, true, label)
  for (const label of ['OBS Virtual Camera', 'SplitCam (Windows Virtual Camera)', 'ManyCam Video Source', 'DroidCam Source 3', 'fake_device_0', 'video_test.y4m']) {
    const result = checkStreamSecurity(stream(label), env())
    assert.equal(result.safe, false, label); assert.equal(result.code, 'virtual-camera')
  }
})

test('lớp 1: không có track hoặc deviceId thì chặn', () => {
  assert.equal(checkStreamSecurity({ getVideoTracks: () => [] }, env()).code, 'no-device')
  assert.equal(checkStreamSecurity(stream('Cam', {}), env()).code, 'no-device')
})

test('lớp 2: WebDriver và getUserMedia bị ghi đè (F12/extension) bị chặn', () => {
  assert.equal(checkStreamSecurity(stream(), env({ webdriver: true })).code, 'automation')
  const hooked = nativeDevices(); hooked.getUserMedia = async () => null
  assert.equal(checkStreamSecurity(stream(), env({ mediaDevices: hooked })).code, 'hooked')
  assert.equal(checkStreamSecurity(stream(), env({ mediaDevices: { getUserMedia: async () => null } })).code, 'hooked')
  const proto = { ...env(), win: { MediaDevices: { prototype: { getUserMedia: async () => null } } } }
  assert.equal(checkStreamSecurity(stream(), proto).code, 'hooked')
})

test('assertStreamSecurity dừng track và ném lỗi có code streamSecurity', () => {
  const s = stream('OBS Virtual Camera')
  assert.throws(() => assertStreamSecurity(s, env()), error => error.code === 'streamSecurity' && /camera ảo/.test(error.message))
  assert.equal(s.track.stopped, true)
  assert.equal(checkStreamSecurity(stream('OBS'), { ...env(), enabled: false }).safe, true)
})

test('detectSpoofObject gửi multipart image và đọc kết quả Nhóm 4', async () => {
  const calls = []
  const fetcher = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => ({ success: true, result: { detected: true, label: 'cell phone', score: .7123 } }) } }
  const result = await detectSpoofObject(new Blob(['x'], { type: 'image/jpeg' }), { baseURL: '/liveness-api', fetcher })
  assert.equal(calls[0].url, '/liveness-api/api/v1/ai/detect-spoof-object')
  assert.equal(calls[0].init.body.get('image').name, 'frame.jpg')
  assert.deepEqual({ ...result }, { detected: true, label: 'cell phone', labelVi: 'điện thoại', score: .712 })
  assert.match(spoofObjectMessage(result), /Phát hiện điện thoại trước camera/)
  const bad = async () => ({ ok: true, status: 200, json: async () => ({ success: true, result: {} }) })
  await assert.rejects(detectSpoofObject(new Blob(['x'], { type: 'image/jpeg' }), { fetcher: bad }), /không hợp lệ/)
})

test('ObjectScanner: giãn 500 ms, không gửi chồng, báo phát hiện, server cũ 404 thì dừng quét', async () => {
  const found = []; let pending
  const scanner = new ObjectScanner({ onDetected: result => found.push(result), detect: () => new Promise(resolve => { pending = resolve }) })
  const blob = () => new Blob(['x'], { type: 'image/jpeg' })
  assert.equal(scanner.maybeScan(1000, blob), true)
  assert.equal(scanner.maybeScan(1600, blob), false, 'request trước chưa xong')
  await new Promise(resolve => setTimeout(resolve, 0)); pending({ detected: true, label: 'laptop', labelVi: 'laptop' })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(found.length, 1)
  assert.equal(scanner.maybeScan(1300, blob), false, 'chưa đủ 500 ms')
  const old = new ObjectScanner({ detect: async () => { const error = new Error('Not Found'); error.status = 404; throw error } })
  old.maybeScan(0, blob); await new Promise(resolve => setTimeout(resolve, 0)); await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(old.report().unavailable, true)
  assert.equal(old.maybeScan(5000, blob), false)
  assert.equal(await old.final(blob()), null)
})
