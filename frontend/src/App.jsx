import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { request, useApp } from './state.jsx';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const slots = ['11:00', '12:00', '13:00'];

function Shell({ children }) {
  const { user, signOut, liveOrder } = useApp();
  return <><header className="topbar"><Link className="wordmark" to="/">canteen<span>q</span></Link><nav><NavLink to="/">Menu</NavLink>{user && <NavLink to="/history">Your orders</NavLink>}{['staff', 'admin'].includes(user?.role) && <><NavLink to="/staff">Kitchen</NavLink><NavLink to="/reports">Reports</NavLink></>}</nav><div className="account">{user ? <><span>{user.name}</span><button className="text-button" onClick={signOut}>Sign out</button></> : <Link to="/login">Sign in</Link>}</div></header>{user?.role === 'student' && liveOrder && <LiveToken order={liveOrder} />}{children}<footer>Made for your campus day <span>·</span> CanteenQ</footer></>;
}

function LiveToken({ order }) {
  const steps = ['placed', 'preparing', 'ready']; const active = steps.indexOf(order.status);
  return <aside className="live-token" aria-label="Live order token"><div className="live-token-main"><span className="eyebrow">YOUR LIVE TOKEN</span><strong>{order.tokenCode}</strong><span className="live-token-slot">Pick-up · {order.pickupSlotLabel || order.pickupSlot}</span></div><div className="live-token-progress">{steps.map((step, index) => <div className={`token-step ${index <= active ? 'complete' : ''} ${index === active ? 'current' : ''}`} key={step}><span className="step-mark">{index < active ? '✓' : String(index + 1).padStart(2, '0')}</span><span>{step}</span></div>)}</div><Link to="/history" className="live-token-link">Order details <span>↗</span></Link></aside>;
}

function Gate({ roles, children }) {
  const { user } = useApp();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function Auth({ register = false }) {
  const { saveSession } = useApp(); const navigate = useNavigate(); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event) { event.preventDefault(); setBusy(true); setError(''); const form = Object.fromEntries(new FormData(event.currentTarget)); try { const session = await request(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: JSON.stringify(form) }); saveSession(session); navigate('/'); } catch (e) { setError(e.message); } finally { setBusy(false); } }
  return <main className="auth-page"><div className="auth-card"><p className="eyebrow">CANTEENQ · CAMPUS DINING</p><h1>{register ? 'A better lunch starts here.' : 'Welcome back.'}</h1><p className="muted">{register ? 'Create your student account to order ahead.' : 'Sign in to see what’s cooking.'}</p><form onSubmit={submit}>{register && <label>Your name<input name="name" required autoComplete="name" /></label>}<label>Campus email<input name="email" type="email" required autoComplete="email" /></label><label>Password<input name="password" type="password" minLength="6" required autoComplete={register ? 'new-password' : 'current-password'} /></label>{register && <label>Campus ID <span className="optional">Optional</span><input name="campusId" /></label>}{error && <p className="error">{error}</p>}<button className="button dark full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button></form><p className="switch-auth">{register ? 'Already have an account?' : 'New to CanteenQ?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p></div></main>;
}

