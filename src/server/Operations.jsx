import { Fragment, useState } from 'react'
import { Button, DataTable, Dialog, EmptyState, Field, Notice, PageHeader } from '../ui'
import { useTask } from './use-task.js'
import { useServer } from './Session.jsx'
import { useResource } from './hooks.js'
import { unwrap } from './client.js'
import { ResourceState, RequestError, ServerConfirm } from './common.jsx'
import { ConnectionForm } from './Auth.jsx'
import { roleLabel } from './labels.js'
import { CONNECTION_LABELS } from './use-connection.js'
import { SubjectPicker } from './SubjectPicker.jsx'
import { JobProgress } from './Jobs.jsx'
import { changePasswordBody, reportBody } from './contract.js'
import { AdminEditForm, AdminFacePanel, adminUrl } from './Admins.jsx'
import { ProfilePhoto } from './ProfilePhoto.jsx'
import { FileUp, Pencil } from '../ui/icons'
import RecipientImport from './RecipientImport.jsx'

export function ServerEmail({ params }) {
  const { api } = useServer(), task = useTask()
  const [course, setCourse] = useState(params.get('course') || ''), [from, setFrom] = useState(params.get('date_from') || ''), [to, setTo] = useState(params.get('date_to') || '')
  const [form, setForm] = useState(null), [removing, setRemoving] = useState(null), [preview, setPreview] = useState(false), [job, setJob] = useState('')
  const [importing, setImporting] = useState(false)
  const path = `/subjects/${encodeURIComponent(course)}/email-recipients`, resource = useResource(course ? path : null)
  function changeCourse(value) { task.cancel(); task.setError(''); setCourse(value); setJob(''); setPreview(false) }
  const recipients = resource.data?.items || [], selected = recipients.filter(row => row.is_selected ?? true)
  const returnPath = params.get('return')
  function selectRecipients(rows, value) {
    task.run(async signal => {
      let changed = 0
      const updates = rows.filter(row => (row.is_selected ?? true) !== value)
      try {
        for (const row of updates) {
          if (signal.aborted) throw new DOMException('Đã hủy', 'AbortError')
          await api.request(`${path}/${row.email_id}`, { method: 'PUT', signal, body: { email_address: row.email_address, recipient_name: row.recipient_name, is_selected: value } })
          changed++
        }
      } catch (failure) { if (signal.aborted) throw failure; throw new Error(`Đã cập nhật ${changed}/${updates.length} người nhận. ${failure.message}`, { cause: failure }) }
      finally { resource.reload(); setJob('') }
    })
  }
  return <>{returnPath?.startsWith('#/app/reports?') && <a className="server-return" href={returnPath}>← Quay lại báo cáo</a>}<PageHeader title="Gửi báo cáo qua email" /><SubjectPicker value={course} onChange={value => { changeCourse(value); setImporting(false) }} />
    {!course && <EmptyState title="Chọn môn để gửi báo cáo">Sau khi chọn môn, bạn đặt khoảng ngày, chọn người nhận rồi xem lại trước khi gửi.</EmptyState>}
    {course && <><div className="portal-filter-grid server-date-range"><Field label="Từ ngày" type="date" value={from} onChange={e => { setFrom(e.target.value); setJob('') }} /><Field label="Đến ngày" type="date" value={to} min={from} onChange={e => { setTo(e.target.value); setJob('') }} /></div>
      <div className="portal-section-heading"><h2>Người nhận</h2><div className="ui-actions"><Button variant="secondary" icon={FileUp} disabled={resource.loading || !!resource.error || task.busy} onClick={() => setImporting(true)}>Nhập CSV</Button><Button variant="secondary" disabled={task.busy} onClick={() => setForm({ email_address: '', recipient_name: '', is_selected: true })}>Thêm người nhận</Button></div></div>
      {recipients.length > 0 && <label className="portal-check"><input type="checkbox" aria-label="Chọn tất cả người nhận" checked={selected.length === recipients.length} ref={node => { if (node) node.indeterminate = selected.length > 0 && selected.length < recipients.length }} disabled={task.busy || resource.loading || !!resource.error} onChange={e => selectRecipients(recipients, e.target.checked)} />Chọn tất cả ({selected.length}/{recipients.length})</label>}
      {task.busy && <p role="status">Đang cập nhật người nhận…</p>}
      <ResourceState resource={resource}>{data => <DataTable rowKey="email_id" caption="Người nhận báo cáo" rows={data.items || []} columns={[{ key: 'email_address', label: 'Email', render: row => <span><strong>{row.email_address}</strong><small className="portal-block-muted">{row.recipient_name}</small></span> }, { key: 'is_selected', label: 'Nhận báo cáo', render: row => <label className="portal-check"><input type="checkbox" aria-label={`Chọn ${row.email_address}`} checked={row.is_selected ?? true} disabled={task.busy} onChange={e => selectRecipients([row], e.target.checked)} />{(row.is_selected ?? true) ? 'Được chọn' : 'Không chọn'}</label> }, { key: 'actions', label: 'Thao tác', render: row => <div className="ui-actions"><Button variant="quiet" disabled={task.busy} onClick={() => setForm(row)}>Sửa</Button><Button variant="quiet-danger" disabled={task.busy} onClick={() => setRemoving(row)}>Xóa</Button></div> }]} empty={<EmptyState title="Chưa có người nhận" />} />}</ResourceState>
      <RequestError error={task.error} />
      <div className="server-section"><p>{selected.length} người nhận được chọn</p><Button disabled={task.busy || resource.loading || !!resource.error || !selected.length || (from && to && from > to) || !!job} onClick={() => { task.setError(''); setPreview(true) }}>Kiểm tra và gửi báo cáo</Button></div>
      {job && <JobProgress id={job} kind="email" />}
    </>}
    {form && <RecipientForm path={path} row={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); setJob(''); resource.reload() }} />}
    {importing && <RecipientImport course={course} existing={recipients} onChanged={() => { resource.reload(); setJob('') }} onClose={() => setImporting(false)} />}
    {removing && <ServerConfirm title={`Xóa ${removing.email_address}?`} description="Người này sẽ không còn trong danh sách nhận báo cáo của môn." onClose={() => setRemoving(null)} onConfirm={async signal => { await api.request(`${path}/${removing.email_id}`, { method: 'DELETE', signal }); resource.reload() }} />}
    {preview && <Dialog open title="Gửi báo cáo điểm danh" onClose={() => { if (!task.busy) setPreview(false) }} footer={<><Button variant="secondary" disabled={task.busy} onClick={() => setPreview(false)}>Quay lại</Button><Button busy={task.busy} onClick={() => task.run(async signal => { const result = await api.request(`/subjects/${encodeURIComponent(course)}/send-report`, { method: 'POST', body: reportBody(from, to), signal }); if (!result.job_id) throw new Error('Server chưa trả mã tác vụ gửi báo cáo. Kiểm tra trước khi gửi lại.'); setJob(result.job_id); setPreview(false) })}>Gửi cho {selected.length} người nhận</Button></>}>
      <RequestError error={task.error} /><p>{course} · {from || 'Không giới hạn đầu'} đến {to || 'không giới hạn cuối'}</p><ul>{selected.map(row => <li key={row.email_id}>{row.email_address}</li>)}</ul><p className="ui-hint">Server tạo nội dung báo cáo và gửi qua email. Yêu cầu được đưa vào hàng đợi chưa đồng nghĩa email đã gửi xong.</p>
    </Dialog>}
  </>
}
function RecipientForm({ path, row, onSaved, onClose }) {
  const { api } = useServer(), task = useTask(), [values, setValues] = useState({ email_address: row.email_address, recipient_name: row.recipient_name || '', is_selected: row.is_selected ?? true })
  return <Dialog open title={row.email_id ? 'Sửa người nhận' : 'Thêm người nhận'} onClose={() => { if (!task.busy) onClose() }} footer={<><Button variant="secondary" disabled={task.busy} onClick={onClose}>Hủy</Button><Button form="recipient-form" type="submit" busy={task.busy}>Lưu người nhận</Button></>}><form className="portal-form" id="recipient-form" onSubmit={e => { e.preventDefault(); task.run(async signal => { await api.request(path + (row.email_id ? `/${row.email_id}` : ''), { method: row.email_id ? 'PUT' : 'POST', body: values, signal }); onSaved() }) }}><RequestError error={task.error} /><Field label="Email người nhận" autoFocus required type="email" value={values.email_address} onChange={e => setValues({ ...values, email_address: e.target.value })} /><Field label="Tên người nhận" value={values.recipient_name} onChange={e => setValues({ ...values, recipient_name: e.target.value })} /><label className="portal-check"><input type="checkbox" checked={values.is_selected} onChange={e => setValues({ ...values, is_selected: e.target.checked })} />Chọn nhận báo cáo</label></form></Dialog>
}
export function ServerProfile({ required = false }) {
  const { actor, api, clearSession } = useServer(), task = useTask()
  const resource = useResource(required ? null : `/admins/${encodeURIComponent(actor.admin_id)}`), [editing, setEditing] = useState(false), [message, setMessage] = useState('')
  // Phản hồi đăng nhập chỉ có vài trường, hồ sơ đầy đủ lấy từ /admins/{id}.
  const profile = resource.data ? unwrap(resource.data, 'admin') : null, row = profile || actor
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [repeat, setRepeat] = useState('')
  // Bố cục theo hồ sơ của bản demo: ảnh bên trái, thông tin bên phải.
  const details = [['Mã tài khoản', row.admin_id], ['Email', row.email], ['Mã giảng viên', row.admin_code], ['Vai trò', roleLabel(actor.role)],
    ...(profile ? [['Số điện thoại', profile.phone], ['Ngày sinh', profile.date_of_birth], ['Giới tính', profile.gender], ['Mô tả', profile.description],
      ...(profile.has_face_embedding === undefined ? [] : [['Ảnh khuôn mặt', profile.has_face_embedding ? 'Đã đăng ký' : 'Chưa đăng ký']])] : [])]
  return <><PageHeader title={required ? 'Đổi mật khẩu lần đầu' : row.full_name || 'Hồ sơ của tôi'} actions={profile && <Button icon={Pencil} onClick={() => { setMessage(''); setEditing(true) }}>Chỉnh sửa hồ sơ</Button>} />
    {message && <Notice tone="success">{message}</Notice>}
    <div className="portal-profile server-my-profile">
      <div>{profile ? <ProfilePhoto api={api} url={`${adminUrl(profile.admin_id)}/photo`} photoPath={profile.photo_path} alt={`Ảnh khuôn mặt của ${profile.full_name || profile.admin_id}`} /> : <div className="portal-no-photo"><span>Chưa có ảnh khuôn mặt</span></div>}</div>
      <dl className="portal-details">{details.map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value || '—'}</dd></Fragment>)}</dl>
    </div>
    <section className="server-section"><h2>Đổi mật khẩu</h2><form className="portal-form server-narrow" onSubmit={e => { e.preventDefault(); task.run(async signal => { if (next !== repeat) throw new Error('Hai mật khẩu mới không khớp.'); await api.request('/auth/change-password', { method: 'POST', signal, body: changePasswordBody(current, next, repeat) }); clearSession() }) }}>
      <RequestError error={task.error} /><Field label="Mật khẩu hiện tại" type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} /><Field label="Mật khẩu mới" type="password" autoComplete="new-password" minLength={6} hint="Tối thiểu 6 ký tự" required value={next} onChange={e => setNext(e.target.value)} /><Field label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required value={repeat} onChange={e => setRepeat(e.target.value)} /><Button type="submit" busy={task.busy}>Đổi mật khẩu và đăng nhập lại</Button>
    </form></section>
    <RequestError error={resource.error} />
    {profile && <AdminFacePanel admin={profile} onChanged={resource.reload} showPhoto={false} />}
    {editing && <AdminEditForm row={profile} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setMessage('Đã lưu hồ sơ.'); resource.reload() }} />}
  </>
}
export function ServerSettings({ connection }) {
  const [jobId, setJobId] = useState(''), [watch, setWatch] = useState('')
  return <><PageHeader title="Kết nối" /><div className="server-narrow">
    <p className="server-connection" role="status"><span className={`connection-status connection-status--${connection.status}`}>{CONNECTION_LABELS[connection.status]}</span>{connection.checkedAt && <small>Kiểm tra gần nhất lúc {connection.checkedAt.toLocaleTimeString('vi-VN')}</small>}</p>
    <ConnectionForm onChecked={connection.check} /><section className="server-section"><h2>Tra cứu tác vụ</h2><form className="portal-form server-job-search" onSubmit={e => { e.preventDefault(); setWatch(jobId.trim()) }}><Field label="Mã tác vụ" hint="Sao chép mã sau khi nhập CSV hoặc gửi báo cáo." value={jobId} required onChange={e => setJobId(e.target.value)} /><Button variant="secondary" type="submit">Xem tiến độ</Button></form>{watch && <JobProgress id={watch} />}</section></div></>
}
