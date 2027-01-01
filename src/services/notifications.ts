import { api } from './api';
import { notificationBody, notificationHref, notificationTitle, type NotificationLinkSource } from '@/lib/notificationLinks';

export interface AppNotification extends NotificationLinkSource {
  id: string;
  read_at?: string | null;
  created_at?: string;
  title: string;
  body: string;
  href: string | null;
}

export interface NotificationListResult {
  notifications: AppNotification[];
  unread_count: number;
}

function normalizeNotification(raw: any): AppNotification {
  const data = raw?.data && typeof raw.data === 'object' ? raw.data : {};
  const merged = { ...raw, ...data, data };
  return {
    ...merged,
    id: String(raw?.id ?? ''),
    read_at: raw?.read_at ?? null,
    created_at: raw?.created_at,
    title: notificationTitle(merged),
    body: notificationBody(merged),
    href: notificationHref(merged),
  };
}

export const notificationsService = {
  async list(): Promise<NotificationListResult> {
    const response = await api.get('/user/notifications');
    const payload = response?.data?.data ?? response?.data ?? {};
    const items = Array.isArray(payload.notifications)
      ? payload.notifications
      : Array.isArray(payload)
        ? payload
        : [];
    return {
      notifications: items.map(normalizeNotification),
      unread_count: Number(payload.unread_count ?? items.filter((item: any) => !item?.read_at).length) || 0,
    };
  },

  async markAsRead(id: string): Promise<void> {
    await api.put(`/user/notifications/${id}/read`);
  },

  async markAllAsRead(): Promise<void> {
    await api.put('/user/notifications/read-all');
  },
};
