import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Search, Moon, Sun, Menu, X, MapPin, Calendar, PackageSearch, Plus, ShieldCheck, LogOut, Upload, ChevronRight, Bell, LayoutDashboard, ScanSearch } from 'lucide-react';
import api, { API_URL } from './services/api';
import './App.css';

const categories = ['Electronics', 'Bags', 'Books', 'ID Cards', 'Keys', 'Clothing', 'Jewelry', 'Other'];

function readAuth() {
  try { return JSON.parse(localStorage.getItem('findit_auth')) || { user: null, token: null }; }
  catch { return { user: null, token: null }; }
}

function Shell({ children, auth, logout }) {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(localStorage.getItem('findit_theme') === 'dark');
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('findit_theme', dark ? 'dark' : 'light');
  }, [dark]);
  return <div className="app-shell">
    <nav className="navbar">
      <Link className="brand" to="/"><span className="brand-mark"><PackageSearch size={20}/></span> FindIt</Link>
      <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Toggle menu">{open ? <X/> : <Menu/>}</button>
      <div className={`nav-links ${open ? 'open' : ''}`}>
        {auth.user?.role === 'admin' ? <>
          <NavLink end to="/admin" onClick={() => setOpen(false)}>Dashboard</NavLink>
          <NavLink to="/admin/problems" onClick={() => setOpen(false)}>Problems</NavLink>
          <NavLink to="/smart-match" onClick={() => setOpen(false)}>Smart Matching</NavLink>
          <NavLink to="/admin/claims" onClick={() => setOpen(false)}>Claims & Verification</NavLink>
          <NavLink to="/notifications" onClick={() => setOpen(false)}>Notifications</NavLink>
          <NavLink to="/admin/statistics" onClick={() => setOpen(false)}>Statistics</NavLink>
          <button className="icon-button" onClick={logout} title="Log out"><LogOut size={17}/></button>
        </> : auth.user ? <>
          <Link to="/browse" onClick={() => setOpen(false)}>Browse items</Link>
          <Link to="/report/lost" onClick={() => setOpen(false)}>Report lost</Link>
          <Link to="/report/found" onClick={() => setOpen(false)}>Report found</Link>
          <Link to="/smart-match" onClick={() => setOpen(false)}>Smart Match</Link>
          <Link to="/claims" onClick={() => setOpen(false)}>My claims</Link>
          <Link to="/notifications" onClick={() => setOpen(false)}><Bell size={16}/></Link>
          <Link to="/dashboard" onClick={() => setOpen(false)}>Dashboard</Link>
          <button className="icon-button" onClick={logout} title="Log out"><LogOut size={17}/></button>
        </> : <>
          <Link to="/browse" onClick={() => setOpen(false)}>Browse items</Link>
          <Link className="nav-login" to="/login" onClick={() => setOpen(false)}>Sign in</Link>
        </>}
        <button className="icon-button" onClick={() => setDark(!dark)} title="Toggle theme">{dark ? <Sun size={17}/> : <Moon size={17}/>}</button>
      </div>
    </nav>
    <main>{children}</main>
    <footer className="footer"><Link className="brand" to="/"><span className="brand-mark"><PackageSearch size={19}/></span> FindIt</Link><p>Helping communities reunite people with their belongings.</p><span>Smart Lost & Found Portal</span></footer>
  </div>;
}

function ItemCard({ item }) {
  const image = item.imageUrl ? `${API_URL.replace('/api', '')}${item.imageUrl}` : '';
  return <Link className="item-card" to={`/items/${item._id}`}>
    <div className={`item-image ${image ? '' : 'placeholder'}`}>{image ? <img src={image} alt={item.title}/> : <PackageSearch size={38}/>}<span className={`type-badge ${item.type.toLowerCase()}`}>{item.type}</span></div>
    <div className="item-card-body"><span className="category">{item.category}</span><h3>{item.title}</h3><p><MapPin size={14}/> {item.location}</p><p><Calendar size={14}/> {new Date(item.date).toLocaleDateString()}</p></div>
  </Link>;
}

function EmptyState({ title, text, to, action }) {
  return <div className="empty-state"><PackageSearch size={38}/><h3>{title}</h3><p>{text}</p>{to && <Link className="button primary" to={to}>{action}</Link>}</div>;
}

function Home() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  useEffect(() => { api.get('/items', { params: { limit: 6 } }).then(r => setItems(r.data.items)).catch(() => setItems([])); }, []);
  return <>
    <section className="hero-section">
      <div className="hero-copy"><span className="eyebrow"><ShieldCheck size={16}/> AI-powered recovery</span><h1>Lost something?<br/><span>Let's find it.</span></h1><p>Report, search, and match lost belongings across your campus or community with explainable smart suggestions.</p>
        <form className="hero-search" onSubmit={e => { e.preventDefault(); navigate(`/browse?search=${encodeURIComponent(search)}`); }}><Search size={20}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search for a lost item..." aria-label="Search"/><button>Search</button></form>
        <div className="hero-actions"><Link className="button primary" to="/report/lost"><Plus size={18}/> Report lost</Link><Link className="button secondary" to="/report/found">Report found</Link></div>
      </div>
      <div className="hero-visual"><div className="orb orb-one"/><div className="orb orb-two"/><div className="visual-card"><span className="match-icon"><ShieldCheck/></span><div><small>Match found</small><strong>Smart similarity</strong></div></div><div className="visual-device"><PackageSearch size={56}/><strong>Lost & found item</strong><span><MapPin size={14}/> Central Library</span></div></div>
    </section>
    <section className="section"><div className="section-heading"><div><span className="eyebrow">Latest activity</span><h2>Recently reported</h2></div><Link to="/browse">View all <ChevronRight size={16}/></Link></div>{items.length ? <div className="item-grid">{items.map(item => <ItemCard key={item._id} item={item}/>)}</div> : <EmptyState title="No reports yet" text="Be the first to report an item." to="/report/lost" action="Report an item"/>}</section>
    <section className="how-section"><div className="section-heading centered"><div><span className="eyebrow">Simple and effective</span><h2>How FindIt works</h2></div></div><div className="steps"><article><span>1</span><h3>Report the item</h3><p>Add details, location, date, and an optional photo.</p></article><article><span>2</span><h3>Smart matching</h3><p>Our engine compares reports using an explainable score.</p></article><article><span>3</span><h3>Verify and recover</h3><p>Submit a claim and let the owner or admin verify it.</p></article></div></section>
  </>;
}

