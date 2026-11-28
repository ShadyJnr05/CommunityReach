import { useEffect, useState } from 'react'
import { api, formatDate, localDate } from './api'

const groups = {
  profile: ['Organization profile', [['title', 'Organization name', 'text', true], ['description', 'About the organization', 'textarea', true], ['audience', 'Who you support', 'text', true], ['email', 'Public email', 'email'], ['phone', 'Public phone', 'tel'], ['address', 'Address'], ['hours', 'Opening hours']]],
  services: ['Services', [['title', 'Service name', 'text', true], ['description', 'Description', 'textarea', true], ['eligibility', 'Eligibility'], ['location', 'Location'], ['hours', 'Operating hours'], ['access', 'How to get help'], ['contact', 'Contact information'], ['image', 'Image', 'image'], ['availability', 'Availability', ['Available', 'Limited availability', 'Unavailable']]]],
  events: ['Events', [['title', 'Event name', 'text', true], ['description', 'Description', 'textarea', true], ['date', 'Date', 'date', true], ['time', 'Time', 'time'], ['location', 'Location', 'text', true], ['registration', 'Registration information'], ['status', 'Status', ['Scheduled', 'Cancelled']]]],
  news: ['News', [['title', 'Title', 'text', true], ['description', 'Content', 'textarea', true], ['image', 'Image', 'image'], ['date', 'Publish date', 'date', true], ['author', 'Author', 'text', true]]],
  opportunities: ['Volunteer opportunities', [['title', 'Title', 'text', true], ['description', 'Description', 'textarea', true], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['location', 'Location', 'text', true], ['volunteers', 'Volunteers needed', 'number'], ['requirements', 'Requirements', 'textarea'], ['contact', 'Contact person']]],
  faq: ['FAQ', [['title', 'Question', 'text', true], ['description', 'Answer', 'textarea', true]]],
}

function pathFor(kind) {
  return kind === 'opportunities' ? '/opportunities' : `/admin/content/${kind}`
}

const statuses = ['New', 'In progress', 'Closed']
const applicationStatuses = ['New', 'In progress', 'Approved', 'Rejected', 'Closed']
const kinds = { help: 'Help request', volunteer: 'Volunteer application', contact: 'Contact message' }

function ImageField({ initial, token, onExpired }) {
  const [url, setUrl] = useState(initial || '')
  const [upload, setUpload] = useState('')
  async function uploadImage(event) {
    const file = event.target.files[0]
    if (!file) return
    setUpload('Uploading…')
    try {
      const response = await fetch('/api/v1/admin/images', {
        method: 'POST', headers: { 'Content-Type': file.type, Authorization: `Bearer ${token}` }, body: file,
      })
      if (response.status === 401) onExpired()
      if (!response.ok) throw new Error('Upload failed')
      setUrl((await response.json()).url)
      setUpload('Image uploaded.')
    } catch {
      setUpload('Upload failed. Choose a JPEG, PNG or WebP image under 5 MB.')
    } finally {
      event.target.value = ''
    }
  }
  return <div className="image-field">
    <label>Image URL<input name="image" maxLength={500} value={url} onChange={(event) => setUrl(event.target.value)} /></label>
    <label>Or upload an image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} /></label>
    {upload && <p role="status">{upload}</p>}
  </div>
}

function Editor({ kind, item, token, onSave, onCancel, busy, onExpired }) {
  const [label, fields] = groups[kind]
  return <form className="panel form" onSubmit={(event) => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    if (kind === 'opportunities') {
      data.date = data.date || null
      data.volunteers = data.volunteers ? Number(data.volunteers) : null
    }
    onSave(data)
  }}>
    <h2>{item.id ? 'Edit' : 'Add'} {kind === 'profile' ? 'organization profile' : label.toLowerCase()}</h2>
    {fields.map(([name, label, type, required]) => {
      const initial = item[name] ?? (name === 'date' && kind === 'news' ? localDate() : '')
      if (type === 'image') return <ImageField key={name} initial={initial} token={token} onExpired={onExpired} />
      return <label key={name}>{label}
        {type === 'textarea' ? <textarea name={name} defaultValue={initial} required={required} rows={5} maxLength={kind === 'opportunities' ? 2000 : 8000} />
          : Array.isArray(type) ? <select name={name} defaultValue={initial || type[0]}>{type.map((choice) => <option key={choice}>{choice}</option>)}</select>
            : <input name={name} type={type || 'text'} defaultValue={initial} required={required} min={type === 'number' ? 1 : undefined} max={type === 'number' ? 100000 : undefined} maxLength={name === 'title' || kind === 'opportunities' ? (kind === 'opportunities' && ['title', 'location'].includes(name) ? 120 : 160) : 500} />}
      </label>
    })}
    <div className="actions"><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button><button className="button secondary" type="button" onClick={onCancel}>Cancel</button></div>
  </form>
}

