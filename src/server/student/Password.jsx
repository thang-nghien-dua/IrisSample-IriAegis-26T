import { useState } from 'react'
import { Button, Field, Notice, PageHeader } from '../../ui'
import { useServer } from '../Session.jsx'
import { useResource } from '../hooks.js'
import { useTask } from '../use-task.js'
import { RequestError } from '../common.jsx'
import { mustChangePassword, PASSWORD_CHANGED_MESSAGE, PASSWORD_MIN, STUDENT_PASSWORD_HREF, STUDENT_PASSWORD_PATH, studentPasswordBody, studentPasswordFailure, studentPasswordProblem } from './password.js'

const TEMPORARY = 'Hãy đổi sang mật khẩu của riêng bạn để bảo vệ tài khoản.'

/** Lời nhắc ở đầu các trang khác của sinh viên khi còn dùng mật khẩu tạm (issue #99). */
export function PasswordReminder() {
  const { student } = useServer(), me = useResource('/student/me')
  if (!mustChangePassword(me.data, student)) return null
  return <div className="student-password-reminder"><Notice tone="warning" title="Bạn đang dùng mật khẩu tạm">{TEMPORARY}<a href={STUDENT_PASSWORD_HREF}>Đổi mật khẩu ngay</a></Notice></div>
}

// Issue #99: đổi mật khẩu. Đổi xong server hủy mọi phiên cũ, nên web đưa về màn đăng nhập kèm câu báo thành công.
export default function StudentPassword() {
  const { api, student, endSession } = useServer(), me = useResource('/student/me'), task = useTask()
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [repeat, setRepeat] = useState('')
  function submit(event) {
    event.preventDefault()
    task.run(async signal => {
      const problem = studentPasswordProblem(current, next, repeat)
      if (problem) throw new Error(problem)
      try { await api.request(STUDENT_PASSWORD_PATH, { method: 'POST', signal, body: studentPasswordBody(current, next) }) }
      catch (error) { if (signal.aborted) throw error; throw new Error(studentPasswordFailure(error), { cause: error }) }
      endSession(PASSWORD_CHANGED_MESSAGE)
    })
  }
  return <>
    <PageHeader title="Đổi mật khẩu" />
    {mustChangePassword(me.data, student) && <Notice tone="warning" title="Bạn đang dùng mật khẩu tạm">{TEMPORARY}</Notice>}
    <form className="portal-form server-narrow" onSubmit={submit} noValidate>
      <RequestError error={task.error} />
      <Field label="Mật khẩu hiện tại" type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} />
      <Field label="Mật khẩu mới" type="password" autoComplete="new-password" hint={`Từ ${PASSWORD_MIN} ký tự, không có khoảng trắng ở đầu hoặc cuối`} required value={next} onChange={e => setNext(e.target.value)} />
      <Field label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required value={repeat} onChange={e => setRepeat(e.target.value)} />
      <p className="ui-hint">Đổi xong bạn sẽ được đưa về màn đăng nhập, trên mọi thiết bị.</p>
      <Button type="submit" busy={task.busy}>Đổi mật khẩu</Button>
    </form>
  </>
}
