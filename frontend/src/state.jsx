import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

const Context = createContext(null);
const API = import.meta.env.VITE_API_URL || '';

export async function request(path, options = {}) {
  const send = (token) => fetch(`${API}/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  let response = await send(localStorage.getItem('accessToken'));
  if (response.status === 401 && path !== '/auth/refresh' && localStorage.getItem('refreshToken')) {
    const refreshed = await fetch(`${API}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: localStorage.getItem('refreshToken') }),
    });
    if (refreshed.ok) {
      const session = await refreshed.json();
      localStorage.setItem('accessToken', session.accessToken);
      localStorage.setItem('refreshToken', session.refreshToken);
      response = await send(session.accessToken);
    }
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong');
  return data;
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [socket, setSocket] = useState(null);
  const [cart, setCart] = useState({});
  const [liveOrder, setLiveOrder] = useState(() => JSON.parse(localStorage.getItem('liveOrder') || 'null'));
  const [notice, setNotice] = useState('');

  const saveSession = (session) => {
    localStorage.setItem('accessToken', session.accessToken);
    localStorage.setItem('refreshToken', session.refreshToken);
    localStorage.setItem('user', JSON.stringify(session.user));
    setUser(session.user);
  };
  const signOut = async () => {
    try { await request('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: localStorage.getItem('refreshToken') }) }); } catch {}
    ['accessToken', 'refreshToken', 'user'].forEach((key) => localStorage.removeItem(key));
    setUser(null); setCart({}); setLiveOrder(null); localStorage.removeItem('liveOrder');
  };

  const rememberOrder = (order) => {
    setLiveOrder(order);
    localStorage.setItem('liveOrder', JSON.stringify(order));
  };

  useEffect(() => {
    if (!user) { setSocket(null); return undefined; }
    const client = io(API || window.location.origin, { auth: { token: localStorage.getItem('accessToken') } });
    setSocket(client);
    return () => { client.disconnect(); setSocket(null); };
  }, [user]);

  useEffect(() => {
    if (user?.role !== 'student') return undefined;
    let cancelled = false;
    request('/orders/my').then(({ orders }) => {
      if (cancelled || !orders?.length) return;
      const latest = orders[0];
      setLiveOrder((current) => {
        if (current && new Date(current.createdAt) > new Date(latest.createdAt)) return current;
        localStorage.setItem('liveOrder', JSON.stringify(latest));
        return latest;
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!socket || user?.role !== 'student') return undefined;
    const onCreated = (order) => rememberOrder(order);
    const onStatus = (order) => {
      setLiveOrder((current) => {
        if (!current || current._id !== order._id) return current;
        localStorage.setItem('liveOrder', JSON.stringify(order));
        return order;
      });
    };
    socket.on('order:created', onCreated);
    socket.on('order:statusUpdated', onStatus);
    return () => { socket.off('order:created', onCreated); socket.off('order:statusUpdated', onStatus); };
  }, [socket, user]);

  const value = useMemo(() => ({ user, setUser, saveSession, signOut, socket, cart, setCart, liveOrder, rememberOrder, notice, setNotice }), [user, socket, cart, liveOrder, notice]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useApp = () => useContext(Context);
