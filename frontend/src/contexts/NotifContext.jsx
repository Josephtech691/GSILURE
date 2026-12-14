import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import api from '../lib/api';

const NotifContext = createContext(null);

export const NotifProvider = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  const charger = useCallback(async () => {
    if (!user || user.role === 'developer') return;
    try {
      const r = await api.get('/notifications');
      setNotifications(Array.isArray(r.data) ? r.data : []);
    } catch (e) { /* conserve les notifications déjà chargées en cas de réseau indisponible */ }
  }, [user]);

  useEffect(() => {
    if (!user || user.role === 'developer') { setNotifications([]); return; }
    charger();
    const timer = window.setInterval(charger, 15000);
    return () => window.clearInterval(timer);
  }, [user, charger]);

  const marquerLu = useCallback(async (id) => {
    setNotifications(p => p.map(n => n.id === id ? { ...n, lu: true } : n));
    try { await api.patch(`/notifications/${id}/lu`); } catch { /* le prochain polling resynchronisera */ }
  }, []);
  const effacerToutes = useCallback(async () => {
    setNotifications([]);
    try { await api.delete('/notifications'); } catch { /* best effort */ }
  }, []);
  const nbNonLues = notifications.filter(n => !n.lu).length;

  return (
    <NotifContext.Provider value={{ notifications, nbNonLues, marquerLu, effacerToutes, isOnline }}>
      {children}
    </NotifContext.Provider>
  );
};

export const useNotifs = () => useContext(NotifContext);
