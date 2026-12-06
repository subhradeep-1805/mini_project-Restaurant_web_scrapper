import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChefHat, Clock3, Globe2, Leaf, Link2, LoaderCircle, MapPin, Menu, Search, Utensils, X } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';
const dateLabel = (value) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
async function request(path, options) {
  const response = await fetch(`${API}${path}`, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The request could not be completed.');
  return data;
}

function Header() {
  const [open, setOpen] = useState(false);
  return <header className="topbar"><Link to="/" className="brand" onClick={() => setOpen(false)}><span className="brand-mark"><Utensils size={18}/></span><span>table<span className="amp">&</span>tide<small>RESTAURANT INTELLIGENCE</small></span></Link><button className="mobile-toggle" aria-label="Toggle menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button><nav className={open ? 'nav open' : 'nav'}><NavLink end to="/" onClick={() => setOpen(false)}>Discover</NavLink><NavLink to="/history" onClick={() => setOpen(false)}>Saved places</NavLink><a href="/#about" onClick={() => setOpen(false)}>Our approach</a><Link className="nav-cta" to="/" onClick={() => setOpen(false)}>Start exploring <ArrowUpRight size={15}/></Link></nav></header>;
}

function Home() {
  const [url, setUrl] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault(); setError('');
    try { const parsed = new URL(url.trim()); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error(); }
    catch { setError('Add a complete website address, like https://yourfavouritebistro.com'); return; }
    setBusy(true);
    try { const data = await request('/api/scrapes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url.trim() }) }); navigate(`/place/${data.record._id}`); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <><main>
    <section className="hero"><div className="hero-copy"><p className="eyebrow"><span className="live-dot"/> A little more insight, served fresh</p><h1>Good food has<br/>a <em>story.</em></h1><p className="hero-lead">Gather the details behind a great table. Explore restaurant websites and bring menus, hours and useful links together in one considered place.</p><a href="#scrape" className="text-link">Meet your new research ritual <ArrowDown size={15}/></a></div><div className="hero-art"><div className="photo-frame"><img src="https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1100&q=85" alt="Beautifully set restaurant table"/><div className="photo-caption"><span className="caption-icon"><Leaf size={16}/></span><span>Curious about<br/><strong>what’s on the menu?</strong></span></div></div><div className="art-note">A good place<br/>to begin <span>↗</span></div><span className="art-star">✳</span></div><div className="hero-side-note">FOR THE CURIOUS DINER <span>—</span> EST. 2025</div></section>
    <section id="scrape" className="scrape-section"><div className="section-intro"><span className="section-index">01 / THE DISCOVERY</span><h2>Pull up a chair.</h2><p>Enter a restaurant’s website. We’ll find what matters and keep it close.</p></div><form className="url-form" onSubmit={submit} noValidate><label htmlFor="restaurant-url">RESTAURANT WEBSITE</label><div className="input-row"><Globe2 size={19}/><input id="restaurant-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://a-lovely-place-to-eat.com" autoComplete="url"/><button type="submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={17}/> Looking around</> : <>Explore this place <ArrowRight size={17}/></>}</button></div>{error && <p className="error-text" role="alert">{error}</p>}<p className="privacy-note"><span>✳</span> Only restaurant pages make it to the table. We’ll let you know if a site isn’t one.</p></form></section>
    <section className="how-section"><div className="how-head"><span className="section-index">A SIMPLE RECIPE</span><span className="tiny-flower">✳</span></div><div className="steps"><article><span className="step-no">01</span><Globe2/><h3>Bring the address</h3><p>Start with a restaurant, café or neighbourhood favourite’s website.</p></article><article><span className="step-no">02</span><Search/><h3>We take a look</h3><p>We gather menu clues, contact details and the useful pages around it.</p></article><article><span className="step-no">03</span><Check/><h3>Keep it close</h3><p>Your finds are saved, ready to revisit whenever you’re planning.</p></article></div></section>
    <section id="about" className="about-band"><div><span className="section-index">MADE FOR THE NEXT GREAT MEAL</span><h2>Less searching.<br/><em>More savouring.</em></h2></div><p>Table & Tide turns restaurant websites into a neat little field guide. It’s a warm, practical companion for curious diners, planners and anyone who likes to know what’s cooking.</p></section>
  </main><footer className="footer"><Link to="/" className="brand footer-brand"><span className="brand-mark"><Utensils size={17}/></span><span>table<span className="amp">&</span>tide<small>RESTAURANT INTELLIGENCE</small></span></Link><span>A thoughtful little tool for good food people.</span><Link to="/history">Your saved places <ArrowUpRight size={14}/></Link></footer></>;
}

function History() {
  const [items, setItems] = useState([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { request('/api/scrapes').then(setItems).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  return <main className="inner-page"><div className="inner-title"><span className="section-index">YOUR LITTLE FIELD GUIDE</span><h1>Saved <em>places.</em></h1><p>All the restaurant sites you’ve explored, together again.</p></div>{loading ? <div className="loading-state"><LoaderCircle className="spin"/> Gathering your places…</div> : error ? <div className="notice error-text">{error}</div> : items.length ? <div className="place-list">{items.map((item) => <Link className="place-row" to={`/place/${item._id}`} key={item._id}><span className="place-icon"><Utensils size={19}/></span><span className="place-info"><strong>{item.pageTitle}</strong><small>{new URL(item.url).hostname} · saved {dateLabel(item.scrapedDate)}</small></span><span className="place-count">{item.menuItems?.length || 0} menu clues</span><ArrowUpRight size={18}/></Link>)}</div> : <div className="empty-state"><ChefHat size={32}/><h2>Your field guide is waiting.</h2><p>Explore your first restaurant and it’ll be right here.</p><Link className="pill-button" to="/">Find a place <ArrowRight size={16}/></Link></div>}</main>;
}

function Place() {
  const { id } = useParams(); const [item, setItem] = useState(null); const [error, setError] = useState('');
  useEffect(() => { request(`/api/scrapes/${id}`).then(setItem).catch((e) => setError(e.message)); }, [id]);
  if (error) return <main className="inner-page"><div className="notice error-text">{error} <Link to="/history">Back to saved places</Link></div></main>;
  if (!item) return <main className="inner-page loading-state"><LoaderCircle className="spin"/> Setting the table…</main>;
  let host = ''; try { host = new URL(item.url).hostname; } catch { host = item.url; }
  return <main className="inner-page"><Link to="/history" className="back-link">← All saved places</Link><div className="detail-head"><span className="section-index">A PLACE TO REMEMBER · {dateLabel(item.scrapedDate)}</span><h1>{item.pageTitle}</h1><a className="source-link" href={item.url} target="_blank" rel="noreferrer">{host} <ArrowUpRight size={15}/></a>{item.description && <p>{item.description}</p>}</div><div className="detail-grid"><section className="detail-card"><span className="section-index">ON THE MENU</span><h2>Things to <em>try.</em></h2>{item.menuItems?.length ? <ul className="menu-list">{item.menuItems.map((x, i) => <li key={`${i}-${x}`}><span>✳</span>{x}</li>)}</ul> : <p className="muted">No menu text was easy to read on this page.</p>}</section><section className="detail-card contact-card"><span className="section-index">GOOD TO KNOW</span><h2>The <em>details.</em></h2>{item.phone && <p><Clock3 size={16}/>{item.phone}</p>}{item.email && <p><ArrowUpRight size={16}/>{item.email}</p>}<p><Globe2 size={16}/><a href={item.url} target="_blank" rel="noreferrer">Visit restaurant website</a></p><p><Link2 size={16}/>{item.links?.length || 0} useful links collected</p></section></div><section className="link-card"><div><span className="section-index">AROUND THE WEBSITE</span><h2>Follow the <em>breadcrumbs.</em></h2></div><div className="collected-links">{(item.links || []).slice(0, 12).map((link, i) => <a key={`${i}-${link.url}`} href={link.url} target="_blank" rel="noreferrer"><span>{link.text}</span><ArrowUpRight size={15}/></a>)}</div></section></main>;
}

export default function App() { return <div className="app-shell"><Header/><Routes><Route path="/" element={<Home/>}/><Route path="/history" element={<History/>}/><Route path="/place/:id" element={<Place/>}/><Route path="*" element={<Home/>}/></Routes></div>; }