function AuthPage({ mode, onLogin }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const submit = async e => {
    e.preventDefault(); setError('');
    if (mode === 'register' && form.password !== form.confirm) return setError('Passwords do not match');
    setLoading(true);
    try {
      const r = await api.post(`/auth/${mode}`, mode === 'register' ? { name: form.name, email: form.email, password: form.password } : { email: form.email, password: form.password });
      onLogin({ token: r.data.token, user: r.data.user }); navigate(r.data.user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (e) { setError(e.response?.data?.message || 'Unable to continue'); }
    finally { setLoading(false); }
  };
  return <section className="auth-layout"><div className="auth-card"><Link className="brand" to="/"><span className="brand-mark"><PackageSearch size={20}/></span> FindIt</Link><h1>{mode === 'login' ? 'Welcome back' : 'Create account'}</h1><p>{mode === 'login' ? 'Sign in to manage reports and claims.' : 'Join your lost and found community.'}</p>{error && <div className="alert error">{error}</div>}
    <form onSubmit={submit}>{mode === 'register' && <label>Full name<input required value={form.name} onChange={e => setForm({...form, name: e.target.value})}/></label>}<label>Email address<input required type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})}/></label><label>Password<input required type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})}/></label>{mode === 'register' && <label>Confirm password<input required type="password" value={form.confirm} onChange={e => setForm({...form, confirm: e.target.value})}/></label>}<button className="button primary full" disabled={loading}>{loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}</button></form>
    <div className="auth-switch">{mode === 'login' ? 'New to FindIt?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create account' : 'Sign in'}</Link></div>
  </div></section>;
}

function Browse() {
  const params = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState({ search: params.get('search') || '', type: '', category: '', location: '', page: 1 });
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1 } });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => api.get('/items', { params: { ...query, limit: 12 } }).then(r => setData(r.data)).catch(() => setData({ items: [], pagination: { page: 1, pages: 1 } })).finally(() => setLoading(false)), 300);
    return () => clearTimeout(timer);
  }, [query]);
  return <section className="page section"><div className="page-heading"><div><span className="eyebrow">Explore reports</span><h1>Browse items</h1></div></div>
    <div className="browse-toolbar"><div className="search-field"><Search size={18}/><input value={query.search} onChange={e => setQuery({...query, search: e.target.value, page: 1})} placeholder="Search title or description"/></div><select value={query.type} onChange={e => setQuery({...query, type: e.target.value, page: 1})}><option value="">All types</option><option>Lost</option><option>Found</option></select><select value={query.category} onChange={e => setQuery({...query, category: e.target.value, page: 1})}><option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select><input value={query.location} onChange={e => setQuery({...query, location: e.target.value, page: 1})} placeholder="Location"/></div>
    {loading ? <div className="item-grid">{[1,2,3].map(i => <div className="skeleton-card" key={i}/>)}</div> : data.items.length ? <><div className="item-grid">{data.items.map(item => <ItemCard key={item._id} item={item}/>)}</div><div className="pagination">{[...Array(data.pagination.pages)].slice(0,10).map((_, i) => <button key={i} className={query.page === i+1 ? 'active' : ''} onClick={() => setQuery({...query, page: i+1})}>{i+1}</button>)}</div></> : <EmptyState title="No matching items" text="Try changing your search or filters."/>}
  </section>;
}

function ReportPage({ type, auth }) {
  const navigate = useNavigate();
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggested, setSuggested] = useState('');
  const [form, setForm] = useState({ title: '', description: '', category: '', location: '', date: '', contactDetails: '' });
  if (!auth.user) return <Navigate to="/login" replace />;
  const describe = value => {
    setForm({...form, description: value});
    const text = value.toLowerCase();
    if (/phone|laptop|watch|charger|headphone|camera/.test(text)) setSuggested('Electronics');
    else if (/bag|backpack|purse|wallet/.test(text)) setSuggested('Bags');
    else if (/book|notebook/.test(text)) setSuggested('Books');
  };
  const submit = async e => {
    e.preventDefault(); setLoading(true); setError('');
    const fd = new FormData();
    Object.entries(form).forEach(([key, value]) => fd.append(key, value));
    fd.append('type', type);
    const image = e.currentTarget.elements.image.files[0];
    if (image) fd.append('image', image);
    try { const r = await api.post('/items', fd, { headers: {'Content-Type': 'multipart/form-data'} }); navigate(`/items/${r.data.item._id}`); }
    catch (e) { setError(e.response?.data?.message || 'Unable to create report'); }
    finally { setLoading(false); }
  };
  return <section className="page form-page"><div className="form-card wide"><span className="eyebrow">{type} item</span><h1>Report {type === 'Lost' ? 'a lost' : 'a found'} item</h1><p className="muted">Provide accurate details to improve matching quality.</p>{error && <div className="alert error">{error}</div>}
    <form onSubmit={submit}><div className="form-grid"><label>Item name<input required value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Black laptop bag"/></label>
      <label>Category<select required value={form.category} onChange={e => setForm({...form, category: e.target.value})}><option value="">Select category</option>{categories.map(c => <option key={c}>{c}</option>)}</select>{suggested && !form.category && <small className="suggestion">Suggested: <button type="button" onClick={() => setForm({...form, category: suggested})}>{suggested}</button></small>}</label>
      <label className="span-two">Description<textarea required rows="5" value={form.description} onChange={e => describe(e.target.value)} placeholder="Include color, brand, and distinguishing features."/></label>
      <label>Location<input required value={form.location} onChange={e => setForm({...form, location: e.target.value})} placeholder="Building or area"/></label>
      <label>Date {type === 'Lost' ? 'lost' : 'found'}<input required type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})}/></label>
      {type === 'Lost' && <label className="span-two">Private contact details <span className="muted">(not shown publicly)</span><input value={form.contactDetails} onChange={e => setForm({...form, contactDetails: e.target.value})} placeholder="Phone or alternate email"/></label>}
      <label className="span-two upload-box">{preview ? <img src={preview} alt="Upload preview"/> : <><Upload/><strong>Upload an image</strong><span>JPG, PNG or WebP up to 5 MB</span></>}<input name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const file=e.target.files[0]; setPreview(file ? URL.createObjectURL(file) : ''); }}/></label>
    </div><button className="button primary full" disabled={loading}>{loading ? 'Submitting...' : `Submit ${type.toLowerCase()} report`}</button></form>
  </div></section>;
}