export default function Admin({ onProfileChanged }) {
  const [token, setToken] = useState('')
  const [tab, setTab] = useState('inbox')
  const [records, setRecords] = useState([])
  const [editing, setEditing] = useState(null)
  const [filter, setFilter] = useState('All')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [remove, setRemove] = useState(null)
  const path = tab === 'inbox' ? '/admin/submissions' : pathFor(tab)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    api(path, { token, signal: controller.signal })
      .then((items) => setRecords(items))
      .catch((error) => {
        if (controller.signal.aborted) return
        if (error.status === 401) setToken('')
        setError(error.message)
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [path, token])

  function openTab(kind) {
    if (kind === tab) return
    setEditing(null)
    setRemove(null)
    setRecords([])
    setError('')
    setNotice('')
    setLoading(true)
    setTab(kind)
  }

  async function perform(work) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await work()
    } catch (error) {
      if (error.status === 401 && token) setToken('')
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  function signIn(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    perform(async () => {
      const result = await api('/admin/login', { method: 'POST', body: fields })
      setRecords([])
      setEditing(null)
      setRemove(null)
      setTab('inbox')
      setLoading(true)
      setToken(result.token)
    })
  }

  function save(body) {
    perform(async () => {
      const id = editing.id
      const item = await api(id ? `${path}/${id}` : path, { token, method: id ? 'PUT' : 'POST', body })
      setRecords((current) => id ? current.map((old) => old.id === id ? item : old) : [item, ...current])
      setEditing(null)
      setNotice('Changes saved.')
      if (tab === 'profile') onProfileChanged()
    })
  }

  function deleteRecord() {
    perform(async () => {
      await api(`${path}/${remove.id}`, { token, method: 'DELETE' })
      setRecords((current) => current.filter((item) => item.id !== remove.id))
      setRemove(null)
      setNotice('Item deleted.')
      if (tab === 'profile') onProfileChanged()
    })
  }

  function updateStatus(item, status) {
    perform(async () => {
      await api(`${path}/${item.id}`, { token, method: 'PATCH', body: { status } })
      setRecords((current) => current.map((old) => old.id === item.id ? { ...old, status } : old))
      setNotice('Status updated.')
    })
  }

  if (!token) return <main id="main-content" className="shell page"><h1>Staff sign-in</h1>
    <form className="panel form" onSubmit={signIn}>
      <label>Username<input name="username" autoComplete="username" maxLength={80} required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={200} required /></label>
      <div><button className="button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </main>

  const visible = records.filter((item) => tab !== 'inbox' || filter === 'All' || item.kind === filter)
  return <main id="main-content" className="shell page">
    <div className="section-heading"><h1>Staff dashboard</h1><button className="button secondary" disabled={busy} onClick={() => perform(async () => {
      await api('/admin/logout', { method: 'POST', token })
      setToken('')
      setRecords([])
    })}>Sign out</button></div>
    <nav className="staff-nav" aria-label="Dashboard sections">
      {[['inbox', 'Inbox'], ...Object.entries(groups).map(([key, value]) => [key, value[0]])].map(([key, label]) =>
        <button key={key} type="button" disabled={busy} aria-pressed={tab === key} onClick={() => openTab(key)}>{label}</button>)}
    </nav>
    {error && <p className="error" role="alert">{error}</p>}
    {notice && <p className="success" role="status">{notice}</p>}
    {loading ? <p role="status">Loading…</p> : tab === 'inbox' ? <section className="stack">
      <div className="section-heading"><h2>Submissions</h2><label>Show <select value={filter} onChange={(event) => setFilter(event.target.value)}><option>All</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
      {visible.length === 0 && <p className="empty">No submissions to show.</p>}
      {visible.map((item) => <article key={item.id} className="panel inbox-card">
        <div><p className="meta">{kinds[item.kind]} · {formatDate(item.created.slice(0, 10))}</p><h3>{item.subject}</h3>
          <p>{item.name} · {item.method} · {item.contact}</p>
          {item.description && <p className="multiline">{item.description}</p>}
        </div>
        <div className="stack">{item.kind === 'volunteer' && <div className="actions"><button className="button" disabled={busy || item.status === 'Approved'} onClick={() => updateStatus(item, 'Approved')}>Approve</button><button className="button secondary" disabled={busy || item.status === 'Rejected'} onClick={() => updateStatus(item, 'Rejected')}>Reject</button></div>}<label>Status<select value={item.status} disabled={busy} onChange={(event) => updateStatus(item, event.target.value)}>{(item.kind === 'contact' ? statuses : applicationStatuses).map((status) => <option key={status}>{status}</option>)}</select></label></div>
      </article>)}
    </section> : <section className="stack">
      <div className="section-heading"><h2>{groups[tab][0]}</h2>
        {!editing && !remove && (tab !== 'profile' || records.length === 0) && <button className="button" onClick={() => setEditing({})}>Add new</button>}
      </div>
      {editing && <Editor key={editing.id || 'new'} kind={tab} item={editing} busy={busy} token={token} onExpired={() => setToken('')} onSave={save} onCancel={() => setEditing(null)} />}
      {remove && <div className="panel" role="group" aria-label="Confirm deletion"><p>Delete “{remove.title}”?</p><div className="actions"><button className="button danger" disabled={busy} onClick={deleteRecord}>Delete permanently</button><button className="button secondary" onClick={() => setRemove(null)}>Keep item</button></div></div>}
      {!editing && !remove && visible.length === 0 && <p className="empty">No items yet.</p>}
      {visible.map((item) => <article className="panel inbox-card" key={item.id}>
        <div><h3>{item.title}</h3>{item.date && <p className="meta">{formatDate(item.date)}{item.status ? ` · ${item.status}` : ''}</p>}</div>
        <div className="actions"><button className="button secondary" disabled={busy} onClick={() => { setRemove(null); setEditing(item) }}>Edit</button><button className="button secondary" disabled={busy} onClick={() => { setEditing(null); setRemove(item) }}>Delete</button></div>
      </article>)}
    </section>}
  </main>
}

