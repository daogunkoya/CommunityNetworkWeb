import { api } from './api';
export interface ContactMessage { name: string; email: string; category: string; subject: string; message: string; }
export const sendContactMessage = (data: ContactMessage) => api.post<{ message: string }>('/contact', data);
