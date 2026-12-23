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
  if (token && token !== 'undefined' && token !== 'null') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // A manual multipart Content-Type omits the boundary and can drop Authorization.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') config.headers.delete('Content-Type');
    else delete config.headers['Content-Type'];
  }
  return config;
});

api.interceptors.response.use(response => response, async error => {
  const url = String(error.config?.url || '');
  const authRequest = /^\/(login|auth|registration|logout|forgot-password|reset-password)(\/|$)/.test(url);
  const profileRead = (error.config?.method || 'get').toLowerCase() === 'get' && /^\/profile\/?$/.test(url);
  // A profile save can be applied and then reported as 401 when a redirect drops
  // the bearer token. Confirm the stored token is dead before ending the session.
  if (error.response?.status === 401 && !authRequest && !error.config?.skipAuthReset && !profileRead) {
    const token = localStorage.getItem('auth_token');
    if (token) {
      try {
        await api.get('/profile', { skipAuthReset: true });
        return Promise.reject(error);
      } catch (probe: any) {
        if (probe?.response?.status !== 401) return Promise.reject(error);
      }
    }
  }
  if (error.response?.status === 401 && !authRequest && !error.config?.skipAuthReset) {
    ['auth_token', 'user', 'auth_user'].forEach(key => localStorage.removeItem(key));
    window.dispatchEvent(new Event('auth:unauthorized'));
  }
  return Promise.reject(error);
});