function Menu() {
  const { user, cart, setCart, setNotice, rememberOrder } = useApp(); const [items, setItems] = useState([]); const [category, setCategory] = useState('All'); const [open, setOpen] = useState(false); const [slot, setSlot] = useState('12:00'); const [error, setError] = useState(''); const [filter, setFilter] = useState('All');
  const load = () => request('/menu?available=true').then(({ items: data }) => setItems(data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const categories = ['All', ...new Set(items.map((item) => item.category))];
  const shown = items.filter((item) => (category === 'All' || item.category === category) && (filter === 'All' || (filter === 'Vegetarian' ? item.isVeg : !item.isVeg)));
  const totalCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const totalPrice = items.reduce((sum, item) => sum + (cart[item._id] || 0) * item.price, 0);
  function add(item, amount = 1) { setCart((current) => { const next = { ...current, [item._id]: (current[item._id] || 0) + amount }; if (next[item._id] <= 0) delete next[item._id]; return next; }); }
  async function checkout() { if (!user) return setNotice('Sign in to place your order.'); try { const result = await request('/orders', { method: 'POST', body: JSON.stringify({ pickupSlot: slot, items: Object.entries(cart).map(([menuItemId, quantity]) => ({ menuItemId, quantity })) }) }); rememberOrder(result.order); setCart({}); setOpen(false); setNotice(`Order ${result.order.tokenCode} placed.`); } catch (e) { setError(e.message); } }
  return <main className="page"><section className="hero"><div><p className="eyebrow">THE CAMPUS CANTEEN, REIMAGINED</p><h1>A little more<br/>time for your day.</h1><p className="muted hero-copy">Order ahead. Skip the queue. Pick up when it suits you.</p><a href="#menu" className="button dark">Explore today’s menu <span>↗</span></a></div><div className="hero-note"><span className="note-line"/><p>Freshly prepared<br/>for your next break.</p></div></section><section id="menu" className="menu-section"><div className="section-head"><div><p className="eyebrow">MADE TODAY</p><h2>Today’s menu</h2></div><p className="muted">A thoughtful selection, ready when you are.</p></div><div className="filters"><div className="pills">{categories.map((name) => <button className={category === name ? 'pill active' : 'pill'} key={name} onClick={() => setCategory(name)}>{name}</button>)}</div><select aria-label="Dietary preference" value={filter} onChange={(e) => setFilter(e.target.value)}><option>All</option><option>Vegetarian</option><option>Non-vegetarian</option></select></div>{error && <p className="error">{error}</p>}<div className="menu-grid">{shown.map((item, i) => <article className="menu-card" key={item._id}><div className={`dish-art art-${i % 4}`}><span>{item.isVeg ? 'VEG' : 'NON-VEG'}</span><span>{item.prepTimeMinutes} MIN</span></div><div className="dish-info"><div className="dish-heading"><div><p className="category-label">{item.category}</p><h3>{item.name}</h3></div><strong className="price">{money(item.price)}</strong></div><p className="dish-description">{item.description}</p><div className="dish-bottom"><span className="muted">Prepared to order</span>{cart[item._id] ? <div className="quantity"><button onClick={() => add(item, -1)}>−</button><span>{cart[item._id]}</span><button onClick={() => add(item)}>+</button></div> : <button className="add-button" onClick={() => add(item)}>Add <span>＋</span></button>}</div></div></article>)}</div></section><button className={`cart-fab ${totalCount ? 'shown' : ''}`} onClick={() => setOpen(true)}>Your order <span>{totalCount} · {money(totalPrice)}</span><b>→</b></button>{open && <div className="scrim" onClick={() => setOpen(false)}><aside className="drawer" onClick={(e) => e.stopPropagation()}><div className="drawer-head"><div><p className="eyebrow">YOUR SELECTION</p><h2>Your order</h2></div><button className="close" onClick={() => setOpen(false)}>×</button></div><div className="drawer-items">{items.filter((item) => cart[item._id]).map((item) => <div className="cart-row" key={item._id}><div><strong>{item.name}</strong><p className="muted">{money(item.price)} each</p></div><div className="quantity"><button onClick={() => add(item, -1)}>−</button><span>{cart[item._id]}</span><button onClick={() => add(item)}>+</button></div><strong>{money(item.price * cart[item._id])}</strong></div>)}{!totalCount && <p className="muted">Your order is empty for now.</p>}</div><div className="slot-picker"><label>Pick-up time</label><div className="slot-options">{slots.map((value) => <button key={value} className={slot === value ? 'slot selected' : 'slot'} onClick={() => setSlot(value)}>{value}</button>)}</div></div><div className="drawer-total"><span>Total</span><strong className="price">{money(totalPrice)}</strong></div><button className="button dark full" disabled={!totalCount} onClick={checkout}>Place order <span>→</span></button></aside></div>}</main>;
}

function History() {
  const { socket } = useApp(); const [orders, setOrders] = useState([]); const [error, setError] = useState('');
  useEffect(() => { request('/orders/my').then(({ orders: data }) => setOrders(data)).catch((e) => setError(e.message)); }, []);
  useEffect(() => { if (!socket) return; const update = (order) => setOrders((list) => list.map((item) => item._id === order._id ? order : item)); socket.on('order:statusUpdated', update); return () => socket.off('order:statusUpdated', update); }, [socket]);
  return <main className="page subpage"><p className="eyebrow">YOUR CANTEENQ</p><h1>Your orders</h1><p className="muted">Every order, with its live kitchen status.</p>{error && <p className="error">{error}</p>}<div className="order-list">{orders.map((order) => <article className="order-card" key={order._id}><div className="token-block"><span className="eyebrow">PICK-UP TOKEN</span><strong>{order.tokenCode}</strong><span className="muted">{order.pickupDate} · {order.pickupSlot}</span></div><div className="order-detail"><div><h3>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</h3><p className="muted">{order.items.length} items · {money(order.totalAmount)}</p></div><span className={`status ${order.status}`}>{order.status}</span></div></article>)}{!orders.length && !error && <div className="empty">No orders yet. <Link to="/">Explore today’s menu →</Link></div>}</div></main>;
}

function Staff() {
  const { socket } = useApp();
  const [orders, setOrders] = useState([]); const [slotsData, setSlotsData] = useState([]); const [menu, setMenu] = useState([]);
  const [error, setError] = useState(''); const [tab, setTab] = useState('Orders'); const [showForm, setShowForm] = useState(false); const [saving, setSaving] = useState(false);
  const load = () => Promise.all([
    request('/orders?date=all').then((r) => setOrders(r.orders)),
    request('/orders/slots').then((r) => setSlotsData(r.slots)),
    request('/menu').then((r) => setMenu(r.items)),
  ]).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => load();
    socket.on('order:created', refresh); socket.on('order:statusUpdated', refresh);
    return () => { socket.off('order:created', refresh); socket.off('order:statusUpdated', refresh); };
  }, [socket]);
  async function advance(order) {
    const status = order.status === 'placed' ? 'preparing' : 'ready';
    try { await request(`/orders/${order._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); }
    catch (e) { setError(e.message); }
  }
  async function toggle(item) {
    try { await request(`/menu/${item._id}/availability`, { method: 'PATCH', body: JSON.stringify({ isAvailable: !item.isAvailable }) }); await load(); }
    catch (e) { setError(e.message); }
  }
  async function changePrice(item) {
    const raw = window.prompt(`New price for ${item.name} (₹)`, String(item.price)); if (raw === null) return;
    const price = Number(raw); if (!Number.isFinite(price) || price < 0) return setError('Enter a valid non-negative price.');
    try { await request(`/menu/${item._id}`, { method: 'PATCH', body: JSON.stringify({ price }) }); await load(); }
    catch (e) { setError(e.message); }
  }
  async function createItem(event) {
    event.preventDefault(); setSaving(true); setError('');
    const form = event.currentTarget; const fields = Object.fromEntries(new FormData(form));
    fields.price = Number(fields.price); fields.prepTimeMinutes = Number(fields.prepTimeMinutes); fields.isVeg = fields.isVeg === 'true';
    try { await request('/menu', { method: 'POST', body: JSON.stringify(fields) }); form.reset(); setShowForm(false); await load(); }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }
  async function deleteItem(item) {
    if (!window.confirm(`Remove “${item.name}” from the menu?`)) return;
    try { await request(`/menu/${item._id}`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e.message); }
  }
  const activeOrders = orders.filter((order) => order.status !== 'ready');
  return <main className="page subpage"><p className="eyebrow">CANTEEN OPERATIONS</p><h1>Kitchen board</h1><p className="muted">A clear view of what’s next.</p>
    <div className="tabs"><button className={tab === 'Orders' ? 'tab active' : 'tab'} onClick={() => setTab('Orders')}>Orders</button><button className={tab === 'Menu' ? 'tab active' : 'tab'} onClick={() => setTab('Menu')}>Menu management</button></div>
    {error && <p className="error">{error}</p>}
    {tab === 'Orders' ? <><div className="slot-summary">{slotsData.map((slot) => <div key={slot.id}><span className="muted">{slot.label}</span><strong>{slot.totalOrders} <small>orders</small></strong></div>)}</div><div className="kitchen-list">{activeOrders.map((order) => <article className="kitchen-card" key={order._id}><div className="kitchen-token"><strong>{order.tokenCode}</strong><span>{order.pickupSlot}</span></div><div className="kitchen-details"><h3>{order.student?.name || 'Student'}</h3><p>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(' · ')}</p><span className={`status ${order.status}`}>{order.status}</span></div><button className="button outline" onClick={() => advance(order)}>{order.status === 'placed' ? 'Start preparing' : 'Mark ready'} <span>→</span></button></article>)}{!activeOrders.length && <div className="empty">All caught up. The kitchen is clear.</div>}</div></> : <>
      <div className="menu-toolbar"><p className="muted">Manage item details, prices, and availability.</p><button className="button dark" onClick={() => setShowForm((open) => !open)}>{showForm ? 'Cancel' : 'Add menu item'} <span>{showForm ? '×' : '＋'}</span></button></div>
      {showForm && <form className="menu-create-form" onSubmit={createItem}><label>Item name<input name="name" required minLength="2" maxLength="100" /></label><label>Category<select name="category" defaultValue="Meals"><option>Breakfast</option><option>Meals</option><option>Snacks</option><option>Beverages</option><option>Desserts</option></select></label><label>Price (₹)<input name="price" type="number" min="0" step="0.01" required /></label><label>Prep time (min)<input name="prepTimeMinutes" type="number" min="1" max="120" defaultValue="10" required /></label><label className="menu-form-wide">Description<input name="description" maxLength="300" /></label><label>Diet<select name="isVeg" defaultValue="true"><option value="true">Vegetarian</option><option value="false">Non-vegetarian</option></select></label><button className="button dark create-submit" disabled={saving}>{saving ? 'Saving…' : 'Save menu item'} <span>→</span></button></form>}
      <div className="availability-list">{menu.map((item) => <article key={item._id}><div><span className="category-label">{item.category}</span><h3>{item.name}</h3><span className="muted">{money(item.price)}</span></div><div className="menu-actions"><button className="price-edit" onClick={() => changePrice(item)}>Edit price</button><button className={item.isAvailable ? 'toggle available' : 'toggle'} onClick={() => toggle(item)}>{item.isAvailable ? 'Available' : 'Sold out'}<span/></button><button className="delete-item" onClick={() => deleteItem(item)}>Remove</button></div></article>)}</div>
    </>}</main>;
}

function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }

function Reports() {
  const today = new Date(); const initialStart = new Date(today); initialStart.setDate(today.getDate() - 13);
  const [startDate, setStartDate] = useState(dateKey(initialStart)); const [endDate, setEndDate] = useState(dateKey(today));
  const [report, setReport] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function load(event) {
    event?.preventDefault(); setBusy(true); setError('');
    try { const query = new URLSearchParams({ startDate, endDate }); setReport(await request(`/reports/summary?${query}`)); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(); }, []);
  const peakRevenue = Math.max(1, ...(report?.dailySales || []).map((day) => day.totalRevenue));
  const peakQuantity = Math.max(1, ...(report?.topItems || []).map((item) => item.totalQuantity));
  return <main className="page subpage report-page"><p className="eyebrow">CANTEEN OPERATIONS</p><h1>Sales & reports</h1><p className="muted">A clear view of what’s selling and when.</p>
    <form className="report-range" onSubmit={load}><label>From<input type="date" value={startDate} max={endDate} onChange={(e) => setStartDate(e.target.value)} required /></label><label>To<input type="date" value={endDate} min={startDate} max={dateKey(today)} onChange={(e) => setEndDate(e.target.value)} required /></label><button className="button dark" disabled={busy}>{busy ? 'Loading…' : 'Update report'} <span>↗</span></button></form>
    {error && <p className="error">{error}</p>}
    {report && <><section className="report-kpis"><article><span className="eyebrow">TODAY’S SALES</span><strong>{money(report.todayStats.totalRevenue)}</strong><small>{report.todayStats.totalOrders} orders today</small></article><article><span className="eyebrow">ORDERS IN RANGE</span><strong>{report.dailySales.reduce((n, day) => n + day.totalOrders, 0)}</strong><small>{startDate} — {endDate}</small></article><article><span className="eyebrow">AVERAGE ORDER</span><strong>{money(report.todayStats.avgOrderValue)}</strong><small>Today</small></article><article><span className="eyebrow">ITEMS SOLD TODAY</span><strong>{report.todayStats.totalItemsSold}</strong><small>{report.todayStats.readyCount} orders ready</small></article></section>
    <section className="report-grid"><article className="report-panel"><div className="report-panel-head"><div><p className="eyebrow">REVENUE BY DAY</p><h2>Daily sales</h2></div><span className="muted">{report.dailySales.length} days</span></div>{report.dailySales.length ? <div className="sales-list">{[...report.dailySales].reverse().map((day) => <div className="sales-row" key={day.date}><time>{day.date}</time><div className="sales-bar-track"><span style={{ width: `${Math.max(3, day.totalRevenue / peakRevenue * 100)}%` }} /></div><strong>{money(day.totalRevenue)}</strong><small>{day.totalOrders} orders</small></div>)}</div> : <p className="report-empty">No sales in this date range.</p>}</article>
    <article className="report-panel"><div className="report-panel-head"><div><p className="eyebrow">CUSTOMER FAVOURITES</p><h2>Most ordered</h2></div><span className="muted">By quantity</span></div>{report.topItems.length ? <div className="popular-list">{report.topItems.map((item, index) => <div className="popular-row" key={item.menuItemId}><span className="rank">{String(index + 1).padStart(2, '0')}</span><div className="popular-info"><div><strong>{item.name}</strong><span>{item.category}</span></div><div className="popular-bar"><span style={{ width: `${item.totalQuantity / peakQuantity * 100}%` }} /></div></div><strong className="popular-count">{item.totalQuantity}<small>sold</small></strong></div>)}</div> : <p className="report-empty">No items sold in this date range.</p>}</article></section>
    <section className="report-panel slot-report"><div className="report-panel-head"><div><p className="eyebrow">TODAY · PICK-UP LOAD</p><h2>Orders by slot</h2></div></div><div className="slot-report-grid">{report.slotBreakdown.map((slot) => <article key={slot.slotId}><span>{slot.label}</span><strong>{slot.totalOrders}</strong><small>{slot.dueOrders} still in kitchen · {slot.readyOrders} ready</small></article>)}</div></section></>}
  </main>;
}

function Notice() { const { notice, setNotice } = useApp(); useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(timer); }, [notice]); return notice ? <button className="notice" onClick={() => setNotice('')}>{notice} <span>×</span></button> : null; }

export default function App() {
  const { user } = useApp();
  return <Shell><Routes><Route path="/" element={<Menu/>}/><Route path="/login" element={user ? <Navigate to="/"/> : <Auth/>}/><Route path="/register" element={user ? <Navigate to="/"/> : <Auth register/>}/><Route path="/history" element={<Gate><History/></Gate>}/><Route path="/staff" element={<Gate roles={['staff','admin']}><Staff/></Gate>}/><Route path="/reports" element={<Gate roles={['staff','admin']}><Reports/></Gate>}/><Route path="*" element={<Navigate to="/"/>}/></Routes><Notice/></Shell>;
}