function ItemDetails({ auth }) {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [matches, setMatches] = useState([]);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    api.get(`/items/${id}`).then(r => setItem(r.data.item)).catch(() => setItem(null));
    if (auth.token) api.get(`/items/${id}/matches`).then(r => setMatches(r.data.matches)).catch(() => setMatches([]));
  }, [id, auth.token]);
  const claim = async e => {
    e.preventDefault(); setNotice('');
    try { await api.post('/claims', { itemId: id, message }); setNotice('Your claim was submitted for review.'); setMessage(''); }
    catch (e) { setNotice(e.response?.data?.message || 'Unable to submit claim'); }
  };
  if (!item) return <section className="page"><EmptyState title="Item not found" text="It may have been removed or is unavailable."/></section>;
  const image = item.imageUrl ? `${API_URL.replace('/api', '')}${item.imageUrl}` : '';
  return <section className="page detail-layout"><div className="detail-main"><div className={`detail-image ${image ? '' : 'placeholder'}`}>{image ? <img src={image} alt={item.title}/> : <PackageSearch size={80}/>}</div><div className="detail-card"><span className={`type-badge ${item.type.toLowerCase()}`}>{item.type}</span><h1>{item.title}</h1><div className="detail-meta"><span><MapPin size={16}/> {item.location}</span><span><Calendar size={16}/> {new Date(item.date).toLocaleDateString()}</span><span>{item.category}</span></div><h3>Description</h3><p>{item.description}</p><div className="status-row">Status <strong>{item.status}</strong></div></div></div>
    <aside className="detail-side"><h2>{item.type === 'Found' ? 'Claim this item' : 'Found this item?'}</h2>{!auth.user ? <Link className="button primary full" to="/login">Sign in to continue</Link> : item.type === 'Found' ? <form onSubmit={claim}><label>Ownership details<textarea required rows="5" value={message} onChange={e => setMessage(e.target.value)} placeholder="Describe a unique feature or when you lost it."/></label><button className="button primary full">Submit claim</button>{notice && <div className="alert">{notice}</div>}</form> : <p>This is a lost report. You can use the smart matches below to see possible found items.</p>}
    <h3>Possible matches</h3>{matches.length ? matches.slice(0,5).map(match => <Link className="match-row" key={match.item._id} to={`/items/${match.item._id}`}><div><strong>{match.item.title}</strong><small>{match.reasons.join(' · ')}</small></div><span>{match.score}%</span></Link>) : <p className="muted">No suggestions available yet.</p>}</aside>
  </section>;
}

function Dashboard({ auth }) {
  const [reports, setReports] = useState([]);
  const [claims, setClaims] = useState([]);
  const [notifications, setNotifications] = useState([]);
  useEffect(() => {
    api.get('/items', { params: { limit: 100 } }).then(r => setReports(r.data.items.filter(i => i.owner?._id === auth.user?.id || i.owner?.toString() === auth.user?.id))).catch(() => {});
    api.get('/claims/my').then(r => setClaims(r.data.claims)).catch(() => {});
    api.get('/notifications').then(r => setNotifications(r.data.notifications)).catch(() => {});
  }, [auth.user]);
  if (!auth.user) return <Navigate to="/login" replace />;
  const lost = reports.filter(i => i.type === 'Lost').length;
  const found = reports.filter(i => i.type === 'Found').length;
  return <section className="page"><div className="page-heading"><div><span className="eyebrow">Welcome back</span><h1>{auth.user.name}</h1></div><Link className="button primary" to="/report/lost"><Plus size={17}/> New report</Link></div>
    <div className="stats-grid"><article><span><PackageSearch/></span><div><small>Lost reports</small><strong>{lost}</strong></div></article><article><span><ShieldCheck/></span><div><small>Found reports</small><strong>{found}</strong></div></article><article><span><LayoutDashboard/></span><div><small>Pending claims</small><strong>{claims.filter(c => c.status === 'Pending').length}</strong></div></article><article><span><Bell/></span><div><small>Notifications</small><strong>{notifications.filter(n => !n.isRead).length}</strong></div></article></div>
    <div className="dashboard-grid"><section><h2>My reports</h2>{reports.length ? reports.map(i => <ItemCard key={i._id} item={i}/>) : <EmptyState title="No reports" text="Create your first lost or found report." to="/report/lost" action="Create report"/>}</section><section><h2>My claims</h2>{claims.length ? claims.map(c => <div className="list-row" key={c._id}><div><strong>{c.itemId?.title || 'Item'}</strong><small>{new Date(c.createdAt).toLocaleDateString()}</small></div><span className={`status ${c.status.toLowerCase()}`}>{c.status}</span></div>) : <EmptyState title="No claims" text="You have not submitted an ownership claim."/>}</section></div>
  </section>;
}

