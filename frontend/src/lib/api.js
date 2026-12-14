import axios from 'axios';
import { reportError } from './errorReporter';

const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? 'https://back-gsilure.vercel.app/api' : '/api');

// URL publique du backend, utilisée aussi pour les ressources comme les avatars.
export const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, '');

const api = axios.create({ baseURL: BASE_URL, timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    // Panne réseau alors que l'appareil est en ligne, ou serveur injoignable (502/503/504) :
    // le serveur ne peut pas les journaliser lui-même.
    const statut = error.response?.status;
    const url = String(error.config?.url || '').replace(BASE_URL, '').split('?')[0];
    if (navigator.onLine && (!error.response || [502, 503, 504].includes(statut))) {
      reportError({
        source: 'api', niveau: 'error', route: url, methode: String(error.config?.method || '').toUpperCase(), statut,
        message: !error.response ? (error.code === 'ECONNABORTED' ? `Délai dépassé (${url})` : `Serveur injoignable (${url})`) : `Serveur indisponible (HTTP ${statut})`,
        contexte: { code: error.code },
      });
    }

    return Promise.reject(error);
  }
);

export default api;
