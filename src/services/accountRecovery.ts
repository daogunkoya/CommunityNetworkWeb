import { api } from './api';

export const accountRecovery = {
  requestReset: (email: string) => api.post('/forgot-password', { email }),
  resendVerification: (email: string) => api.post('/registration/resend-verification', { email }),
  reset: (email: string, token: string, password: string, password_confirmation: string, revoke_other_sessions = false) =>
    api.post('/reset-password', { email, token, password, password_confirmation, revoke_other_sessions }),
  verify: (id: string, token: string) => api.get('/registration/verify-email', { params: { id, token } }),
};
