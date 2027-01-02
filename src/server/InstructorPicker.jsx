import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight } from '../ui/icons'
import { useAllPages } from './hooks.js'
import { sortValue } from './contract.js'
import { roleLabel } from './labels.js'

const fold = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim()
const nameOf = row => row.full_name || row.admin_id
// Môn gắn theo admin_id; admin_code là mã giảng viên do trường đặt và có thể khác.
const codesOf = row => [row.admin_id, row.admin_code && row.admin_code !== row.admin_id && `Mã GV ${row.admin_code}`, row.role === 'SUPER_ADMIN' && roleLabel(row.role), row.is_active === false && 'Đã khóa'].filter(Boolean).join(' · ')

// Tải đủ danh sách rồi lọc tại chỗ: server không tìm theo admin_code và phân biệt dấu tiếng Việt.
export function InstructorPicker({ value, onChange, error, clearable = false, label = 'Giảng viên phụ trách' }) {
  const id = useId(), list = useRef(null)
  const [open, setOpen] = useState(false), [text, setText] = useState(null), [active, setActive] = useState(-1)
  const all = useAllPages(`/admins?sort=${sortValue('admin_id')}`, 'admin_id')
  const rows = all.data?.items || [], current = rows.find(row => row.admin_id === value)
  const unknown = !!value && !!all.data && !current
  const selected = current ? `${nameOf(current)} · ${current.admin_id}` : value
  const words = fold(text).split(/\s+/).filter(Boolean)
  const matches = rows
    .filter(row => { const target = fold([row.full_name, row.admin_id, row.admin_code, row.email].join(' ')); return words.every(word => target.includes(word)) })
    .sort((a, b) => (a.role === 'SUPER_ADMIN') - (b.role === 'SUPER_ADMIN') || nameOf(a).localeCompare(nameOf(b), 'vi', { numeric: true }))
  const options = [...(clearable && value && !text ? [{ admin_id: '', clear: true }] : []), ...matches]
  const description = error || (unknown ? 'Mã này không có trong danh sách tài khoản. Hãy chọn lại giảng viên.' : '')
  useEffect(() => { setActive(-1) }, [text, open])
  useEffect(() => { list.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' }) }, [active])
  function close() { setOpen(false); setText(null) }
  function choose(row) { close(); if (row.admin_id !== value) onChange(row.admin_id) }
  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { setOpen(true); return }
      setActive(Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))))
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const row = options[active] || (text && matches.length === 1 ? matches[0] : null)
      if (row) choose(row)
    } else if (event.key === 'Escape' && open) {
      // Chỉ đóng danh sách, không đóng luôn hộp thoại đang chứa ô này.
      event.preventDefault(); event.stopPropagation(); close()
    }
  }
  return <div className="server-subject-picker ui-field">
    <label htmlFor={id}>{label}</label>
    <div className="subject-combobox">
      <input id={id} className="ui-input" type="text" role="combobox" autoComplete="off" autoCapitalize="none" spellCheck={false}
        aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        aria-invalid={error ? true : undefined} aria-describedby={description ? `${id}-description` : undefined}
        placeholder={open ? 'Gõ tên hoặc mã giảng viên…' : 'Chọn giảng viên'} value={text ?? selected}
        onFocus={event => event.target.select()} onClick={() => setOpen(true)} onBlur={close}
        onChange={event => { setText(event.target.value); setOpen(true) }} onKeyDown={onKeyDown} />
      <ChevronRight size={18} aria-hidden="true" />
      {/* Giữ focus ở ô nhập khi bấm hoặc cuộn danh sách, để onBlur không đóng danh sách trước khi chọn. */}
      {open && <div className="subject-combobox-panel" onMouseDown={event => event.preventDefault()}>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Danh sách giảng viên">
          {options.map((row, index) => <li key={row.admin_id || 'clear'} id={`${id}-${index}`} role="option" aria-selected={row.admin_id === value} data-active={index === active} onClick={() => choose(row)}>
            {row.clear ? 'Bỏ chọn giảng viên' : <><span>{nameOf(row)}</span><small>{codesOf(row)}</small></>}
          </li>)}
        </ul>
        {all.loading ? <p role="status">Đang tải danh sách giảng viên…</p>
          : all.error ? <p role="alert">{all.error} <button type="button" onClick={all.reload}>Thử lại</button></p>
            : !matches.length && <p role="status">Không có giảng viên nào khớp</p>}
      </div>}
    </div>
    {description && <p id={`${id}-description`} className="ui-field-error">{description}</p>}
  </div>
}
