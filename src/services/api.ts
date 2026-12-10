import axios from 'axios';

const configuredUrl = import.meta.env.VITE_API_URL;
const localHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
const baseURL = configuredUrl && (localHost || !configuredUrl.includes('localhost'))
  ? configuredUrl.replace(/^http:/, window.location.protocol === 'https:' ? 'https:' : 'http:')
  : localHost ? '/api' : 'https://matchgrinder.com/api';

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(response => response, error => {
  const authRequest = /^\/(login|auth|registration)(\/|$)/.test(error.config?.url || '');
  // Failed sign-in stays on its form; expired API sessions clear the current identity.
  if (error.response?.status === 401 && !authRequest) {
    ['auth_token', 'user', 'auth_user'].forEach(key => localStorage.removeItem(key));
    window.dispatchEvent(new Event('auth:unauthorized'));
  }
  return Promise.reject(error);
});
