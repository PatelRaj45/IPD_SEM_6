import api from './api';
import { io, Socket } from 'socket.io-client';

export interface ChatMessage {
  id: string;
  room_id: string;
  user_id: string;
  user_name: string;
  message: string;
  timestamp: string;
}

export interface ChatRoom {
  id: string;
  type: '1v1' | 'booking';
  booking_id?: string;
  room_name: string;
  last_message?: string;
  last_message_at?: string;
  other_user_id?: string;
  members?: { id: string; name: string; email: string; tagline?: string; phone?: string; city?: string; skill_score?: number; joined_at: string }[];
  booking_details?: {
    turf_name: string;
    start_time: string;
    end_time: string;
    amount: number;
    captain_id: string;
    max_players: number;
  };
  unread_count?: number;
}

class ChatService {
  private socket: Socket | null = null;
  private listeners: { [event: string]: ((data: any) => void)[] } = {};

  // ── API Methods ─────────────────────────────────────────────────────────────
  
  async getRooms(): Promise<ChatRoom[]> {
    const { data } = await api.get('/chat/rooms');
    return data;
  }

  async getMessages(roomId: string): Promise<ChatMessage[]> {
    const { data } = await api.get(`/chat/rooms/${roomId}/messages`);
    return data;
  }

  async getOrCreate1v1(userId: string): Promise<ChatRoom> {
    const { data } = await api.post('/chat/rooms/1v1', { userId });
    return data;
  }

  async markAsRead(roomId: string): Promise<void> {
    await api.post(`/chat/rooms/${roomId}/read`);
  }

  // ── Socket Methods ──────────────────────────────────────────────────────────

  connect() {
    if (this.socket) return;

    const token = localStorage.getItem('accessToken');
    this.socket = io('/users', {
      auth: { token },
      transports: ['websocket'],
    });

    this.socket.on('connect', () => {
      console.log('Chat Socket Connected');
    });

    this.socket.on('receive_message', (message: ChatMessage) => {
      this.trigger('message', message);
    });

    this.socket.on('user_joined', (data: any) => {
      this.trigger('user_joined', data);
    });

    this.socket.on('disconnect', () => {
      console.log('Chat Socket Disconnected');
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinRoom(roomId: string, userId: string) {
    if (this.socket) {
      this.socket.emit('join_room', { roomId, userId });
    }
  }

  sendMessage(roomId: string, userId: string, message: string) {
    if (this.socket) {
      this.socket.emit('send_message', { roomId, userId, message });
    }
  }

  // ── Event Bus ───────────────────────────────────────────────────────────────

  on(event: string, callback: (data: any) => void) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(callback);
  }

  off(event: string, callback: (data: any) => void) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  private trigger(event: string, data: any) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(cb => cb(data));
    }
  }
}

export const chatService = new ChatService();
