import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { api, formatDate, localDate } from './api'
import Admin from './Admin'
import VolunteerAccount from './VolunteerAccount'
import './App.css'

const navigation = [
  ['Home', '/'], ['About', '/about'], ['Programs & services', '/services'],
  ['Events', '/events'], ['News', '/news'], ['Volunteer', '/volunteer'],
  ['Contact', '/contact'], ['FAQ', '/faq'],
]

const defaultProfile = {
  title: 'CommunityReach',
  description: 'CommunityReach connects local residents and families with practical support, community programs and ways to volunteer.',
  audience: 'Local residents and families looking for support or a way to give back.',
}

function useCollection(path, revision = 0) {
  const [result, setResult] = useState({ items: [], loading: Boolean(path), error: false })
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api(path, { signal: controller.signal })
      .then((items) => setResult({ items, loading: false, error: false }))
      .catch(() => {
        if (!controller.signal.aborted) setResult({ items: [], loading: false, error: true })
      })
    return () => controller.abort()
  }, [path, revision])
  return result
}

function Header({ name }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" to="/" onClick={() => setOpen(false)}><span className="brand-icon" aria-hidden="true">✿</span>{name}</Link>
        <button type="button" className="menu-toggle button secondary" aria-controls="main-nav" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
        <nav id="main-nav" className={open ? 'navigation is-open' : 'navigation'} aria-label="Main navigation">
          {navigation.map(([name, path]) => <NavLink end key={path} to={path} onClick={() => setOpen(false)}>{name}</NavLink>)}
          <NavLink className="button nav-help" to="/help" onClick={() => setOpen(false)}>Get help</NavLink>
        </nav>
      </div>
    </header>
  )
}

function Page({ title, intro, children }) {
  return <main id="main-content" className="shell page"><h1>{title}</h1>{intro && <p className="intro">{intro}</p>}{children}</main>
}

function CollectionState({ result, empty }) {
  if (result.loading) return <p role="status">Loading…</p>
  if (result.error) return <p role="alert">Couldn’t load this information. Refresh to try again.</p>
  return result.items.length === 0 ? <p className="empty">{empty}</p> : null
}

function Card({ item, fields = [], children }) {
  return <article className="card">
    {item.image && <img className="card-image" src={item.image} alt="" loading="lazy" />}
    <div className="card-content">
      {item.availability && <span className="badge">{item.availability}</span>}
      {item.status === 'Cancelled' && <span className="badge cancelled">Cancelled</span>}
      <h3>{item.title}</h3>
      {item.date && <p className="meta"><time dateTime={item.date}>{formatDate(item.date)}</time>{item.time && ` · ${item.time}`}{item.author && ` · ${item.author}`}</p>}
      <p className="multiline">{item.description}</p>
      {fields.some(([key]) => item[key]) && <dl>{fields.map(([key, label]) => item[key] ? <div key={key}><dt>{label}</dt><dd>{item[key]}</dd></div> : null)}</dl>}
      {children}
    </div>
  </article>
}

const serviceFields = [['eligibility', 'Who it’s for'], ['location', 'Location'], ['hours', 'Hours'], ['access', 'How to get help'], ['contact', 'Contact']]
const opportunityFields = [['location', 'Location'], ['volunteers', 'Volunteers needed'], ['requirements', 'Requirements'], ['contact', 'Contact person']]
const eventFields = [['location', 'Location'], ['registration', 'Registration']]

function Home({ profile }) {
  const services = useCollection('/content/services')
  const news = useCollection('/content/news')
  return <main id="main-content">
    <section className="hero">
      <div className="shell hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">Local support. Shared effort.</p>
          <h1>Good things grow together.</h1>
          <p>{profile.description}</p>
          <div className="actions"><Link className="button accent" to="/help">Request support</Link><Link className="button light" to="/volunteer">Become a volunteer</Link></div>
        </div>
        <div className="hero-visual" role="img" aria-label="Community volunteers packing food together" />
      </div>
    </section>
    <div className="shell">
      <div className="quick-links">
        <Link to="/services"><span>Explore services</span><small>Find support and see who can access it</small></Link>
        <Link to="/events"><span>What’s happening</span><small>Find upcoming community events</small></Link>
        <Link to="/contact"><span>Get in touch</span><small>Contact the team with a question</small></Link>
      </div>
      <section className="home-section">
        <div className="section-heading"><div><h2>Programs &amp; services</h2><p>{profile.audience}</p></div><Link to="/services">View all services</Link></div>
        <CollectionState result={services} empty="Service information will appear here as it is published. You can still request support." />
        <div className="cards">{services.items.slice(0, 3).map((item) => <Card key={item.id} item={item} />)}</div>
      </section>
      {news.items.length > 0 && <section className="home-section">
        <div className="section-heading"><h2>Latest updates</h2><Link to="/news">View all news</Link></div>
        <div className="cards">{news.items.slice(0, 3).map((item) => <Card key={item.id} item={item} />)}</div>
      </section>}
    </div>
  </main>
}

