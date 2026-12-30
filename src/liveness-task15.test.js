import test from 'node:test'
import assert from 'node:assert/strict'
import { detectDeepfake, flashChallenge } from './liveness/client.js'
import { DeepfakeFrames, deepfakeCrop, deepfakeEnabled } from './liveness/deepfake-frames.js'

// Nhóm 4 task1.5: màu nháy do server chọn và chấm deepfake.
const reply = (json, status = 200) => async (url, options) => { reply.last = { url, options }; return new Response(JSON.stringify(json), { status }) }
const colors = [{ id: 'orange', name: 'Cam', hex: '#FF6A00', rgb: [255, 106, 0] }, { id: 'teal', name: 'Xanh ngọc', hex: '#00C896', rgb: [0, 200, 150] }, { id: 'indigo', name: 'Chàm', hex: '#6A00FF', rgb: [106, 0, 255] }]
const jpeg = () => new Blob(['x'], { type: 'image/jpeg' })
const verdict = extra => ({ success: true, result: { is_fake: false, is_suspicious: false, fake_score: .12, threshold: .6353, num_pairs: 1, pair_scores: [.12], ...extra } })

test('deepfake: mặc định tắt, chỉ bật bằng VITE_DEEPFAKE_CHECK=on; cờ window chỉ có tác dụng ở bản test', () => {
  const win = { __aegisDeepfake: 'on' }
  assert.equal(deepfakeEnabled(win, {}), false)
  assert.equal(deepfakeEnabled({}, { VITE_DEEPFAKE_CHECK: 'off' }), false)
  assert.equal(deepfakeEnabled({}, { VITE_DEEPFAKE_CHECK: 'on' }), true)
  assert.equal(deepfakeEnabled({}, { VITE_STREAM_SECURITY_TEST: '1' }), false)
  assert.equal(deepfakeEnabled(win, { VITE_STREAM_SECURITY_TEST: '1' }), true)
})

test('challenge: giữ đúng thứ tự màu server trả; chuỗi màu hỏng thì không nháy', async () => {
  const result = await flashChallenge({ baseURL: '/liveness-api', fetcher: reply({ success: true, colors }) })
  assert.equal(reply.last.url, '/liveness-api/api/v1/liveness/challenge')
  assert.deepEqual(result.map(color => color.id), ['orange', 'teal', 'indigo'])
  for (const bad of [[], colors.slice(0, 2), [colors[0], colors[0], colors[1]], [...colors.slice(0, 2), { id: 'off', rgb: [1, 2, 3] }], [...colors.slice(0, 2), { id: 'x', rgb: [300, 0, 0] }], [...colors.slice(0, 2), { id: 'white', rgb: [255, 255, 255] }]]) {
    await assert.rejects(flashChallenge({ fetcher: reply({ success: true, colors: bad }) }), /chuỗi màu không hợp lệ/)
  }
})
test('server Nhóm 4 bản cũ không có API mới: báo cần cập nhật, không tự bỏ qua bước', async () => {
  await assert.rejects(flashChallenge({ fetcher: reply({ detail: 'Not Found' }, 404) }), /task1\.5/)
  await assert.rejects(detectDeepfake([jpeg(), jpeg()], { fetcher: reply({ detail: 'Not Found' }, 404) }), /task1\.5/)
})
test('deepfake: gửi đủ ảnh; model chưa chạy (0 cặp) hoặc phản hồi hỏng không được coi là đạt', async () => {
  const real = await detectDeepfake([jpeg(), jpeg()], { baseURL: '/liveness-api', fetcher: reply(verdict()) })
  assert.deepEqual(real, { is_fake: false, is_suspicious: false, fake_score: .12, pairs: 1 })
  assert.equal(reply.last.url, '/liveness-api/api/v1/ai/detect-deepfake')
  assert.equal(reply.last.options.body.getAll('frames').length, 2)
  assert.equal((await detectDeepfake([jpeg(), jpeg()], { fetcher: reply(verdict({ is_fake: true, fake_score: .8 })) })).is_fake, true)
  await assert.rejects(detectDeepfake([jpeg(), jpeg()], { fetcher: reply(verdict({ fake_score: 0, num_pairs: 0 })) }), /chưa bật được kiểm tra deepfake/)
  await assert.rejects(detectDeepfake([jpeg(), jpeg()], { fetcher: reply({ success: true, result: { is_real: true } }) }), /không hợp lệ/)
  await assert.rejects(detectDeepfake([jpeg()], { fetcher: reply(verdict()) }), /Chưa đủ khung hình/)
})
test('khung hình deepfake: cách nhau 150 ms, giữ 12 ảnh gần nhất, cắt mặt nới 25% và dọn sạch khi đổi lượt', () => {
  let created = 0
  const frames = new DeepfakeFrames(() => { created++; return { width: 0, height: 0, getContext: () => ({ drawImage() {} }) } })
  const video = { videoWidth: 720, videoHeight: 1280 }
  assert.equal(frames.capture(video, 0), true); assert.equal(frames.capture(video, 149), false)
  for (let i = 1; i < 20; i++) frames.capture(video, i * 150)
  assert.equal(frames.count, 12); assert.equal(created, 12)
  const crop = frames.crops({ x: .25, y: .25, w: .5, h: .5 })
  assert.equal(crop.length, 12); assert.equal(crop[0].width, 540); assert.equal(crop[0].height, 960)
  frames.clear(); assert.equal(frames.count, 0)
  assert.deepEqual(deepfakeCrop({ x: 0, y: .5, w: .5, h: .5 }, 100, 100), { x: 0, y: 37, width: 62, height: 63 })
})
