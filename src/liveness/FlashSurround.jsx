import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Phủ màu đang nháy ra cả cửa sổ, chừa đúng khung camera. Trên laptop khung camera chỉ rộng
 * khoảng 250-360px nên riêng viền trong khung không đủ sáng để hắt lên mặt.
 * Chỉ tăng ánh sáng phát ra; cách đo và ngưỡng trong flash-challenge.js không đổi.
 */
export default function FlashSurround({ color, viewportRef }) {
  const svg = useRef(null), [box, setBox] = useState(null)
  useLayoutEffect(() => {
    const measure = () => {
      const hole = viewportRef.current?.getBoundingClientRect(), own = svg.current?.getBoundingClientRect()
      if (hole && own) setBox({ x: hole.left - own.left, y: hole.top - own.top, w: hole.width, h: hole.height, width: own.width, height: own.height })
    }
    measure()
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true)
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true) }
  }, [viewportRef])
  return <svg ref={svg} className="liveness-flash-surround" aria-hidden="true">
    {box && <path fill={`rgb(${color.rgb.join(', ')})`} fillRule="evenodd"
      d={`M0 0 H${box.width} V${box.height} H0 Z M${box.x} ${box.y} h${box.w} v${box.h} h${-box.w} Z`} />}
  </svg>
}