function SmartMatch({ auth }) {
  const [preview, setPreview] = useState('');
  const [category, setCategory] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [matches, setMatches] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [comparedCount, setComparedCount] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  if (!auth.user) return <Navigate to="/login" replace />;

  const analyse = async e => {
    e.preventDefault();
    const file = e.currentTarget.elements.image.files[0];
    if (!file) return setError('Please select an image.');
    setLoading(true); setError(''); setAnalysis(null); setMatches([]); setWarnings([]); setComparedCount(0);
    const fd = new FormData();
    fd.append('image', file);
    if (category) fd.append('category', category);
    try {
      const r = await api.post('/smart-match/analyse', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setAnalysis(r.data.analysis);
      setMatches(r.data.matches);
      setWarnings(r.data.warnings || []);
      setComparedCount(r.data.comparedCount || 0);
    } catch (e) {
      setError(e.response?.data?.message || 'Image analysis could not be completed.');
    } finally { setLoading(false); }
  };

  return <section className="page"><div className="page-heading"><div><span className="eyebrow">AI-powered matching</span><h1>Smart Match</h1></div></div>
    <div className="form-card smart-upload"><form onSubmit={analyse}>
      <label>Category filter (optional)<select value={category} onChange={e => {
        setCategory(e.target.value); setAnalysis(null); setMatches([]); setWarnings([]); setComparedCount(0);
      }}><option value="">All categories</option>{categories.map(itemCategory => <option key={itemCategory}>{itemCategory}</option>)}</select></label>
      <label className="upload-box">{preview ? <img src={preview} alt="Uploaded lost item preview"/> : <><ScanSearch/><strong>Upload a lost item image</strong><span>Required · JPG, PNG or WebP up to 5 MB</span></>}
        <input required name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
          const file = e.target.files[0];
          setPreview(file ? URL.createObjectURL(file) : '');
          setAnalysis(null); setMatches([]); setWarnings([]); setComparedCount(0); setError('');
        }}/>
      </label>
      {error && <div className="alert error" role="alert">{error}</div>}
      <button className="button primary full" disabled={loading}>{loading ? 'Analysing image...' : 'Analyse Image'}</button>
    </form></div>
    {analysis && <div className="form-card analysis-card"><h2>Local CLIP analysis</h2><p>Generated a genuine {analysis.vectorDimensions}-dimension embedding with <strong>{analysis.model}</strong> on the backend CPU.</p><p>Compared {comparedCount} eligible active Found-item photos{analysis.categoryFilter ? ` in ${analysis.categoryFilter}` : ''}. CLIP cosine is the primary visual score; approximate pixel colours and photo composition are supplemental.</p><p className="muted">Dominant photo colours can reflect background and lighting. Suggestions do not verify ownership.</p></div>}
    {loading && <div className="empty-state" role="status"><ScanSearch/><h3>Analysing the image</h3><p>Generating a CLIP embedding and comparing active Found-item photos.</p></div>}
    {warnings.length > 0 && <div className="alert match-warnings"><strong>Some reports were skipped:</strong><ul>{warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}</ul></div>}
    {analysis && matches.length === 0 && !loading && <div className="empty-state"><h3>No suitable visual matches found</h3><p>{comparedCount ? `No photo reached the ${analysis.minimumClipSimilarity}% CLIP similarity threshold. Try another image or remove the category filter.` : warnings.length ? 'The available Found-item photos could not be analyzed. Review the skipped-report details above.' : 'There are no active Found-item photos in this category to compare yet.'}</p></div>}
    {matches.length > 0 && <><h2 className="smart-results-heading">Ranked visual matches</h2><div className="item-grid">{matches.map(match => {
      const image = match.item.imageUrl ? `${API_URL.replace('/api', '')}${match.item.imageUrl}` : '';
      const ownerId = match.item.owner?._id || match.item.owner;
      const userId = auth.user.id || auth.user._id;
      const canClaim = match.item.status === 'Active' && String(ownerId) !== String(userId);
      return <article className="item-card smart-match-card" key={match.item._id}>
        <div className={`item-image ${image ? '' : 'placeholder'}`}>{image ? <img src={image} alt={match.item.title || 'Found item'}/> : <PackageSearch/>}</div>
        <div className="item-card-body">
          <span className="category">{match.item.category}</span>
          <h3>{match.item.title || 'Found item report'}</h3>
          <div className="score-row"><strong>{match.visualSimilarity}% visual match</strong><span>{match.clipSimilarity}% CLIP</span></div>
          <ul className="match-reasons">{match.matchingCharacteristics.map((reason, index) => <li key={`${index}-${reason}`}>{reason}</li>)}</ul>
          <p className="muted smart-colour-note">Photo-colour estimates are approximate.</p>
          <div className="smart-result-actions">
            <Link className="button secondary full" to={`/items/${match.item._id}`}>View Details</Link>
            {canClaim && <Link className="button primary full" to={`/items/${match.item._id}`}>Submit Claim</Link>}
          </div>
        </div>
      </article>;
    })}</div></>}
  </section>;
}

function NotificationsPage({ auth }) {
  const [notifications, setNotifications] = useState([]);
  useEffect(() => { if (auth.user) api.get('/notifications').then(r => setNotifications(r.data.notifications)).catch(() => {}); }, [auth.user]);
  if (!auth.user) return <Navigate to="/login" replace />;
  const read = async id => {
    await api.patch(`/notifications/${id}/read`);
    setNotifications(notifications.map(n => n._id === id ? { ...n, isRead: true } : n));
  };
  return <section className="page"><div className="page-heading"><div><span className="eyebrow">Updates</span><h1>Notifications</h1></div></div>{notifications.length ? notifications.map(n => <div className={`list-row ${n.isRead ? '' : 'unread'}`} key={n._id}><div><strong>{n.title}</strong><p>{n.message}</p><small>{new Date(n.createdAt).toLocaleString()}</small></div>{!n.isRead && <button className="button secondary" onClick={() => read(n._id)}>Mark read</button>}</div>) : <EmptyState title="No notifications" text="You have no updates yet."/>}</section>;
}

