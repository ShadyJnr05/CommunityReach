import { useEffect, useState } from 'react'
import { api, formatDate } from './api'

const sessionKey = 'communityreach.volunteer.session'

export default function VolunteerAccount({ opportunities, selected }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(sessionKey) || '')
  const [mode, setMode] = useState('login')
  const [items, setItems] = useState(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function endSession() {
    sessionStorage.removeItem(sessionKey)
    setToken('')
    setItems(null)
    setMessage('')
  }

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    api('/volunteers/applications', { token, signal: controller.signal })
      .then(setItems)
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) endSession()
        setError(err.message)
      })
    return () => controller.abort()
  }, [token, revision])

  async function run(work) {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await work()
    } catch (err) {
      if (err.status === 401 && token) endSession()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function authenticate(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    run(async () => {
      const result = await api('/volunteers/' + mode, { method: 'POST', body })
      sessionStorage.setItem(sessionKey, result.token)
      setToken(result.token)
    })
  }

  function apply(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const body = { opportunity_id: Number(data.get('opportunity')) || null, description: data.get('description') }
    run(async () => {
      await api('/volunteers/applications', { method: 'POST', token, body })
      form.reset()
      setMessage('Application sent.')
      setRevision((v) => v + 1)
    })
  }

  const applied = new Set(items?.map((item) => item.opportunity_id))
  const available = [{ id: 0, title: 'General volunteer interest' }, ...opportunities].filter((item) => !applied.has(item.id))
  return <section id="volunteer-form" className="spacing stack">
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p className="success" role="status">{message}</p>}
    {!token ? <form className="panel form" onSubmit={authenticate}>
      <h2>{mode === 'login' ? 'Volunteer sign-in' : 'Create a volunteer account'}</h2>
      <p>Sign in to apply for opportunities and track each decision.</p>
      {mode === 'register' && <label>Name<input name="name" autoComplete="name" maxLength={160} required /></label>}
      <label>Email<input name="email" type="email" autoComplete="email" maxLength={160} required /></label>
      <label>{mode === 'register' ? 'Password (at least 8 characters, including a symbol such as ! or @)' : 'Password'}
        <input key={mode} name="password" type="password"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          minLength={mode === 'register' ? 8 : 1} maxLength={200}
          pattern={mode === 'register' ? String.raw`(?=.*[\p{P}\p{S}]).{8,200}` : undefined}
          title={mode === 'register' ? 'Use at least 8 characters and include a special character.' : undefined} required />
      </label>
      <div className="actions"><button className="button" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>{mode === 'login' ? 'Create an account' : 'Already registered? Sign in'}</button></div>
    </form> : <>
      <div className="section-heading"><h2>My applications</h2><div className="actions">
        <button className="button secondary" disabled={busy} onClick={() => { setError(''); setRevision((v) => v + 1) }}>Refresh status</button>
        <button className="button secondary" disabled={busy} onClick={() => run(async () => { await api('/volunteers/logout', { method: 'POST', token }); endSession() })}>Sign out</button></div></div>
      {items === null && !error && <p role="status">Loading applications…</p>}
      {items?.length === 0 && <p className="empty">You haven’t applied yet.</p>}
      {items?.map((item) => <article key={item.id} className="panel inbox-card"><div><h3>{item.title}</h3><p>Applied {formatDate(item.created.slice(0, 10))}</p></div><strong>{item.status === 'New' ? 'Awaiting review' : item.status}</strong></article>)}
      {items && available.length > 0 && <form className="panel form" onSubmit={apply}>
        <h2>Apply to volunteer</h2>
        <label>Opportunity<select key={selected + ':' + available.map((item) => item.id).join(',')} name="opportunity" defaultValue={available.some((item) => String(item.id) === selected) ? selected : available[0].id}>{available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <label>Message to staff (optional)<textarea name="description" maxLength={500} rows={3} /></label>
        <div><button className="button" disabled={busy}>Submit application</button></div>
      </form>}
    </>}
  </section>
}
