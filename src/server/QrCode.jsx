import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

const QUIET = 4 // Viền trắng tối thiểu theo chuẩn QR, thiếu viền thì nhiều máy không đọc được.

export function QrCode({ text, label }) {
  const { size, path } = useMemo(() => {
    // Mức sửa lỗi L: ít ô nhất nên ô to nhất, dễ quét từ cuối lớp.
    const code = qrcode(0, 'L')
    code.addData(text); code.make()
    const count = code.getModuleCount()
    let d = ''
    for (let row = 0; row < count; row++) for (let col = 0; col < count; col++) if (code.isDark(row, col)) d += `M${col + QUIET} ${row + QUIET}h1v1h-1z`
    return { size: count + QUIET * 2, path: d }
  }, [text])
  return <svg className="qr-code" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>
}