function AdminDashboard({ auth }) {
  const [stats, setStats] = useState({});
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/dashboard').then(r => setStats(r.data.stats)).catch(e => setError(e.response?.data?.message || 'Unable to load dashboard data')); }, []);
  if (!auth.user) return <Navigate to="/login" replace />;
  if (auth.user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const cards = [
    ['Problems', '/admin/problems', 'Review current and rectified reports'],
    ['Smart Matching', '/smart-match', 'Analyze images and inspect suggestions'],
    ['Claims & Verification', '/admin/claims', 'Verify ownership and approve claims'],
    ['Notifications', '/notifications', 'Review claim and recovery updates']
  ];
  return <section className="page"><div className="page-heading"><div><span className="eyebrow">Admin workspace</span><h1>Dashboard</h1></div></div>
    {error && <div className="alert error">{error}</div>}
    <div className="stats-grid admin-stats">{[
      ['Current Problems', stats.currentProblems], ['Current Lost', stats.currentLost], ['Current Found', stats.currentFound],
      ['Rectified Problems', stats.rectifiedProblems], ['Rectified Lost', stats.rectifiedLost], ['Rectified Found', stats.rectifiedFound],
      ['Total Returned Items', stats.returned]
    ].map(([label, value]) => <article key={label}><span><ShieldCheck/></span><div><small>{label}</small><strong>{value ?? 0}</strong></div></article>)}</div>
    <div className="admin-home-links">{cards.map(([label, to, description]) => <Link className="admin-home-card" key={label} to={to}><span><LayoutDashboard/></span><div><strong>{label}</strong><small>{description}</small></div><ChevronRight/></Link>)}</div>
  </section>;
}

function AdminBarChart({ title, rows }) {
  const maximum = Math.max(0, ...rows.map(row => row.value));
  return <section className="admin-section statistics-chart">
    <h2>{title}</h2>
    <div className="statistics-chart-rows">
      {rows.map(row => <div className="statistics-chart-row" key={row.label}>
        <div className="statistics-chart-label"><span>{row.label}</span><strong>{row.value}</strong></div>
        <div className="statistics-chart-track" role="img" aria-label={`${row.label}: ${row.value}`}>
          <span className={`statistics-chart-bar ${row.tone}`} style={{ width: maximum ? `${row.value / maximum * 100}%` : '0%' }}/>
        </div>
      </div>)}
    </div>
  </section>;
}

function AdminStatistics({ auth }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/admin/dashboard')
      .then(response => setStats(response.data.stats))
      .catch(e => setError(e.response?.data?.message || 'Unable to load statistics'));
  }, []);

  if (!auth.user) return <Navigate to="/login" replace />;
  if (auth.user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  return <section className="page">
    <div className="page-heading"><div><span className="eyebrow">Admin workspace</span><h1>Statistics</h1></div></div>
    {error && <div className="alert error" role="alert">{error}</div>}
    {!stats && !error && <p className="muted" role="status">Loading MongoDB statistics…</p>}
    {stats && <>
      <div className="statistics-returned">
        <span><ShieldCheck/></span><div><small>Total Returned Items</small><strong>{stats.returned ?? 0}</strong></div>
      </div>
      <div className="admin-statistics-charts">
        <AdminBarChart title="Current vs Rectified Problems" rows={[
          { label: 'Current Problems', value: stats.currentProblems ?? 0, tone: 'current' },
          { label: 'Rectified Problems', value: stats.rectifiedProblems ?? 0, tone: 'rectified' }
        ]}/>
        <AdminBarChart title="Lost vs Found by Case Status" rows={[
          { label: 'Current Lost', value: stats.currentLost ?? 0, tone: 'lost' },
          { label: 'Current Found', value: stats.currentFound ?? 0, tone: 'found' },
          { label: 'Rectified Lost', value: stats.rectifiedLost ?? 0, tone: 'rectified' },
          { label: 'Rectified Found', value: stats.rectifiedFound ?? 0, tone: 'current' }
        ]}/>
        <AdminBarChart title="Claims by Status" rows={[
          { label: 'Pending Claims', value: stats.pendingClaims ?? 0, tone: 'pending' },
          { label: 'Approved Claims', value: stats.approvedClaims ?? 0, tone: 'approved' },
          { label: 'Rejected Claims', value: stats.rejectedClaims ?? 0, tone: 'rejected' }
        ]}/>
      </div>
    </>}
  </section>;
}

