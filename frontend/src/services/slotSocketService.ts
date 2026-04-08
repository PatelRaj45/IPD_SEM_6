import { io, Socket } from 'socket.io-client';

class SlotSocketService {
  private socket: Socket | null = null;
  private listeners: { [event: string]: ((data: any) => void)[] } = {};

  connect() {
    if (this.socket) return;

    const token = localStorage.getItem('accessToken');
    // Using the same /users namespace as chat for consistency
    this.socket = io('/users', {
      auth: { token },
      transports: ['websocket'],
    });

    this.socket.on('connect', () => {
      console.log('Slot Socket Connected');
    });

    this.socket.on('slot_status_update', (data: { slotId: string, status: 'locked' | 'available', userId?: string }) => {
      this.trigger('slot_update', data);
    });

    this.socket.on('slot_lock_error', (data: { slotId: string, message: string }) => {
      this.trigger('lock_error', data);
    });

    this.socket.on('disconnect', () => {
      console.log('Slot Socket Disconnected');
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  joinTurf(turfId: string) {
    if (this.socket) {
      // Reusing join_room but for turf rooms
      this.socket.emit('join_room', `turf_${turfId}`);
    }
  }

  lockSlot(slotId: string, userId: string, turfId: string) {
    if (this.socket) {
      this.socket.emit('lock_slot', { slotId, userId, turfId });
    }
  }

  unlockSlot(slotId: string, userId: string, turfId: string) {
    if (this.socket) {
      this.socket.emit('unlock_slot', { slotId, userId, turfId });
    }
  }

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

export const slotSocketService = new SlotSocketService();
