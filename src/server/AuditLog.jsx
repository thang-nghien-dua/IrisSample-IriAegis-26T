import { useState } from 'react'
import { Badge, Button, DataTable, EmptyState, Field, PageHeader } from '../ui'
import { AUDIT_ACTIONS, auditAction, auditActor, auditTarget } from './audit.js'
import { backupTime } from './backup.js'
import { queryString } from './client.js'
import { Pager, RequestError, ResourceState } from './common.jsx'
import { useResource } from './hooks.js'

const PAGE = 25, EMPTY = { action: '', result: '', actor_id: '', date_from: '', date_to: '' }

export default function ServerAuditLog() {
  const [filters, setFilters] = useState(EMPTY), [actorId, setActorId] = useState(''), [offset, setOffset] = useState(0)
  const invalid = !!filters.date_from && !!filters.date_to && filters.date_from > filters.date_to
  const resource = useResource(invalid ? null : '/audit-events' + queryString({ ...filters, limit: PAGE, offset }))
  const change = patch => { setFilters(value => ({ ...value, ...patch })); setOffset(0) }
  const input = key => ({ value: filters[key], onChange: event => change({ [key]: event.target.value }) })
  const filtered = Object.values(filters).some(Boolean)
  const clear = () => { setFilters(EMPTY); setActorId(''); setOffset(0) }
  return <><PageHeader title="Nhật ký thao tác" />
    <form className="server-audit-filters" onSubmit={event => { event.preventDefault(); change({ actor_id: actorId.trim() }) }}>
      <Field label="Thao tác" as="select" {...input('action')} options={[{ value: '', label: 'Mọi thao tác' }, ...Object.entries(AUDIT_ACTIONS).map(([value, label]) => ({ value, label }))]} />
      <Field label="Kết quả" as="select" {...input('result')} options={[{ value: '', label: 'Mọi kết quả' }, { value: 'SUCCESS', label: 'Thành công' }, { value: 'FAILURE', label: 'Thất bại' }]} />
      <Field label="Từ ngày" type="date" {...input('date_from')} />
      <Field label="Đến ngày" type="date" {...input('date_to')} />
      <Field label="Mã người thực hiện" value={actorId} maxLength={255} onChange={event => setActorId(event.target.value)} />
      <Button type="submit" variant="secondary">Tìm kiếm</Button>
    </form>
    {(filters.date_from || filters.date_to) && <p className="ui-hint">Server lọc ngày theo giờ quốc tế (UTC), nên thao tác trước 7 giờ sáng được tính vào ngày hôm trước.</p>}
    {filtered && <Button variant="quiet" onClick={clear}>Xóa lọc</Button>}
    {invalid ? <RequestError error="Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." /> : <ResourceState resource={resource}>{data => <>
      <DataTable variant="server-audit" caption="Nhật ký thao tác" rowKey="event_id" rows={data.items || []} columns={[
        { key: 'action', label: 'Thao tác', render: row => <span><strong>{auditAction(row.action)}</strong><small className="portal-block-muted">{backupTime(row.occurred_at)}</small></span> },
        { key: 'actor', label: 'Người thực hiện', render: auditActor },
        { key: 'target', label: 'Đối tượng', render: auditTarget },
        { key: 'result', label: 'Kết quả', render: row => row.result === 'SUCCESS' ? <Badge tone="success">Thành công</Badge> : <Badge tone="danger">Thất bại</Badge> },
      ]} empty={<EmptyState title={filtered ? 'Không có thao tác phù hợp' : 'Chưa có thao tác nào được ghi'} />} />
      <Pager total={data.total} offset={offset} limit={PAGE} onChange={setOffset} />
    </>}</ResourceState>}
  </>
}
