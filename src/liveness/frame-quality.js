export const FRAME_QUALITY_LIMITS = Object.freeze({
  sampleSize: 32,
  lowLightLuminance: 48,
  lowSharpnessVariance: 6,
})

export function analyzeFramePixels(data, width, height) {
  if (!data || !Number.isInteger(width) || !Number.isInteger(height) || width < 3 || height < 3 || data.length < width * height * 4) {
    throw new Error('Không đọc được mẫu ảnh camera.')
  }
  const gray = new Float32Array(width * height)
  let luminance = 0
  for (let index = 0; index < gray.length; index++) {
    const offset = index * 4
    gray[index] = .299 * data[offset] + .587 * data[offset + 1] + .114 * data[offset + 2]
    luminance += gray[index]
  }
  luminance /= gray.length

  let sum = 0, squared = 0, count = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x
      const laplacian = 4 * gray[index] - gray[index - 1] - gray[index + 1] - gray[index - width] - gray[index + width]
      sum += laplacian
      squared += laplacian * laplacian
      count++
    }
  }
  const mean = sum / count
  return { luminance, sharpness: squared / count - mean * mean }
}

export function sampleFrameQuality(video, faceBox, canvas) {
  const { videoWidth, videoHeight } = video
  if (!(videoWidth > 0) || !(videoHeight > 0)) return null

  const hasFaceBox = faceBox && [faceBox.originX, faceBox.originY, faceBox.width, faceBox.height].every(Number.isFinite)
    && faceBox.width > 0 && faceBox.height > 0
  const insetX = hasFaceBox ? faceBox.width * .15 : videoWidth * .2
  const insetY = hasFaceBox ? faceBox.height * .15 : videoHeight * .15
  const source = hasFaceBox
    ? { x: faceBox.originX + insetX, y: faceBox.originY + insetY, width: faceBox.width - 2 * insetX, height: faceBox.height - 2 * insetY }
    : { x: videoWidth * .2, y: videoHeight * .15, width: videoWidth * .6, height: videoHeight * .7 }
  const x = Math.max(0, source.x), y = Math.max(0, source.y)
  const right = Math.min(videoWidth, source.x + source.width), bottom = Math.min(videoHeight, source.y + source.height)
  if (right <= x || bottom <= y) return null

  const size = FRAME_QUALITY_LIMITS.sampleSize
  if (canvas.width !== size) canvas.width = size
  if (canvas.height !== size) canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(video, x, y, right - x, bottom - y, 0, 0, size, size)
  const pixels = context.getImageData(0, 0, size, size)
  return analyzeFramePixels(pixels.data, size, size)
}