function Services() {
  const result = useCollection('/content/services')
  return <Page title="Programs & services" intro="Find local support, see who can access it, and learn how to get started.">
    <CollectionState result={result} empty="There are no published services yet." />
    <div className="cards">{result.items.map((item) => <Card key={item.id} item={item} fields={serviceFields}>
      <Link className="text-action" to={`/help?service=${encodeURIComponent(item.title)}`}>Request this service</Link>
    </Card>)}</div>
    <p><Link to="/help">Request support</Link> if you’re unsure which service you need.</p>
  </Page>
}

function Events() {
  const result = useCollection('/content/events')
  const today = localDate()
  const upcoming = result.items.filter((event) => event.date >= today)
  const past = result.items.filter((event) => event.date < today).reverse()
  return <Page title="Community events" intro="Find upcoming activities and see what’s taken place in the community.">
    <section className="stack"><h2>Upcoming events</h2>
      <CollectionState result={{ ...result, items: upcoming }} empty="No upcoming events have been posted." />
      <div className="cards">{upcoming.map((item) => <Card key={item.id} item={item} fields={eventFields} />)}</div>
    </section>
    <section className="stack spacing"><h2>Past events</h2>
      {!result.loading && !result.error && past.length === 0 && <p className="empty">No past events have been posted.</p>}
      <div className="cards">{past.map((item) => <Card key={item.id} item={item} fields={eventFields} />)}</div>
    </section>
  </Page>
}

function News() {
  const result = useCollection('/content/news')
  return <Page title="News & updates" intro="Announcements from the CommunityReach team.">
    <CollectionState result={result} empty="No updates have been published yet." />
    <div className="cards">{result.items.map((item) => <Card key={item.id} item={item} />)}</div>
  </Page>
}

function MessageForm({ kind, subjects = [], selected = '', title }) {
  const [state, setState] = useState('ready')
  const [errorMessage, setErrorMessage] = useState('')
  const [method, setMethod] = useState('Email')
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    setState('sending')
    try {
      await api(`/submissions/${kind}`, { method: 'POST', body: data })
      form.reset()
      setMethod('Email')
      setState('sent')
    } catch (error) {
      setErrorMessage(error instanceof TypeError
        ? 'Couldn’t reach CommunityReach. Keep this page open and try again when the server is running.'
        : error.message)
      setState('error')
    }
  }
  const options = [...new Set([...(selected ? [selected] : []), ...subjects, 'Other / not sure'])]
  return <form className="panel form" onSubmit={submit}>
    <h2>{title}</h2>
    <p className="muted">Share only what staff need to reply. Please leave out ID numbers, medical details and financial information.</p>
    <div className="form-grid">
      <label>Name<input name="name" autoComplete="name" maxLength={160} required /></label>
      <label>Preferred contact method<select name="method" value={method} onChange={(event) => setMethod(event.target.value)}><option>Email</option><option>Phone call</option><option>WhatsApp</option></select></label>
    </div>
    <label>{method === 'Email' ? 'Email address' : 'Phone number'}<input key={method} name="contact" type={method === 'Email' ? 'email' : 'tel'} autoComplete={method === 'Email' ? 'email' : 'tel'} maxLength={160} required /></label>
    {kind === 'contact'
      ? <label>Subject<input name="subject" maxLength={160} required /></label>
      : <label>{kind === 'help' ? 'Service needed' : 'Opportunity'}<select name="subject" defaultValue={selected || 'Other / not sure'}>{options.map((option) => <option key={option}>{option}</option>)}</select></label>}
    <label>{kind === 'contact' ? 'Message' : 'Short description (optional)'}<textarea name="description" rows={4} maxLength={500} required={kind === 'contact'} /></label>
    <div><button className="button" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send to the team'}</button></div>
    {state === 'sent' && <p className="success" role="status">Your submission was received. The team can follow up using the details you provided.</p>}
    {state === 'error' && <p className="error" role="alert">{errorMessage}</p>}
  </form>
}

