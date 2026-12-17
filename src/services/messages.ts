import { api } from './api';

export type ConversationType = 'direct' | 'group' | 'tournament' | 'community';

export interface Conversation {
  id: number;
  type: ConversationType;
  name: string;
  avatar?: string;
  last_message?: {
    content: string;
    time: string;
  };
  unread_count: number;
  participants_count?: number;
  participant_online_status?: boolean;
  participant_last_seen?: string;
}

export interface MessageSender {
  id: number;
  name: string;
  avatar?: string;
}

export interface MessageItem {
  id: number;
  sender: MessageSender;
  content: string;
  created_at: string;
  created_at_relative?: string;
  is_own?: boolean;
}

export interface ConversationsResponse {
  data: Conversation[];
}

export interface MessagesResponse {
  data: MessageItem[];
  pagination?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface CreateConversationPayload {
  type: ConversationType;
  name?: string; // for group chats
  participant_ids?: number[]; // for direct/group chats
  context_id?: number; // for tournament/community chats
}

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  profile_picture?: string;
  location?: string;
  is_online?: boolean;
  last_seen_at?: string;
  last_seen_formatted?: string;
}

function failureMessage(error: any, fallback: string): string {
  return error?.response?.data?.message || error?.message || fallback;
}

class MessagesService {
  async getConversations(type?: ConversationType): Promise<ConversationsResponse> {
    try {
      const response = await api.get('/conversations', { params: { _t: Date.now() } });
      if (response.data?.success === false) throw new Error(response.data?.message || 'Failed to fetch conversations');
      let conversations = response.data?.data;
      if (!Array.isArray(conversations)) throw new Error('Failed to fetch conversations');
      if (type) conversations = conversations.filter((conv: Conversation) => conv.type === type);
      return { data: conversations };
    } catch (error: any) {
      throw new Error(failureMessage(error, 'Failed to fetch conversations'));
    }
  }

  async getMessages(conversationId: number, page = 1, perPage = 50): Promise<MessagesResponse> {
    try {
      const response = await api.get(`/conversations/${conversationId}/messages`, { params: { page, per_page: perPage } });
      if (response.data?.success === false || !Array.isArray(response.data?.data)) {
        throw new Error(response.data?.message || 'Failed to fetch messages');
      }
      return { data: response.data.data, pagination: response.data.pagination };
    } catch (error: any) {
      throw new Error(failureMessage(error, 'Failed to fetch messages'));
    }
  }

  async sendMessage(conversationId: number, content: string): Promise<{ success: boolean; data: MessageItem }> {
    try {
      const response = await api.post(`/conversations/${conversationId}/messages`, { content });
      if (!response.data?.success || !response.data?.data) throw new Error(response.data?.message || 'Failed to send message');
      return { success: true, data: response.data.data };
    } catch (error: any) {
      throw new Error(failureMessage(error, 'Failed to send message'));
    }
  }

  async createConversation(payload: CreateConversationPayload): Promise<{ success: boolean; data: Conversation }> {
    try {
      const response = await api.post('/conversations', payload);
      if (!response.data?.success || !response.data?.data) throw new Error(response.data?.message || 'Failed to create conversation');
      return { success: true, data: response.data.data };
    } catch (error: any) {
      throw new Error(failureMessage(error, 'Failed to create conversation'));
    }
  }

  async startTyping(conversationId: number): Promise<{ success: boolean; message: string }> {
    const response = await api.post(`/conversations/${conversationId}/typing/start`);
    return response.data;
  }

  async stopTyping(conversationId: number): Promise<{ success: boolean; message: string }> {
    const response = await api.post(`/conversations/${conversationId}/typing/stop`);
    return response.data;
  }

  async getTypingUsers(conversationId: number): Promise<{ success: boolean; data: Array<{ user_id: number; user_name: string; started_at: string }> }> {
    const response = await api.get(`/conversations/${conversationId}/typing`);
    return response.data;
  }
}

export default new MessagesService();
