import { useState } from 'react'
import { Button, DataTable, Dialog, Field, Notice } from '../ui'
import { RequestError } from './common.jsx'
import { MAX_ENROLL, parseStudentIds } from './enrollment.js'
import { readAllPages } from './pagination.js'
import { useServer } from './Session.jsx'
import { useTask } from './use-task.js'

const LABELS = { ready: 'Hợp lệ', unchecked: 'Chưa kiểm tra được', enrolled: 'Đã ghi danh từ trước', missing: 'Không tìm thấy', done: 'Đã ghi danh', failed: 'Chưa ghi danh được' }
const CAN_SEND = ['ready', 'unchecked', 'failed']

// Một mã thì ghi danh ngay. Nhiều mã thì kiểm tra trước, sau đó API nhận từng mã nên gửi lần lượt và giữ các mã đã lưu.
export default function EnrollDialog({ id, path, onChanged, onClose }) {
  const { api } = useServer(), task = useTask()
  const [text, setText] = useState(''), [status, setStatus] = useState('Enrolled'), [rows, setRows] = useState(null)
  const { ids, total, duplicates, repeated } = parseStudentIds(text)
  const tooMany = total > MAX_ENROLL ? `Đang có ${total} mã, tính cả mã trùng. Tối đa ${MAX_ENROLL} mã mỗi lần.` : ''
  const count = value => (rows || []).filter(row => row.state === value).length
  const pending = (rows || []).filter(row => CAN_SEND.includes(row.state)), started = rows?.some(row => ['done', 'failed'].includes(row.state))
  const enroll = (studentId, signal) => api.request(path, { method: 'POST', body: { student_id: studentId, enrollment_status: status || null }, signal })
  function check(event) {
    event.preventDefault()
    task.run(async signal => {
      if (!ids.length) throw new Error('Nhập ít nhất một mã sinh viên.')
      if (tooMany) throw new Error(tooMany)
      if (total === 1) { await enroll(ids[0], signal); onChanged(); onClose(); return }
      const roster = await readAllPages(api, path, { signal, rowKey: 'student_id' })
      const names = new Map(roster.items.map(row => [row.student_id, row.full_name])), checked = [], queue = ids.map((studentId, index) => ({ studentId, index }))
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const { studentId, index } = next
          if (names.has(studentId)) { checked[index] = { student_id: studentId, full_name: names.get(studentId), state: 'enrolled' }; continue }
          try {
            const data = await api.request(`/students/${encodeURIComponent(studentId)}`, { signal }), student = data.student || data
            checked[index] = { student_id: studentId, full_name: student.full_name, state: 'ready' }
          } catch (error) {
            // Mất mạng hoặc server lỗi thì dừng. 403 (giảng viên không xem được hồ sơ ngoài lớp) để server quyết định lúc ghi danh.
            if (signal.aborted || !error.status || error.status >= 500 || error.status === 401) throw error
            checked[index] = { student_id: studentId, state: error.status === 404 ? 'missing' : 'unchecked' }
          }
        }
      }
      await Promise.all([worker(), worker(), worker(), worker()])
      setRows(checked)
    })
  }
  function send() {
    task.run(async signal => {
      const update = (studentId, state, message = '') => setRows(previous => previous.map(row => row.student_id === studentId ? { ...row, state, message } : row))
      try {
        for (const row of pending) {
          try { await enroll(row.student_id, signal); update(row.student_id, 'done') } catch (error) {
            if (signal.aborted) throw error
            if (error.status === 409) { update(row.student_id, 'enrolled'); continue }
            update(row.student_id, 'failed', error.message)
            if (!error.status || error.status >= 500 || [401, 403].includes(error.status)) throw new Error(`Đã dừng ghi danh. Các mã đã lưu được giữ lại. ${error.message}`, { cause: error })
          }
        }
      } finally { onChanged() }
    })
  }
  return <Dialog open title="Ghi danh vào môn" description={id} onClose={() => { if (!task.busy) onClose() }} footer={rows
    ? <>{!started && <Button variant="secondary" disabled={task.busy} onClick={() => setRows(null)}>Sửa danh sách</Button>}
      {started && <Button variant={pending.length ? 'secondary' : 'primary'} disabled={task.busy} onClick={onClose}>Đóng</Button>}
      {(pending.length > 0 || !started) && <Button busy={task.busy} disabled={!pending.length} onClick={send}>{started && !task.busy ? `Thử lại ${pending.length} mã` : `Ghi danh ${pending.length} sinh viên`}</Button>}</>
    : <><Button variant="secondary" disabled={task.busy} onClick={onClose}>Hủy</Button><Button type="submit" form="enrollment" disabled={!!tooMany} busy={task.busy}>{total > 1 ? 'Kiểm tra danh sách' : 'Ghi danh'}</Button></>}>
    <RequestError error={task.error} />
    {rows ? <>
      <p role="status">{started ? `${count('done')} đã ghi danh · ` : `${count('ready') + count('unchecked')} có thể ghi danh · `}{count('enrolled')} đã có trong môn · {count('missing')} không tìm thấy{count('failed') ? ` · ${count('failed')} chưa ghi danh được` : ''}{duplicates ? ` · ${duplicates} mã trùng đã bỏ` : ''}</p>
      {started && !task.busy && !pending.length && <Notice tone="success">Đã xử lý xong danh sách.</Notice>}
      <DataTable caption="Kiểm tra mã ghi danh" rowKey="student_id" rows={rows} columns={[
        { key: 'student_id', label: 'Mã sinh viên', render: row => <span>{row.student_id}{row.full_name && <small className="portal-block-muted">{row.full_name}</small>}</span> },
        { key: 'state', label: 'Kết quả', render: row => <span className={['missing', 'failed'].includes(row.state) ? 'server-text-danger' : undefined}>{LABELS[row.state]}{row.message && <small className="portal-block-muted">{row.message}</small>}</span> },
      ]} />
    </> : <form id="enrollment" className="portal-form" onSubmit={check}>
      <Field label="Mã sinh viên đã có" as="textarea" rows={5} autoFocus required value={text} onChange={event => setText(event.target.value)}
        error={tooMany || undefined} hint={`Mỗi dòng một mã, hoặc cách nhau bằng dấu phẩy. Tối đa ${MAX_ENROLL} mã.${total > 1 ? ` Đang có ${total} mã.` : ''}`} />
      {duplicates > 0 && <Notice tone="warning" title="Có mã bị trùng">{`${repeated.slice(0, 5).join(', ')}${repeated.length > 5 ? ` và ${repeated.length - 5} mã khác` : ''} nhập nhiều lần. Mỗi mã chỉ được ghi danh một lần.`}</Notice>}
      <Field label="Trạng thái ghi danh" value={status} onChange={event => setStatus(event.target.value)} hint="Mặc định Enrolled; dùng giá trị thống nhất với server." />
    </form>}
  </Dialog>
}
