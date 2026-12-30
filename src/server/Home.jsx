import { useState } from 'react'
import { Button, EmptyState, PageHeader, SearchField } from '../ui'
import { queryString } from './client.js'
import { Pager, ResourceState } from './common.jsx'
import { useAllPages, useResource } from './hooks.js'
import { lessonsOn, nextLessons, TODAY_LIMIT, timeSlotLabel } from './labels.js'
import { useServer } from './Session.jsx'
import { SubjectCount } from './SubjectCount.jsx'

const PAGE = 9
const attendanceLink = id => `#/app/attendance?course=${encodeURIComponent(id)}`

// Chỉ suy từ lịch tuần và ngày học kỳ của môn; server chưa có phòng học và ngày nghỉ.
function TodayLessons() {
  const { actor } = useServer()
  const resource = useAllPages('/subjects', 'subject_id'), now = new Date()
  const lessons = lessonsOn(resource.data?.items || [], now), [expanded, setExpanded] = useState(false)
  const long = lessons.length > TODAY_LIMIT, shown = long && !expanded ? nextLessons(lessons, now) : lessons
  return <section className="server-today" aria-labelledby="server-today-title">
    <h2 id="server-today-title">Lịch dạy hôm nay <small>{now.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}</small></h2>
    <ResourceState resource={resource}>{() => lessons.length
      ? <><ul id="server-today-list">{shown.map(({ row, slot }) => <li key={row.subject_id}>
        <time>{slot.start}–{slot.end}</time>
        <div><strong>{row.subject_name}</strong><small>{row.subject_id} · <SubjectCount id={row.subject_id} count={row.student_count} fallback="Chưa có sĩ số" />{actor.role === 'SUPER_ADMIN' && row.instructor_id ? ` · GV ${row.instructor_id}` : ''}</small></div>
        <a className="ui-button ui-button--primary" href={attendanceLink(row.subject_id)} aria-label={`Điểm danh ${row.subject_name}`}>Điểm danh</a>
      </li>)}</ul>
        {long && <Button variant="quiet" aria-expanded={expanded} aria-controls="server-today-list" onClick={() => setExpanded(value => !value)}>{expanded ? 'Thu gọn' : `Xem tất cả ${lessons.length} môn`}</Button>}</>
      : <p className="ui-hint">Hôm nay không có lịch dạy. Môn chưa nhập lịch học sẽ không hiện ở đây.</p>}</ResourceState>
  </section>
}

export function ServerHome() {
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [offset, setOffset] = useState(0)
  const resource = useResource('/subjects' + queryString({ q: search, limit: PAGE, offset }))
  function find(value) { setQuery(value); setSearch(value.trim()); setOffset(0) }
  return <><PageHeader title="Môn học phụ trách" actions={<a href="#/app/courses">Tất cả môn học →</a>} />
    <TodayLessons />
    <form className="server-search" onSubmit={event => { event.preventDefault(); find(query) }}>
      <SearchField label="Tìm lớp học" placeholder="Tìm mã, tên môn…" value={query} onChange={event => setQuery(event.target.value)} />
      <Button type="submit" variant="secondary">Tìm kiếm</Button>
      {search && <Button variant="quiet" onClick={() => find('')}>Xóa tìm kiếm</Button>}
    </form>
    <ResourceState resource={resource}>{data => data.items.length ? <>
      <div className="server-course-list">{data.items.map(row => <article key={row.subject_id}>
        <a href={`#/app/courses/${encodeURIComponent(row.subject_id)}`}><h2>{row.subject_name}</h2></a>
        <p>{row.subject_id}</p>
        <p>{timeSlotLabel(row.time_slot)}</p>
        <p><SubjectCount id={row.subject_id} count={row.student_count} fallback="Chưa có sĩ số" /></p>
        <a className="ui-button ui-button--secondary" href={attendanceLink(row.subject_id)}>Mở điểm danh →</a>
      </article>)}</div>
      <Pager total={data.total} offset={offset} limit={PAGE} onChange={setOffset} />
    </> : search
      ? <EmptyState title="Không tìm thấy môn học" action={<Button variant="secondary" onClick={() => find('')}>Xem tất cả môn</Button>} />
      : <EmptyState title="Chưa có môn học được phân công" action={<a href="#/app/courses">Xem môn học</a>} />}</ResourceState>
  </>
}
