import { useCallback, useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { Camera, Info, RefreshCcw } from '../ui/icons'
import { detectionRegion } from '../face-detection.js'
import { getCoverCrop } from '../camera-crop.js'
import { antiSpoof, detectDeepfake, detectSpoofObject, flashChallenge, normalizeBox } from './client.js'
import { DeepfakeFrames, deepfakeEnabled } from './deepfake-frames.js'
import { assertStreamSecurity, checkStreamSecurity, streamSecurityEnabled } from './stream-security.js'
import { ObjectScanner, spoofObjectMessage } from './object-scan.js'
import { LIVENESS_LIMITS, LivenessStateMachine } from './liveness-state-machine.js'
import { FRAME_QUALITY_LIMITS, sampleFrameQuality } from './frame-quality.js'
import { EyeCalibration, LANDMARK_MODEL, readLandmarks } from './landmark-input.js'
import { FLASH_LIMITS, FlashSampler, lockCamera, sampleBackground, sampleFaceCore } from './flash-challenge.js'
import FaceGuide from './FaceGuide.jsx'
import FlashSurround from './FlashSurround.jsx'
import { isFaceInsideGuide } from './face-guide.js'
import logo from '../assets/android/ic_app_logo.png'
import { cameraDiagnosticsEnabled } from '../ui/development.js'
import { cameraMeasurementContext, downloadFlashSupport, rememberFlashCheck } from './support-report.js'
import './full-liveness.css'

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
const blobFromCanvas = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Không tạo được ảnh gửi server.')), 'image/jpeg', .92))

/**
 * Default server step after the in-browser blink/turn/flash checks:
 * group 4 MiniVision anti-spoof on the final unmirrored frame.
 */
export const antiSpoofVerifier = ({ frame, bbox }, { signal }) => antiSpoof(frame, bbox, { signal })

/**
 * verifier(input, { signal }) → { is_real, message, ... }
 * input = { frame, bbox, width, height }: JPEG Blob of the raw (unmirrored)
 * camera frame and the face box as 0..1 fractions of that frame.
 *
 * continuous: điểm danh trực tiếp. Camera mở suốt; mỗi người vẫn qua đủ chớp mắt,
 * quay đầu, flash và MiniVision. Đạt thì tự gọi onCapture(ảnh xem trước, kết quả,
 * { frame, signal }) và chờ xử lý xong. frame là khung hình gốc (không lật gương) của
 * chính lượt đó, dùng để gửi server; signal bị hủy khi tắt camera hoặc đóng màn.
 * Lượt không đạt thì báo lý do. Sau roundDelayMs quay lại bước 1.
 * Lỗi camera/bảo mật luồng vẫn dừng hẳn như chế độ thường.
 *
 * autoCapture: một người, một lượt (đăng nhập). Đạt đủ các bước thì tự gọi onCapture với cùng
 * tham số như continuous, không có nút "Sử dụng ảnh này". onCapture ném lỗi thì hiện lỗi đó
 * và người dùng phải quét lại từ bước 1; ảnh cũ không gửi lại được.
 */
export default function FullLivenessCamera({ embedded = false, onCapture, verifier = antiSpoofVerifier, checkingLabel = 'Đang gửi ảnh cho dịch vụ xác thực', continuous = false, autoCapture = false, roundDelayMs = 2500 }) {
  const diagnostics = cameraDiagnosticsEnabled()
  const videoRef = useRef(null), viewportRef = useRef(null), runtime = useRef({ epoch: 0 })
  const [status, setStatus] = useState({ state: 'idle', message: 'Sẵn sàng xác thực' })
  const [photo, setPhoto] = useState(null), [result, setResult] = useState(null), [error, setError] = useState('')
  const [flashColor, setFlashColor] = useState('off'), [flashColors, setFlashColors] = useState([]), [metrics, setMetrics] = useState(null), [cameraLock, setCameraLock] = useState(null)
  const [showDetails, setShowDetails] = useState(false), [consent, setConsent] = useState(false)
  const [faces, setFaces] = useState([])
  const [insideGuide, setInsideGuide] = useState(false)
  const [flashReport, setFlashReport] = useState(null)
  function downloadMeasurement() {
    if (!flashReport) return
    const report = {
      kind: 'group4-web-flash-measurement-v1',
      userAgent: navigator.userAgent, viewport: { width: window.innerWidth, height: window.innerHeight },
      frameSource: metrics?.frameSource, delegate: metrics?.delegate,
      cameraLock, flash: flashReport,
      note: 'Chỉ số đo RGB trung bình, không có ảnh/video/tài khoản. Không phải bằng chứng server đã xác minh.',
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = 'iriaegis-flash-measurement.json'
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const Container = embedded ? 'div' : 'main'

  const releaseResources = useCallback(() => {
    const rt = runtime.current
    rt.epoch++
    rt.controller?.abort(); rt.controller = null
    rt.scanner?.stop(); rt.scanner = null
    clearInterval(rt.watchdog)
    clearTimeout(rt.frameTimer); clearTimeout(rt.rearmTimer)
    if (rt.videoCallback !== undefined) videoRef.current?.cancelVideoFrameCallback?.(rt.videoCallback)
    cancelAnimationFrame(rt.animationFrame)
    rt.paintFrames?.forEach(cancelAnimationFrame); rt.paintFrames = []
    rt.lock?.release(); rt.lock = null
    rt.stream?.getTracks().forEach(track => track.stop()); rt.stream = null
    rt.model?.close(); rt.model = null
    rt.motion?.release(); rt.motion = null
    rt.logic = null; rt.flash = null; rt.busyFlash = false
    if (videoRef.current) videoRef.current.srcObject = null
    setFlashColor('off'); setFaces([]); setInsideGuide(false)
  }, [])
  const fail = useCallback(message => {
    releaseResources()
    setError(message); setStatus({ state: 'failed', message: 'Chưa hoàn tất xác thực' })
  }, [releaseResources])
  useEffect(() => () => releaseResources(), [releaseResources])
  useEffect(() => {
    const rt = runtime.current, epoch = rt.epoch
    if (!rt.flash || flashColor === 'baseline') return
    const first = requestAnimationFrame(() => {
      const second = requestAnimationFrame(() => {
        if (epoch === rt.epoch) {
          const overlay = videoRef.current?.parentElement?.querySelector('[data-flash-phase]')
          const bounds = overlay?.getBoundingClientRect()
          const surface = overlay?.querySelector('[data-flash-surface]')
          const display = bounds ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height, color: surface ? getComputedStyle(surface).fill : '', shape: 'face-contour-perimeter' } : undefined
          rt.flash?.present(flashColor, performance.now(), videoRef.current?.currentTime ?? 0, display)
        }
      })
      rt.paintFrames?.push(second)
    })
    rt.paintFrames = [first]
    return () => { rt.paintFrames?.forEach(cancelAnimationFrame); rt.paintFrames = [] }
  }, [flashColor])
  useEffect(() => {
    const interrupt = () => {
      if (runtime.current.stream || runtime.current.controller) fail('Phiên xác thực bị gián đoạn. Hãy bắt đầu lại.')
    }
    const visibility = () => { if (document.hidden) interrupt() }
    const escape = event => { if (event.key === 'Escape') interrupt() }
    const video = videoRef.current
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', interrupt)
    window.addEventListener('keydown', escape)
    video?.addEventListener('pause', interrupt)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', interrupt)
      window.removeEventListener('keydown', escape)
      video?.removeEventListener('pause', interrupt)
    }
  }, [fail])

  async function finish(video, sample, epoch) {
    const rt = runtime.current
    if (epoch !== rt.epoch || rt.finishing) return
    rt.finishing = true
    let requestEpoch = epoch, controller
    try {
      // Nhóm 4 task 1.3: kiểm tra lại camera ngay trước khi lấy ảnh gửi xác thực.
      const security = checkStreamSecurity(rt.stream)
      if (!security.safe) { fail(security.reason); return }
      const scan = rt.scanner ? { unavailable: rt.scanner.unavailable, report: rt.scanner.report() } : null
      // Same frame provides the displayed (mirrored) photo and the raw frame sent to group 4.
      const region = getCoverCrop(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight)
      const preview = document.createElement('canvas'); preview.width = region.width; preview.height = region.height
      const ctx = preview.getContext('2d'); ctx.translate(preview.width, 0); ctx.scale(-1, 1)
      ctx.drawImage(video, region.x, region.y, region.width, region.height, 0, 0, preview.width, preview.height)
      const upload = document.createElement('canvas'); upload.width = video.videoWidth; upload.height = video.videoHeight
      upload.getContext('2d').drawImage(video, 0, 0)
      const bbox = normalizeBox(sample.faces[0].boundingBox, video.videoWidth, video.videoHeight)
      const evidence = { source: 'group4-android-web-port', active: true, flash: rt.flashReport,
        cameraLock: { exposure: !!rt.lockReport?.exposure, whiteBalance: !!rt.lockReport?.whiteBalance }, serverBound: false,
        streamSecurity: security.skipped ? 'off' : 'passed', objectScan: scan?.report ?? null }
      const image = preview.toDataURL('image/jpeg', .92)
      const [frame, ...motionFrames] = await Promise.all([upload, ...rt.motion.crops(bbox)].map(blobFromCanvas))
      if (epoch !== rt.epoch) return
      // Điểm danh trực tiếp giữ camera cho người tiếp theo; chế độ thường tắt hẳn.
      if (continuous) { rt.lock?.release(); rt.lock = null } else releaseResources()
      requestEpoch = rt.epoch
      controller = new AbortController(); rt.controller = controller
      setPhoto(image); setStatus({ state: 'checking', message: checkingLabel })
      if (scan && !scan.unavailable) {
        // Chốt cuối: quét vật thể trên đúng ảnh sắp gửi (server Nhóm 4 cũng tự chặn trong verify-liveness).
        const found = await detectSpoofObject(frame, { signal: controller.signal }).catch(failure => {
          if (controller.signal.aborted) throw failure
          return null
        })
        if (requestEpoch !== rt.epoch || controller.signal.aborted) return
        if (found?.detected) {
          rt.controller = null
          if (continuous) { rt.retryRound(spoofObjectMessage(found)); return }
          setResult({ kind: 'spoof-object', result: 'FAKE', is_real: false, spoof_object: found, message: spoofObjectMessage(found), web_liveness: evidence })
          setStatus({ state: 'fake', message: 'Phát hiện thiết bị hoặc ảnh trước camera' })
          return
        }
      }
      const [passive, deepfake] = await Promise.all([
        verifier({ frame, bbox, width: video.videoWidth, height: video.videoHeight }, { signal: controller.signal }),
        rt.checkDeepfake ? detectDeepfake(motionFrames, { signal: controller.signal }) : { skipped: true },
      ])
      if (requestEpoch !== rt.epoch || controller.signal.aborted) return
      evidence.deepfake = deepfake
      const verdict = passive.is_real && deepfake.is_fake
        ? { ...passive, result: 'FAKE', is_real: false, message: 'Phát hiện dấu hiệu deepfake trong video. Tắt phần mềm đổi mặt, bộ lọc hoặc làm đẹp rồi thử lại.' }
        : passive
      rt.controller = null
      if (continuous) {
        if (!verdict.is_real) { rt.retryRound(verdict.message || 'Ảnh chưa đạt kiểm tra người thật. Hãy dùng khuôn mặt trực tiếp và thử lại.'); return }
        // Gửi đúng ảnh của lượt vừa qua 3 bước; chờ màn nghiệp vụ xử lý xong mới sang người tiếp theo.
        // Giữ controller trong lúc chờ để releaseResources() hủy được request nhận diện.
        rt.controller = controller
        const next = await Promise.resolve(onCapture?.(image, { ...verdict, web_liveness: evidence }, { frame, signal: controller.signal })).catch(() => null)
        if (requestEpoch !== rt.epoch) return
        rt.controller = null
        // Màn nghiệp vụ quyết định: dừng hẳn (quét lại cũng không được) hoặc giữ camera chờ bấm "Quét tiếp".
        if (next?.stop) { releaseResources(); setPhoto(null); setError(''); setStatus({ state: 'failed', message: 'Đã dừng quét', byServer: true }); return }
        if (next?.hold) { setPhoto(null); setStatus({ state: 'paused', message: 'Chưa ghi nhận. Bấm Quét tiếp để thử lại' }); return }
        setStatus({ state: 'next', message: 'Mời người tiếp theo' })
        rt.rearmTimer = setTimeout(() => rt.rearm(), roundDelayMs)
        return
      }
      if (autoCapture && verdict.is_real) {
        // Giữ controller để hủy xác thực hoặc đóng màn thì hủy luôn request so khuôn mặt.
        rt.controller = controller
        await onCapture?.(image, { ...verdict, web_liveness: evidence }, { frame, signal: controller.signal })
        if (requestEpoch !== rt.epoch) return
        rt.controller = null
      }
      setResult({ ...verdict, web_liveness: evidence })
      setStatus({ state: verdict.is_real ? 'real' : 'fake', message: verdict.is_real ? 'Đã hoàn thành kiểm tra liveness' : 'Dịch vụ xác thực không chấp nhận ảnh này' })
    } catch (failure) {
      if (requestEpoch !== runtime.current.epoch || controller?.signal.aborted) return
      if (continuous) { rt.retryRound(failure.message); return }
      if (autoCapture) setPhoto(null)
      fail(failure.message)
    }
  }

  async function start() {
    if (!consent) return
    releaseResources()
    const rt = runtime.current, epoch = rt.epoch
    rt.finishing = false; rt.lastMediaTime = -1; rt.lastInference = -Infinity; rt.lastUI = -Infinity
    rt.frameSource = videoRef.current?.requestVideoFrameCallback ? 'video-callback' : 'timer'
    rt.challengeId = 0; rt.processingMs = 0; rt.lastObservedTime = -1
    rt.recoveryReadyAt = Infinity; rt.lastQualityAt = -Infinity; rt.lowLightSamples = 0
    rt.lowLight = false; rt.qualityCanvas = document.createElement('canvas')
    setPhoto(null); setResult(null); setError(''); setMetrics(null); setCameraLock(null); setFlashReport(null)
    setStatus({ state: 'opening', message: 'Đang mở camera và tải mô hình liveness…' })
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera cần HTTPS hoặc localhost và trình duyệt hỗ trợ camera.')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } })
      if (epoch !== rt.epoch) { stream.getTracks().forEach(track => track.stop()); return }
      assertStreamSecurity(stream)
      rt.stream = stream
      rt.lastSecurity = performance.now()
      const makeScanner = () => streamSecurityEnabled() ? new ObjectScanner({
        onDetected: found => { if (epoch === rt.epoch && !rt.finishing) failRound(spoofObjectMessage(found)) },
      }) : null
      rt.scanner = makeScanner()
      const track = stream.getVideoTracks()[0]
      const interruption = () => { if (epoch === rt.epoch) fail('Camera bị dừng hoặc tạm ngắt. Hãy bắt đầu lại.') }
      track.addEventListener('ended', interruption, { once: true }); track.addEventListener('mute', interruption, { once: true })
      const video = videoRef.current
      video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '')
      video.muted = true; video.srcObject = stream
      await video.play()
      if (epoch !== rt.epoch) return
      const vision = await FilesetResolver.forVisionTasks(WASM)
      if (epoch !== rt.epoch) return
      const options = { runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }
      const initialRegion = detectionRegion(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight)
      const initialCanvas = document.createElement('canvas')
      initialCanvas.width = initialRegion.inputWidth; initialCanvas.height = initialRegion.inputHeight
      const prepare = async delegate => {
        const candidate = await FaceLandmarker.createFromOptions(vision, { ...options, baseOptions: { modelAssetPath: LANDMARK_MODEL, delegate } })
        if (epoch !== rt.epoch) { candidate.close(); return null }
        try {
          initialCanvas.getContext('2d').drawImage(video, initialRegion.x, initialRegion.y, initialRegion.width, initialRegion.height, 0, 0, initialCanvas.width, initialCanvas.height)
          // Cold shader compilation can exceed the no-frame watchdog. Warm up
          // before starting the challenge clock; this frame earns no progress.
          candidate.detectForVideo(initialCanvas, performance.now())
          return candidate
        } catch (failure) { candidate.close(); throw failure }
      }
      let model
      try {
        model = await prepare('GPU')
        rt.delegate = 'GPU'
      } catch {
        if (epoch !== rt.epoch) return
        model = await prepare('CPU')
        rt.delegate = 'CPU'
      }
      if (epoch !== rt.epoch) { model?.close(); return }
      rt.model = model; rt.logic = new LivenessStateMachine(performance.now()); rt.eyes = new EyeCalibration()
      rt.lastAcceptedAt = performance.now()
      rt.canvas = initialCanvas; rt.fullCanvas = document.createElement('canvas'); rt.backgroundCanvas = document.createElement('canvas')
      rt.motion = new DeepfakeFrames(); rt.checkDeepfake = deepfakeEnabled()
      setStatus(rt.logic.snapshot())
      const schedule = () => {
        if (epoch !== rt.epoch || rt.finishing) return
        if (rt.frameSource === 'video-callback') rt.videoCallback = video.requestVideoFrameCallback((time, metadata) => {
          if (rt.frameSource === 'video-callback') processFrame(time, metadata)
        })
        else rt.frameTimer = setTimeout(() => processFrame(performance.now()), 50)
      }
      // Điểm danh trực tiếp: lượt mới từ bước 1, giữ nguyên camera và mô hình.
      const rearm = () => {
        if (epoch !== rt.epoch) return
        clearTimeout(rt.rearmTimer)
        rt.controller?.abort(); rt.controller = null
        rt.challengeId++; rt.flash = null; rt.busyFlash = false; rt.flashReport = null; rt.color = 'off'
        rt.lock?.release(); rt.lock = null; rt.recoveryReadyAt = Infinity
        rt.scanner?.stop(); rt.scanner = makeScanner(); rt.motion.clear()
        const now = performance.now()
        rt.logic = new LivenessStateMachine(now); rt.eyes.reset(); rt.lastSample = null
        rt.lastMediaTime = -1; rt.lastInference = -Infinity; rt.lastAcceptedAt = now
        rt.finishing = false
        setPhoto(null); setResult(null); setError(''); setFlashColor('off'); setFlashReport(null)
        setStatus(rt.logic.snapshot())
        schedule()
      }
      // Lượt này không đạt: báo lý do, camera vẫn mở, tự cho thử lại.
      const retryRound = (reason, { silent = false } = {}) => {
        if (epoch !== rt.epoch) return
        rt.finishing = true; clearTimeout(rt.rearmTimer)
        rt.challengeId++; rt.flash = null; rt.busyFlash = false
        rt.lock?.release(); rt.lock = null; rt.color = 'off'; setFlashColor('off')
        if (silent) { rearm(); return }
        setPhoto(null); setError(reason)
        setStatus({ state: 'retry', message: 'Chưa đạt, chuẩn bị thử lại…' })
        rt.rearmTimer = setTimeout(rearm, roundDelayMs)
      }
      rt.rearm = rearm; rt.retryRound = retryRound
      function failRound(reason) { if (continuous) retryRound(reason); else fail(reason) }
      const scanFrame = source => {
        // Ảnh nhỏ (cạnh dài 640 px) đủ cho EfficientDet 320×320, giảm dữ liệu gửi qua mạng.
        const scale = Math.min(1, 640 / Math.max(source.videoWidth, source.videoHeight))
        const scanCanvas = rt.scanCanvas ??= document.createElement('canvas')
        scanCanvas.width = Math.round(source.videoWidth * scale); scanCanvas.height = Math.round(source.videoHeight * scale)
        scanCanvas.getContext('2d').drawImage(source, 0, 0, scanCanvas.width, scanCanvas.height)
        return new Promise((resolve, reject) => scanCanvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Không tạo được khung hình quét.')), 'image/jpeg', .8))
      }
      const beginFlash = async () => {
        const challengeId = rt.challengeId
        rt.busyFlash = true
        // Xin màu ngay trước khi nháy: không ai biết trước thứ tự màu của lượt này.
        const controller = new AbortController(); rt.controller = controller
        const colors = await flashChallenge({ signal: controller.signal })
        if (epoch !== rt.epoch || challengeId !== rt.challengeId) return
        rt.controller = null
        const lock = await lockCamera(track)
        if (epoch !== rt.epoch || challengeId !== rt.challengeId) { lock.release(); return }
        rt.lock = lock; rt.lockReport = { exposure: lock.exposure, whiteBalance: lock.whiteBalance }
        rt.cameraInfo = cameraMeasurementContext(track)
        setCameraLock(rt.lockReport)
        setFlashColors(colors)
        rt.flash = new FlashSampler(performance.now(), colors); rt.color = 'off'
      }
      const processFrame = (_callbackTime, metadata) => {
        if (epoch !== rt.epoch || rt.finishing) return
        try {
          const now = performance.now()
          if (now - rt.lastSecurity >= 500) {
            // Chặn cả trường hợp mở F12 ghi đè camera sau khi đã bắt đầu (Nhóm 4: kiểm tra mỗi 0,5 giây).
            rt.lastSecurity = now
            const security = checkStreamSecurity(rt.stream)
            if (!security.safe) { fail(security.reason); return }
          }
          const mediaTime = Number.isFinite(metadata?.mediaTime) ? metadata.mediaTime : video.currentTime
          if (video.readyState < 2 || video.paused || document.hidden) { schedule(); return }
          // Cap at 30 processed frames/sec: Android counters assume approximately 30 fps.
          if (mediaTime === rt.lastMediaTime || now - rt.lastInference < 30) { schedule(); return }
          rt.lastMediaTime = mediaTime; rt.lastInference = now
          const region = detectionRegion(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight)
          const canvas = rt.canvas
          if (canvas.width !== region.inputWidth) canvas.width = region.inputWidth
          if (canvas.height !== region.inputHeight) canvas.height = region.inputHeight
          canvas.getContext('2d').drawImage(video, region.x, region.y, region.width, region.height, 0, 0, canvas.width, canvas.height)
          let sample
          if (rt.flash && (!rt.flash.phase(now).done || now < rt.recoveryReadyAt)) {
            // Android pauses ML Kit while sampling flash; keep the last centered ROI.
            // Re-detect after recovery before capturing, never treat colored frames as new pose evidence.
            sample = { ...rt.lastSample, timestamp: mediaTime, retainedPose: true }
          } else {
            const landmarks = rt.model.detectForVideo(canvas, performance.now())
            sample = { ...readLandmarks(landmarks, video, canvas), timestamp: mediaTime }
            sample.inGuide = sample.count === 1 && isFaceInsideGuide(sample.faces[0]?.boundingBox, video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight, rt.logic.state !== 'waiting')
            if (!rt.flash && now - rt.lastQualityAt >= 300) {
              const quality = sampleFrameQuality(video, sample.count === 1 ? sample.faces[0]?.boundingBox : null, rt.qualityCanvas)
              const lowLight = quality && quality.luminance < FRAME_QUALITY_LIMITS.lowLightLuminance
              rt.lowLightSamples = lowLight ? rt.lowLightSamples + 1 : 0
              rt.lowLight = rt.lowLightSamples >= 2
              rt.lastQualityAt = now
            }
            sample.faceIssue = sample.count > 1 ? 'multiple'
              : sample.count === 0 ? rt.lowLight ? 'lowLight' : 'noFace'
                : !sample.inGuide ? 'position'
                  : rt.lowLight ? 'lowLight' : null
            sample.inFrame = sample.inFrame && sample.inGuide
            if (sample.faceIssue) sample.inFrame = false
            if (sample.count === 1 && sample.inFrame) sample = { ...sample, ...rt.eyes.measure(sample, now) }
            rt.lastSample = sample
            if (rt.scanner && ['waiting', 'blink', 'turn'].includes(rt.logic.state)) rt.scanner.maybeScan(now, () => scanFrame(video))
          }
          const analyzedAt = performance.now()
          rt.processingMs = analyzedAt - now; rt.lastAcceptedAt = analyzedAt
          // Điểm danh trực tiếp: chưa có ai trước camera thì chưa tính giờ cho lượt.
          if (continuous && rt.logic.state === 'waiting' && sample.count === 0) rt.logic.started = analyzedAt
          const snapshot = rt.logic.process(sample, analyzedAt)
          if (snapshot.recalibrate) rt.eyes.reset()
          // Mất dấu hoặc đổi người thì bỏ khung hình cũ, không trộn hai người vào một lượt chấm deepfake.
          if (snapshot.state === 'waiting') rt.motion.clear()
          else if (rt.checkDeepfake && ['blink', 'turn'].includes(snapshot.state) && sample.count === 1) rt.motion.capture(video, now)
          const diagnostic = { ...sample, motion: snapshot.motion, restartReason: snapshot.restartReason, delegate: rt.delegate,
            frameSource: rt.frameSource, processingMs: rt.processingMs }
          if (snapshot.state === 'failed') { setMetrics(diagnostic); failRound(snapshot.message); return }
          setStatus(snapshot)
          if (now - rt.lastUI >= 200) { setMetrics(diagnostic); setFaces(sample.faces || []); setInsideGuide(!!sample.inGuide); rt.lastUI = now }
          if (snapshot.state === 'flash' && !rt.busyFlash) {
            const challengeId = rt.challengeId
            beginFlash().catch(failure => { if (epoch === rt.epoch && challengeId === rt.challengeId) failRound(failure.message) })
          }
          if (rt.flash) {
            const phase = rt.flash.phase(now)
            // Never classify or capture before all color phases have real frame samples.
            if (phase.color !== rt.color) {
              rt.color = phase.color; setFlashColor(phase.color)
              if (phase.color === 'off') {
                const lock = rt.lock; rt.lock = null
                Promise.resolve(lock?.release()).then(() => { if (epoch === rt.epoch) rt.recoveryReadyAt = performance.now() + 220 })
              }
            }
            if (phase.sample && sample.count === 1 && sample.inFrame) {
              const full = rt.fullCanvas
              if (full.width !== video.videoWidth) full.width = video.videoWidth
              if (full.height !== video.videoHeight) full.height = video.videoHeight
              full.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0)
              const box = sample.faces[0]?.boundingBox, face = sampleFaceCore(full, box)
              rt.flash.add(face && { ...face, background: sampleBackground(full, box, rt.backgroundCanvas) }, now, sample.timestamp, metadata)
            }
            if (phase.done && now >= rt.recoveryReadyAt) {
              rt.flashReport = rt.flash.result()
              rememberFlashCheck({ flash: rt.flashReport, camera: rt.cameraInfo, cameraLock: rt.lockReport, frameSource: rt.frameSource, delegate: rt.delegate })
              setFlashReport(rt.flashReport)
              const active = rt.logic.flashResult(rt.flashReport)
              if (active.state !== 'active_passed') { setShowDetails(true); failRound(active.message); return }
              if (sample.count !== 1 || !sample.inFrame || Math.abs(sample.yaw) > 10 || Math.abs(sample.pitch) > 15) { failRound('Mặt không còn chính diện sau flash. Hãy thử lại.'); return }
              setFlashColor('off')
              rt.lock?.release(); rt.lock = null
              finish(video, sample, epoch)
              return
            }
          }
          schedule()
        } catch (failure) { if (epoch === rt.epoch) fail('Lỗi phân tích camera: ' + failure.message) }
      }
      rt.watchdog = setInterval(() => {
        if (epoch !== rt.epoch || rt.finishing) return
        const now = performance.now(), currentTime = video.currentTime
        const advancing = Number.isFinite(currentTime) && currentTime > rt.lastObservedTime
        rt.lastObservedTime = currentTime
        if (rt.frameSource === 'video-callback' && now - rt.lastAcceptedAt >= 600 && advancing && video.readyState >= 2 && !video.paused && !document.hidden) {
          // Some video compositors advertise rVFC but stop delivering callbacks.
          // Switch once to polling a progressing video clock, without reopening
          // the camera. Discard challenge/flash progress when changing clocks.
          rt.frameSource = 'timer'; video.cancelVideoFrameCallback?.(rt.videoCallback)
          rt.challengeId++; rt.flash = null; rt.busyFlash = false
          rt.lock?.release(); rt.lock = null; rt.color = 'off'; setFlashColor('off')
          rt.paintFrames?.forEach(cancelAnimationFrame); rt.paintFrames = []
          rt.lastMediaTime = -1; rt.lastInference = -Infinity; rt.lastAcceptedAt = now
          rt.eyes.reset(); rt.recoveryReadyAt = Infinity
          setStatus(rt.logic.reacquire(now, 'Callback video không cấp frame; chuyển sang đọc video đang tiến.'))
          schedule()
        }
        const before = rt.logic.state, state = rt.logic.tick(now)
        if (state.state === 'failed' && continuous && !/Video bị gián đoạn/.test(state.message)) {
          // Hết giờ khi chưa ai bắt đầu bước 1 thì lặng lẽ bắt đầu lượt mới.
          retryRound(state.message, { silent: before === 'waiting' && now - rt.logic.started >= LIVENESS_LIMITS.timeout })
        } else if (state.state === 'failed') {
          const cameraState = `readyState=${video.readyState}; paused=${video.paused}; track=${track.readyState}; muted=${track.muted}; videoTime=${currentTime.toFixed(3)}; lastFrame=${rt.lastMediaTime.toFixed(3)}; age=${Math.round(now - rt.lastAcceptedAt)} ms`
          setMetrics(previous => ({ ...previous, delegate: rt.delegate, frameSource: rt.frameSource, processingMs: rt.processingMs,
            cameraState }))
          setShowDetails(true); fail(state.message)
        }
      }, 200)
      schedule()
    } catch (failure) {
      if (epoch !== runtime.current.epoch) return
      fail(failure.name === 'NotAllowedError' ? 'Quyền camera đã bị từ chối. Hãy cấp lại quyền và thử lại.' : failure.message)
    }
  }

  const activeColor = flashColors.find(color => color.id === flashColor) || null
  const running = !['idle', 'failed', 'real', 'fake'].includes(status.state)
  const hasCamera = ['opening', 'waiting', 'blink', 'turn', 'flash', 'retry', 'next', 'paused'].includes(status.state)
  const message = { opening: 'Đang mở camera…', checking: 'Đang kiểm tra ảnh…', real: 'Đã hoàn tất kiểm tra', fake: 'Chưa xác thực được ảnh' }[status.state]
    || (status.message === 'Sẵn sàng xác thực' ? 'Đặt khuôn mặt vào giữa khung' : status.message)
  const errorMessage = diagnostics ? error
    : /Phản xạ ánh sáng|kiểm tra phản xạ/.test(error) ? 'Chưa đo được phản xạ ánh sáng. Đưa mặt gần màn hình, tránh ngược sáng và thử lại.'
    : /Chuyển động nhảy khung/.test(error) ? 'Hình ảnh chưa ổn định. Giữ máy cố định và thử lại.'
    : /Lỗi phân tích camera/.test(error) ? 'Không đọc được hình ảnh. Hãy mở lại camera và thử lại.'
    : /liveness|MiniVision|API|proxy|cổng 8000/i.test(error) ? 'Chưa thể hoàn tất kiểm tra ảnh. Kiểm tra kết nối mạng và thử lại.'
    : error
  return <div className={'app-shell full-liveness' + (embedded ? ' embedded-camera' : '')}>
    {!embedded && <header className="topbar"><div className="brand"><span className="brand-icon"><img src={logo} alt="" /></span><span>IriAegis</span></div><a href="#/app">Mở quản lý</a></header>}
    <Container className="main">{!embedded && <div className="heading"><h1>Xác thực khuôn mặt</h1></div>}
      <section className="camera-card" aria-label="Kiểm tra liveness">
        <div ref={viewportRef} className={'viewport' + (photo ? ' has-photo' : '')}>
          <video ref={videoRef} autoPlay muted playsInline disablePictureInPicture className={hasCamera ? 'visible' : ''} />
          {photo && <img src={photo} alt="Ảnh sau kiểm tra liveness" />}
          {!hasCamera && !photo && <div className="camera-placeholder"><Camera size={32} aria-hidden="true" /></div>}
          {!photo && <FaceGuide color={activeColor} valid={insideGuide} failed={status.state === 'failed'} />}
          {diagnostics && showDetails && hasCamera && <div className="face-detection-overlay" aria-hidden="true">{faces.map((face, index) => <div className="face-detection-box" key={index} style={{ left: `${face.preview.left}%`, top: `${face.preview.top}%`, width: `${face.preview.width}%`, height: `${face.preview.height}%` }}><span>{index + 1}</span></div>)}</div>}
        </div>
        <div className="card-bottom"><div className="detect-status" role="status" aria-live="polite"><Info size={18} aria-hidden="true" /><strong>{message}</strong></div>
          {error && <p className="error" role="alert">{errorMessage}</p>}
          {!running && !photo && !status.byServer && <>{status.state === 'idle' && <p className="liveness-brightness-hint">Đảm bảo khuôn mặt đủ sáng. Tăng độ sáng màn hình, đưa mặt gần và giữ yên khi màn hình nháy màu.</p>}<label className="full-liveness-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />Tôi đồng ý dùng ánh sáng nhiều màu và gửi ảnh để xác thực.</label></>}
          <div className="actions">{status.state === 'paused' && <button type="button" className="btn primary" onClick={() => runtime.current.rearm?.()}><RefreshCcw size={18}/> Quét tiếp</button>}{running ? <button type="button" className="btn secondary" onClick={() => { releaseResources(); setStatus({ state: 'idle', message: continuous ? 'Đã tắt camera' : 'Đã hủy xác thực' }); setPhoto(null); setResult(null); setError('') }}>{continuous ? 'Tắt camera' : 'Hủy xác thực'}</button> : !status.byServer && <button type="button" className={'btn ' + (status.state === 'real' && onCapture ? 'secondary' : 'primary')} disabled={!consent} onClick={start}>{status.state === 'idle' ? <Camera size={18}/> : <RefreshCcw size={18}/>} {continuous ? (status.state === 'idle' ? 'Bắt đầu điểm danh' : 'Mở lại camera') : status.state === 'idle' ? 'Bắt đầu xác thực' : 'Xác thực lại'}</button>}</div>
        </div>
        {/* Số đo ánh sáng chỉ có ích khi lỗi ở camera/flash; dừng do server thì ẩn. */}
        {status.state === 'failed' && !status.byServer && flashReport && <button type="button" className="camera-support-link" onClick={downloadFlashSupport}>Lưu thông tin lỗi</button>}
        {status.state === 'fake' && <p className="error" role="alert">{result?.message || 'Ảnh chưa đạt kiểm tra người thật. Hãy dùng khuôn mặt trực tiếp và thử lại.'}</p>}
        {photo && onCapture && !continuous && !autoCapture && <button type="button" className="btn primary" disabled={status.state !== 'real'} onClick={() => { if (status.state === 'real' && result?.is_real) onCapture(photo, result) }}>Sử dụng ảnh này</button>}
        {diagnostics && <details className="liveness-details" open={showDetails} onToggle={event => setShowDetails(event.currentTarget.open)}><summary>Thông tin kiểm tra</summary>
          <p>Luồng liveness trên Web; chưa đối sánh danh tính hoặc ràng buộc xác thực vào API điểm danh.</p>
          {cameraLock && (!cameraLock.exposure || !cameraLock.whiteBalance) && <p>Camera không xác nhận khóa đủ phơi sáng/cân bằng trắng. Vẫn đo phản xạ; chưa xác nhận tương đương phần cứng Android.</p>}
          {metrics && <><p>EyeBlink: {metrics.blinkLeft?.toFixed(2) ?? '—'} / {metrics.blinkRight?.toFixed(2) ?? '—'} · Mắt mở: {metrics.calibrating ? 'đang hiệu chuẩn' : `${metrics.eyeLeft?.toFixed(2) ?? '—'} / ${metrics.eyeRight?.toFixed(2) ?? '—'}`} · {metrics.count} mặt</p><p>Góc quay/ngẩng/nghiêng: {metrics.yaw?.toFixed(1) ?? '—'}° / {metrics.pitch?.toFixed(1) ?? '—'}° / {metrics.roll?.toFixed(1) ?? '—'}°</p>{metrics.motion && <p>Chênh lệch frame: {metrics.motion.yaw.toFixed(1)}° / {metrics.motion.pitch.toFixed(1)}° / {metrics.motion.roll.toFixed(1)}° · {Math.round(metrics.motion.intervalMs)} ms</p>}</>}
          {metrics && <p>Xử lý: {metrics.delegate}{metrics.restartReason ? ` · Bắt đầu lại: ${metrics.restartReason}` : ''}</p>}
          {metrics?.frameSource && <p>Nguồn frame: {metrics.frameSource} · Suy luận: {Math.round(metrics.processingMs)} ms</p>}
          {metrics?.cameraState && <p>Camera: {metrics.cameraState}</p>}
          {flashReport && <p>Flash: shift {flashReport.shift?.toFixed(2) ?? '—'} / {FLASH_LIMITS.averageShift.toFixed(2)} · Đạt {flashReport.aligned ?? '—'}/{flashReport.colors.length} màu · Mẫu: {Object.entries(flashReport.counts).map(([key, count]) => `${key} ${count}`).join(', ')}</p>}
          {flashReport && <button type="button" className="btn secondary" onClick={downloadMeasurement}>Tải số đo ánh sáng (.json)</button>}
          {result && <p>Dịch vụ: {result.kind || '—'} · REAL {result.real_score ?? '—'}{result.match_similarity != null ? ` · Giống ${result.match_similarity}` : ''} · Flash shift {result.web_liveness?.flash?.shift?.toFixed(2) ?? '—'} · Deepfake {result.web_liveness?.deepfake?.skipped ? 'đang tắt' : result.web_liveness?.deepfake?.fake_score ?? '—'}</p>}
        </details>}
        {diagnostics && !embedded && <a className="passive-test-link" href="#/camera/passive">Thử riêng API phân loại ảnh</a>}
      </section>
    </Container>
    {activeColor && <FlashSurround color={activeColor} viewportRef={viewportRef} />}
    {activeColor && <button type="button" className="liveness-flash-stop" onClick={() => fail('Đã dừng kiểm tra ánh sáng. Bạn có thể thử lại.')}>Dừng kiểm tra ánh sáng</button>}
  </div>
}