function AdminClaims({ auth }) {
  const [data, setData] = useState({ stats: {}, activity: [] });
  const [claims, setClaims] = useState([]);
  const [returns, setReturns] = useState([]);
  const [filter, setFilter] = useState('All');
  const [reviewMessage, setReviewMessage] = useState('');
  useEffect(() => {
    api.get('/admin/dashboard').then(r => setData(r.data)).catch(() => {});
    api.get('/admin/claims').then(r => setClaims(r.data.claims)).catch(() => {});
    api.get('/admin/returns').then(r => setReturns(r.data.returns)).catch(() => {});
  }, []);
  if (!auth.user) return <Navigate to="/login" replace />;
  if (auth.user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  const review = async (id, status) => {
    setReviewMessage('');
    try {
      const body = { status };
      if (status === 'Rejected') body.rejectionReason = window.prompt('Enter the rejection reason:') || '';
      if (status === 'Rejected' && !body.rejectionReason.trim()) return setReviewMessage('A rejection reason is required.');
      await api.patch(`/admin/claims/${id}`, body);
      setClaims(claims.map(c => c._id === id ? {...c, status, rejectionReason: body.rejectionReason || ''} : c));
    } catch (e) { setReviewMessage(e.response?.data?.message || 'Unable to update the claim.'); }
  };
  const s = data.stats;
  return <section className="page"><div className="page-heading"><div><span className="eyebrow">Administration</span><h1>Recovery & Return Management</h1></div></div>{reviewMessage && <div className="alert error">{reviewMessage}</div>}<div className="stats-grid admin-stats">{[['Users',s.users],['Lost reports',s.lost],['Found reports',s.found],['Active reports',s.active],['Pending claims',s.pendingClaims],['Under verification',s.verificationClaims],['Approved claims',s.approvedClaims],['Rejected claims',s.rejectedClaims],['Returned items',s.returned]].map(([label,value]) => <article key={label}><span><ShieldCheck/></span><div><small>{label}</small><strong>{value ?? 0}</strong></div></article>)}</div>
    <section className="admin-section"><div className="section-heading"><h2>Claim reviews</h2><select value={filter} onChange={e => setFilter(e.target.value)}><option>All</option><option>Pending</option><option>Under Verification</option><option>Approved</option><option>Rejected</option><option>Completed</option></select></div>{claims.filter(c => filter === 'All' || c.status === filter).map(c => <div className="admin-row" key={c._id}><div><strong>{c.claimantId?.name || c.claimantName}</strong><p>{c.message}</p><small>{c.itemId?.title}</small>{c.identifyingDetails && <p>Identifying details: {c.identifyingDetails}</p>}{c.rejectionReason && <p>Reason: {c.rejectionReason}</p>}</div><div>{c.status === 'Pending' && <><button className="button secondary" onClick={() => review(c._id, 'Under Verification')}>Verify</button><button className="button approve" onClick={() => review(c._id, 'Approved')}>Approve</button><button className="button reject" onClick={() => review(c._id, 'Rejected')}>Reject</button></>}{c.status === 'Under Verification' && <><button className="button approve" onClick={() => review(c._id, 'Approved')}>Approve</button><button className="button reject" onClick={() => review(c._id, 'Rejected')}>Reject</button></>}{c.status === 'Approved' && <Link className="button primary" to="/admin/problems">Close from Problems</Link>}<span className={`status ${c.status.toLowerCase().replace(' ', '-')}`}>{c.status}</span></div></div>)}</section>
    <section className="admin-section return-history"><h2>Return history</h2>{returns.map(r => <div className="list-row" key={r._id}><div><strong>{r.itemId?.title}</strong><small>{r.claimantId?.name} · {new Date(r.handoverDate).toLocaleString()}</small><p>Admin: {r.adminId?.name}</p></div><span className="status approved">Returned</span></div>)}</section>
  </section>;
}

function AdminProblems({ auth }) {
  const [tab, setTab] = useState('Current');
  const [currentItems, setCurrentItems] = useState([]);
  const [rectifiedItems, setRectifiedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [details, setDetails] = useState(null);
  const [returns, setReturns] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [closeItem, setCloseItem] = useState(null);
  const [claimId, setClaimId] = useState('');
  const [loadingClaimDetails, setLoadingClaimDetails] = useState(false);
  const [handoverDate, setHandoverDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const items = tab === 'Current' ? currentItems : rectifiedItems;

  const loadProblems = useCallback(async () => {
    try {
      const endpoint = tab === 'Current' ? '/admin/problems/current' : '/admin/problems/rectified';
      const response = await api.get(endpoint, { params: { search, type, status } });
      if (tab === 'Current') setCurrentItems(response.data.items);
      else setRectifiedItems(response.data.items);
      if (tab === 'Rectified') {
        const history = await api.get('/admin/returns');
        setReturns(history.data.returns);
      }
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load problems.');
    } finally { setLoading(false); }
  }, [tab, search, type, status]);
  const refreshBothProblemLists = async () => {
    const currentParams = { search, type, status: ['Active', 'Claim Pending', 'Under Verification'].includes(status) ? status : '' };
    const rectifiedParams = { search, type, status: status === 'Returned' ? status : '' };
    try {
      const [currentResponse, rectifiedResponse, historyResponse] = await Promise.all([
        api.get('/admin/problems/current', { params: currentParams }),
        api.get('/admin/problems/rectified', { params: rectifiedParams }),
        api.get('/admin/returns')
      ]);
      setCurrentItems(currentResponse.data.items);
      setRectifiedItems(rectifiedResponse.data.items);
      setReturns(historyResponse.data.returns);
    } catch (e) {
      setError(e.response?.data?.message || 'Case closed, but problem lists could not be refreshed.');
    } finally { setLoading(false); }
  };
  useEffect(() => {
    if (auth.user?.role !== 'admin') return;
    let active = true;
    Promise.resolve().then(() => active && loadProblems());
    return () => { active = false; };
  }, [auth.user?.role, loadProblems]);
  if (!auth.user) return <Navigate to="/login" replace />;
  if (auth.user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  const showCloseModal = async item => {
    setError('');
    setCloseItem(item);
    setClaimId('');
    setLoadingClaimDetails(true);
    setHandoverDate(new Date().toISOString().slice(0, 16));
    setResolutionNotes('');
    setConfirmed(false);
    try {
      const response = await api.get(`/admin/problems/${item._id}`);
      const claims = response.data.claims || [];
      setCloseItem({ ...response.data.item, claims });
      const approved = claims.find(claim => claim.status === 'Approved' && claim.reviewedBy);
      if (approved) setClaimId(approved._id);
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to load problem details.');
    } finally {
      setLoadingClaimDetails(false);
    }
  };
  const showDetails = async item => {
    setError('');
    try {
      const response = await api.get(`/admin/problems/${item._id}`);
      setDetails({ ...response.data.item, claims: response.data.claims || [] });
    } catch (e) { setError(e.response?.data?.message || 'Unable to load problem details.'); }
  };
  const closeCase = async e => {
    e.preventDefault();
    if (!confirmed) return setError('Confirm that the item physically reached its rightful owner.');
    if (!claimId) return setError('Choose a reviewed, approved claim before closing this case.');
    setSaving(true);
    setError('');
    try {
      await api.post(`/admin/problems/${closeItem._id}/close`, {
        approvedClaimId: claimId,
        handoverDate: new Date(handoverDate).toISOString(),
        resolutionNotes,
        confirmed: true
      });
      setNotice(`${closeItem.title} was closed and moved to Rectified Problems.`);
      setCloseItem(null);
      setLoading(true);
      await refreshBothProblemLists();
    } catch (e) {
      setError(e.response?.data?.message || 'Unable to close this case.');
    } finally { setSaving(false); }
  };
  const imageUrl = item => item.imageUrl ? `${API_URL.replace('/api', '')}${item.imageUrl}` : '';
  const approvedClaims = closeItem?.claims?.filter(claim => claim.status === 'Approved' && claim.reviewedBy) || [];
  const visibleClaims = (details?.claims || closeItem?.claims || []).filter(claim => ['Pending', 'Under Verification', 'Approved', 'Completed'].includes(claim.status));
  return <section className="page">
    <div className="page-heading"><div><span className="eyebrow">Admin case management</span><h1>Problems</h1></div><Link className="button secondary" to="/admin">Dashboard</Link></div>
    {notice && <div className="alert success">{notice}<button className="dismiss-notice" onClick={() => setNotice('')}>Dismiss</button></div>}
    {error && <div className="alert error">{error}</div>}
    <div className="problem-tabs" role="tablist">
      {['Current', 'Rectified'].map(name => <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => { setError(''); setLoading(true); setStatus(''); setTab(name); setNotice(''); }}>{name} Problems</button>)}
    </div>
    <div className="problem-toolbar">
      <div className="search-field"><Search size={18}/><input aria-label="Search problems" value={search} onChange={e => { setError(''); setLoading(true); setSearch(e.target.value); }} placeholder="Search title, category or location"/></div>
      <select aria-label="Filter by report type" value={type} onChange={e => { setError(''); setLoading(true); setType(e.target.value); }}><option value="">All report types</option><option value="Lost">Lost</option><option value="Found">Found</option></select>
      {tab === 'Current' ? <select aria-label="Filter by current status" value={status} onChange={e => { setError(''); setLoading(true); setStatus(e.target.value); }}><option value="">All statuses</option><option>Active</option><option>Claim Pending</option><option>Under Verification</option></select> : <select aria-label="Filter by resolution status" value={status} onChange={e => { setError(''); setLoading(true); setStatus(e.target.value); }}><option value="">All resolutions</option><option value="Returned">Returned</option></select>}
    </div>
    {loading ? <div className="empty-state"><p>Loading problems…</p></div> : items.length ? <div className="problems-table-wrap"><table className="problems-table"><thead><tr><th>Report</th><th>Type / Status</th><th>Location</th><th>Report date</th>{tab === 'Rectified' && <><th>Resolved date</th><th>Admin / Notes</th></>}<th>Details</th></tr></thead>
      <tbody>{items.filter(item => !status || (tab === 'Current' ? item.status === status : item.status === status || item.returnedToOwner)).map(item => {
        const image = imageUrl(item);
        const approved = (item.claims || []).some(claim => claim.status === 'Approved' && claim.reviewedBy);
        const returnRecord = returns.find(record => record.itemId?._id === item._id || record.itemId === item._id);
        const verifiedOwner = item.approvedClaimId?.claimantId?.name || item.approvedClaimId?.claimantName || returnRecord?.claimantId?.name || 'Not recorded';
        return <tr key={item._id}><td><div className="problem-report">{image ? <img src={image} alt={item.title}/> : <span className="problem-placeholder"><PackageSearch/></span>}<div><strong>{item.title}</strong><small>{item.category}</small>{tab === 'Rectified' && <small>Verified owner: {verifiedOwner}</small>}</div></div></td>
          <td><span className={`type-badge ${item.type.toLowerCase()}`}>{item.type}</span><span className={`status ${(tab === 'Rectified' ? 'rectified' : 'current')}`}>{tab}</span><small>{item.status}</small></td>
          <td>{item.location}</td><td>{new Date(item.date).toLocaleDateString()}</td>
          {tab === 'Rectified' && <><td>{item.resolvedAt ? new Date(item.resolvedAt).toLocaleString() : returnRecord?.handoverDate ? new Date(returnRecord.handoverDate).toLocaleString() : 'Legacy return record'}</td><td>{item.resolvedBy?.name || returnRecord?.adminId?.name || 'Legacy record'}<small>{item.resolutionNotes || returnRecord?.handoverNotes || 'No resolution notes recorded.'}</small></td></>}
          <td><div className="problem-actions"><button className="button secondary" onClick={() => showDetails(item)}>View details</button>{tab === 'Current' && <button type="button" className="button primary" title={!approved ? 'Opens details; closure requires a reviewed, approved claim linked to this report' : ''} onClick={() => showCloseModal(item)}>Item Received by Owner – Close Case</button>}</div></td></tr>;
      })}</tbody></table></div> : <EmptyState title={tab === 'Current' ? 'No current problems' : 'No rectified problems'} text={tab === 'Current' ? 'There are no unresolved Lost or Found reports.' : 'Closed cases will be preserved here for history.'}/>}
    {details && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDetails(null); }}><div className="form-card problem-modal"><button className="modal-close" onClick={() => setDetails(null)} aria-label="Close details">×</button><span className={`type-badge ${details.type.toLowerCase()}`}>{details.type}</span><h2>{details.title}</h2>{imageUrl(details) && <img className="problem-detail-image" src={imageUrl(details)} alt={details.title}/>}<p><strong>Category:</strong> {details.category}</p><p><strong>Location:</strong> {details.location}</p><p><strong>Report date:</strong> {new Date(details.date).toLocaleString()}</p><p><strong>Status:</strong> {details.status} · {details.caseStatus || (details.status === 'Returned' ? 'Rectified' : 'Current')}</p>{details.resolvedAt && <p><strong>Resolved:</strong> {new Date(details.resolvedAt).toLocaleString()} by {details.resolvedBy?.name || 'Admin'}</p>}<p>{details.description}</p>{visibleClaims.length > 0 && <><h3>Associated claims</h3>{visibleClaims.map(claim => <div className="list-row" key={claim._id}><div><strong>{claim.claimantId?.name || claim.claimantName}</strong><small>{claim.message}</small></div><span className={`status ${claim.status.toLowerCase().replace(' ', '-')}`}>{claim.status}</span></div>)}</>}</div></div>}
    {closeItem && <div className="modal-backdrop"><form className="form-card return-modal" onSubmit={closeCase}><h2>Confirm case closure</h2><p><strong>Report:</strong> {closeItem.title} ({closeItem.type})</p><p><strong>Category / location:</strong> {closeItem.category} · {closeItem.location}</p><p><strong>Report date:</strong> {new Date(closeItem.date).toLocaleDateString()}</p>{loadingClaimDetails && <p className="muted" role="status">Loading report and claim details…</p>}{approvedClaims.length ? <><label>Verified approved claim<select required value={claimId} onChange={e => setClaimId(e.target.value)}><option value="">Select an approved claim</option>{approvedClaims.map(claim => <option key={claim._id} value={claim._id}>{claim.claimantId?.name || claim.claimantName} — {claim.claimantEmail}</option>)}</select></label>{claimId && <p><strong>Verified owner:</strong> {approvedClaims.find(claim => claim._id === claimId)?.claimantId?.name || approvedClaims.find(claim => claim._id === claimId)?.claimantName}</p>}</> : !loadingClaimDetails && <div className="alert error">This report has no reviewed, approved ownership claim linked to it. Case closure is unavailable until an Admin approves and verifies a claim.</div>}<label>Handover date and time<input type="datetime-local" required value={handoverDate} onChange={e => setHandoverDate(e.target.value)}/></label><label>Resolution notes<textarea rows="3" maxLength="1000" value={resolutionNotes} onChange={e => setResolutionNotes(e.target.value)} placeholder="Record how ownership and handover were verified."/></label><label className="checkbox-label"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/> I confirm the item has physically reached its verified rightful owner.</label>{error && <div className="alert error">{error}</div>}<div className="modal-actions"><button type="button" className="button secondary" disabled={saving} onClick={() => setCloseItem(null)}>Cancel</button><button className="button primary" disabled={saving || loadingClaimDetails || !approvedClaims.length}>{saving ? 'Closing case…' : 'Confirm and close case'}</button></div></form></div>}
    {tab === 'Rectified' && <section className="admin-section return-history"><div className="section-heading"><h2>Return history</h2><button className="button secondary" onClick={() => setShowHistory(!showHistory)}>{showHistory ? 'Hide history' : `Show history (${returns.length})`}</button></div>{showHistory && (returns.length ? returns.map(record => <div className="list-row" key={record._id}><div><strong>{record.itemId?.title || 'Returned item'}</strong><small>Owner: {record.claimantId?.name || 'Unknown'} · {new Date(record.handoverDate).toLocaleString()}</small><small>Admin: {record.adminId?.name || 'Unknown'}{record.handoverNotes ? ` · ${record.handoverNotes}` : ''}</small></div><span className="status rectified">Rectified</span></div>) : <p className="muted">No return history is recorded.</p>)}</section>}
  </section>;
}

function Profile({ auth }) {
  if (!auth.user) return <Navigate to="/login" replace />;
  return <section className="page form-page"><div className="form-card"><span className="eyebrow">Profile</span><h1>{auth.user.name}</h1><p>{auth.user.email}</p><div className="profile-role">Role: <strong>{auth.user.role}</strong></div><Link className="button primary" to="/dashboard">View dashboard</Link></div></section>;
}

function ClaimsPage({ auth }) {
  const [claims, setClaims] = useState([]);
  useEffect(() => { if (auth.user) api.get('/claims/my').then(r => setClaims(r.data.claims)).catch(() => {}); }, [auth.user]);
  if (!auth.user) return <Navigate to="/login" replace />;
  return <section className="page"><div className="page-heading"><div><span className="eyebrow">Ownership requests</span><h1>My claims</h1></div></div>{claims.length ? claims.map(c => <div className="list-row" key={c._id}><div><strong>{c.itemId?.title}</strong><small>{new Date(c.createdAt).toLocaleDateString()}</small></div><span className={`status ${c.status.toLowerCase()}`}>{c.status}</span></div>) : <EmptyState title="No claims" text="You have not submitted any claims."/>}</section>;
}

function App() {
  const [auth, setAuth] = useState(readAuth);
  const login = value => { localStorage.setItem('findit_auth', JSON.stringify(value)); api.defaults.headers.common.Authorization = `Bearer ${value.token}`; setAuth(value); };
  const logout = () => { localStorage.removeItem('findit_auth'); delete api.defaults.headers.common.Authorization; setAuth({ user: null, token: null }); };
  return <BrowserRouter><Shell auth={auth} logout={logout}><Routes><Route path="/" element={auth.user?.role === 'admin' ? <Navigate to="/admin" replace/> : <Home/>}/><Route path="/login" element={<AuthPage mode="login" onLogin={login}/>}/><Route path="/register" element={<AuthPage mode="register" onLogin={login}/>}/><Route path="/browse" element={<Browse/>}/><Route path="/report/lost" element={<ReportPage type="Lost" auth={auth}/>}/><Route path="/report/found" element={<ReportPage type="Found" auth={auth}/>}/><Route path="/items/:id" element={<ItemDetails auth={auth}/>}/><Route path="/smart-match" element={<SmartMatch auth={auth}/>}/><Route path="/dashboard" element={<Dashboard auth={auth}/>}/><Route path="/claims" element={<ClaimsPage auth={auth}/>}/><Route path="/notifications" element={<NotificationsPage auth={auth}/>}/><Route path="/profile" element={<Profile auth={auth}/>}/><Route path="/admin" element={<AdminDashboard auth={auth}/>}/><Route path="/admin/statistics" element={<AdminStatistics auth={auth}/>}/><Route path="/admin/problems" element={<AdminProblems auth={auth}/>}/><Route path="/admin/claims" element={<AdminClaims auth={auth}/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></Shell></BrowserRouter>;
}

export default App;