function Help() {
  const [query] = useSearchParams()
  const services = useCollection('/content/services')
  const selected = query.get('service')?.slice(0, 160) || ''
  return <Page title="Request support" intro="Tell us what you need and how you’d like the team to reach you.">
    <MessageForm key={selected} kind="help" title="Request help" selected={selected} subjects={services.items.map((item) => item.title)} />
  </Page>
}

function Volunteer() {
  const [query] = useSearchParams()
  const result = useCollection('/opportunities')
  const selected = query.get('opportunity')?.slice(0, 160) || ''
  return <Page title="Volunteer" intro="Give your time, share a skill, or lend a hand at a community activity.">
    <section className="stack"><h2>Available opportunities</h2>
      <CollectionState result={result} empty="There are no posted opportunities right now. You can still tell us you’re interested." />
      <div className="cards">{result.items.map((item) => <Card key={item.id} item={item} fields={opportunityFields}>
        <Link className="text-action" to={`?opportunity=${item.id}#volunteer-form`} onClick={() => requestAnimationFrame(() => document.getElementById('volunteer-form')?.scrollIntoView())}>Apply for this opportunity</Link>
      </Card>)}</div>
    </section>
    <VolunteerAccount opportunities={result.items} selected={selected} />
  </Page>
}

function Contact({ profile }) {
  return <Page title="Contact us" intro="Reach out with a question about support, volunteering or the organization.">
    <div className="contact-grid">
      <aside className="panel"><h2>Contact details</h2>
        {profile.email && <p><a href={`mailto:${profile.email}`}>{profile.email}</a></p>}
        {profile.phone && <p><a href={`tel:${profile.phone.replace(/[^+0-9]/g, '')}`}>{profile.phone}</a></p>}
        {profile.address && <p>{profile.address}</p>}
        {profile.hours && <p>{profile.hours}</p>}
        {!profile.email && !profile.phone && !profile.address && <p>Use the contact form to send a message to the team.</p>}
      </aside>
      <MessageForm kind="contact" title="Send a message" />
    </div>
  </Page>
}

const defaultFaq = [
  { id: 'help', title: 'How do I request help?', description: 'Visit Get help, choose a service or select Other / not sure, and leave a way for staff to reach you.' },
  { id: 'eligible', title: 'Who can use a service?', description: 'Check the Programs & services page for eligibility, opening hours and instructions for each service.' },
  { id: 'volunteer', title: 'Can I volunteer without choosing an opportunity?', description: 'Yes. Sign in to your volunteer account and choose General volunteer interest.' },
]

function FAQ() {
  const result = useCollection('/content/faq')
  const questions = result.items.length ? result.items : defaultFaq
  return <Page title="Frequently asked questions"><div className="faq-list">{questions.map((item) => <details key={item.id}><summary>{item.title}</summary><p className="multiline">{item.description}</p></details>)}</div></Page>
}

export default function App() {
  const [profileRevision, setProfileRevision] = useState(0)
  const profileResult = useCollection('/content/profile', profileRevision)
  const profile = profileResult.items[0] || defaultProfile
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return <>
    <a className="skip-link" href="#main-content" onClick={(event) => {
      const main = document.getElementById('main-content')
      if (!main) return
      event.preventDefault()
      main.tabIndex = -1
      main.focus()
    }}>Skip to content</a>
    <Header key={pathname} name={profile.title} />
    <Routes>
      <Route path="/" element={<Home profile={profile} />} />
      <Route path="/about" element={<Page title={`About ${profile.title}`}><p className="intro multiline">{profile.description}</p><h2>Who we support</h2><p>{profile.audience}</p><div className="actions"><Link className="button" to="/services">Explore services</Link><Link className="button secondary" to="/contact">Contact the team</Link></div></Page>} />
      <Route path="/services" element={<Services />} />
      <Route path="/events" element={<Events />} />
      <Route path="/news" element={<News />} />
      <Route path="/volunteer" element={<Volunteer />} />
      <Route path="/help" element={<Help />} />
      <Route path="/contact" element={<Contact profile={profile} />} />
      <Route path="/faq" element={<FAQ />} />
      <Route path="/admin" element={<Admin onProfileChanged={() => setProfileRevision((value) => value + 1)} />} />
      <Route path="*" element={<Page title="Page not found"><Link to="/">Return home</Link></Page>} />
    </Routes>
    <footer className="site-footer"><div className="shell footer-inner"><div><strong>{profile.title}</strong><p>{profile.audience}</p></div><nav aria-label="Footer navigation"><Link to="/contact">Contact</Link><Link to="/help">Get help</Link><Link to="/admin">Staff sign-in</Link></nav></div></footer>
  </>
}


