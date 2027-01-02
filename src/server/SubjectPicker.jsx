import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight } from '../ui/icons'
import { listResult, queryString, unwrap } from './client.js'
import { useResource } from './hooks.js'
import { useServer } from './Session.jsx'

const PAGE = 25
const optionLabel = row => `${row.subject_id} · ${row.subject_name || row.subject_id}`

// Một ô vừa tìm vừa chọn môn (UX-001). Server lọc theo mã hoặc tên; cuộn tới cuối danh sách thì tải trang kế.
export function SubjectPicker({ value, onChange, emptyLabel = 'Chọn môn học', label = 'Môn học', required = false }) {
  const { api } = useServer()
  const id = useId(), list = useRef(null), input = useRef(null)
  const [open, setOpen] = useState(false), [text, setText] = useState(null), [active, setActive] = useState(-1)
  const [search, setSearch] = useState(''), [offset, setOffset] = useState(0), [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ items: [], total: 0, loading: false, error: '' }), [picked, setPicked] = useState(null)
  const known = picked?.subject_id === value ? picked : result.items.find(row => row.subject_id === value)
  // Mở từ đường dẫn có sẵn mã môn: đọc tên môn để ô không chỉ hiện mã.
  const linked = useResource(value && !known ? `/subjects/${encodeURIComponent(value)}` : null)
  const current = known || (linked.data ? unwrap(linked.data, 'subject') : null)
  const selected = value ? current ? optionLabel(current) : value : ''
  useEffect(() => {
    // Từ khóa không đổi thì giữ nguyên trang đang tải, kể cả khi vừa mở mà cuộn ngay.
    const next = (text || '').trim()
    if (next === search) return
    const timer = setTimeout(() => { setSearch(next); setOffset(0) }, 250)
    return () => clearTimeout(timer)
  }, [text, search])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setResult(previous => ({ ...(offset ? previous : { items: [], total: 0 }), loading: true, error: '' }))
    api.request('/subjects' + queryString({ q: search, limit: PAGE, offset }), { signal: controller.signal }).then(data => {
      const page = listResult(data)
      if (controller.signal.aborted) return
      setResult(previous => {
        const before = offset ? previous.items : [], seen = new Set(before.map(row => row.subject_id))
        return { items: [...before, ...page.items.filter(row => !seen.has(row.subject_id))], total: page.items.length ? page.total : before.length, loading: false, error: '' }
      })
    }).catch(error => { if (!controller.signal.aborted) setResult(previous => ({ ...previous, loading: false, error: error.message })) })
    return () => controller.abort()
  }, [api, open, search, offset, attempt])
  const options = [...(value && !text ? [{ subject_id: '', clear: true }] : []), ...result.items]
  const pending = (text || '').trim() !== search
  useEffect(() => { setActive(-1) }, [search, open])
  useEffect(() => { list.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' }) }, [active])
  function close() { setOpen(false); setText(null) }
  function choose(row) {
    setPicked(row.clear ? null : row); close()
    if (row.subject_id !== value) onChange(row.subject_id)
  }
  function more() {
    if (!result.loading && !result.error && result.items.length < result.total) setOffset(result.items.length)
  }
  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { setOpen(true); return }
      const next = active + (event.key === 'ArrowDown' ? 1 : -1)
      if (next >= options.length) more()
      setActive(Math.max(0, Math.min(options.length - 1, next)))
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const row = options[active] || (text && !pending && !result.loading && result.items.length === 1 ? result.items[0] : null)
      if (row) choose(row)
    } else if (event.key === 'Escape' && open) {
      // Chỉ đóng gợi ý, không đóng luôn hộp thoại đang chứa ô này.
      event.preventDefault(); event.stopPropagation(); close()
    }
  }
  return <div className="server-subject-picker ui-field">
    <label htmlFor={id}>{label}{required && <span className="ui-required"> *</span>}</label>
    <div className="subject-combobox">
      <input ref={input} id={id} className="ui-input" type="text" role="combobox" autoComplete="off" autoCapitalize="none" spellCheck={false} required={required}
        aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        placeholder={open ? 'Gõ mã hoặc tên môn…' : emptyLabel} value={text ?? selected}
        onFocus={event => event.target.select()} onClick={() => setOpen(true)} onBlur={close}
        onChange={event => { setText(event.target.value); setOpen(true) }} onKeyDown={onKeyDown} />
      <ChevronRight size={18} aria-hidden="true" />
      {/* Giữ focus ở ô nhập khi bấm hoặc cuộn danh sách, để onBlur không đóng danh sách trước khi chọn. */}
      {open && <div className="subject-combobox-panel" onMouseDown={event => event.preventDefault()}>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Kết quả tìm môn" onScroll={event => { const box = event.currentTarget; if (box.scrollHeight - box.scrollTop - box.clientHeight < 60) more() }}>
          {options.map((row, index) => <li key={row.subject_id || 'clear'} id={`${id}-${index}`} role="option" aria-selected={row.subject_id === value} data-active={index === active} onClick={() => choose(row)}>
            {row.clear ? emptyLabel === 'Chọn môn học' ? 'Bỏ chọn môn' : emptyLabel : <><span>{row.subject_name || row.subject_id}</span><small>{row.subject_id}</small></>}
          </li>)}
        </ul>
        {(result.loading || pending) ? <p role="status">Đang tìm môn…</p>
          : result.error ? <p role="alert">{result.error} <button type="button" onClick={() => setAttempt(count => count + 1)}>Thử lại</button></p>
            : !result.items.length ? <p role="status">Không có môn nào khớp</p>
              : result.items.length < result.total && <p>Đã hiện {result.items.length}/{result.total} môn. Cuộn xuống để xem thêm.</p>}
      </div>}
    </div>
  </div>
}
