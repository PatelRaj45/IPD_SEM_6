import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({ baseURL: API_BASE, withCredentials: false });

// Attach token from localStorage for every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh token on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if ((error.response?.status === 401 || error.response?.status === 403) && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
          localStorage.setItem('accessToken', data.accessToken);
          original.headers.Authorization = `Bearer ${data.accessToken}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data: { name: string; email: string; password: string; phone?: string; role?: string }) =>
    api.post('/auth/register', data),
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
};

// ── Users ─────────────────────────────────────────────────────────────────────
export const usersApi = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (data: { name?: string; phone?: string; city?: string; tagline?: string }) =>
    api.put('/users/profile', data),
  updatePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.put('/users/profile/password', data),
  search: (q: string) => api.get('/users/search', { params: { q } }),
};

// ── Turfs ─────────────────────────────────────────────────────────────────────
export const turfsApi = {
  getAll: (params?: { search?: string; category?: string; city?: string }) => 
    api.get('/turfs', { params }),
  getById: (id: string) => api.get(`/turfs/${id}`),
  getSlotsByDate: (turfId: string, date: string) =>
    api.get(`/turfs/${turfId}/slots`, { params: { date } }),
};

// ── Bookings ──────────────────────────────────────────────────────────────────
export const bookingsApi = {
  create: (slotIds: string[], turfId: string) =>
    api.post('/bookings', { slotIds, turfId }),
  getMyBookings: () => api.get('/bookings'),
  getDetails: (id: string) => api.get(`/bookings/${id}`),
  finalize: (id: string) => api.post(`/bookings/finalize/${id}`),
  joinBooking: (code: string) => api.post('/bookings/join', { code }),
  updateCapacity: (id: string, maxPlayers: number) => api.patch(`/bookings/${id}/capacity`, { maxPlayers }),
  getRecommendations: (id: string) => api.post(`/bookings/${id}/recommendations`),
  sendInvite: (id: string, userId: string) => api.post(`/bookings/${id}/invite`, { userId }),
  getMyInvites: () => api.get('/bookings/user/invites'),
  respondToInvite: (inviteId: string, accept: boolean) => api.post(`/bookings/invites/${inviteId}/respond`, { accept }),
};

// ── Ratings ───────────────────────────────────────────────────────────────────
export const ratingsApi = {
  submitBulk: (bookingId: string, ratings: { ratedUserId: string; rating: number }[]) =>
    api.post('/ratings/bulk', { bookingId, ratings }),
};

// ── Payments ──────────────────────────────────────────────────────────────────
export const paymentsApi = {
  createOrder: (bookingId: string) =>
    api.post('/payments/order', { bookingId }),
  verify: (data: {
    bookingId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => api.post('/payments/verify', data),
  cancel: (bookingId: string) => api.post('/payments/cancel', { bookingId }),
};

// ── Owner (Turf Management) ────────────────────────────────────────────────────
export const ownerApi = {
  getMyTurfs: () => api.get('/turfs/my'),
  createTurf: (data: { name: string; address: string; pricePerHour: number; description?: string; imageUrl?: string; city?: string }) =>
    api.post('/turfs', data),
  updateTurf: (id: string, data: { name?: string; address?: string; pricePerHour?: number; description?: string; imageUrl?: string; city?: string }) =>
    api.put(`/turfs/${id}`, data),
  toggleTurfStatus: (id: string, isActive: boolean) =>
    api.patch(`/turfs/${id}/status`, { isActive }),
  generateSlots: (turfId: string, days: number = 30) =>
    api.post(`/turfs/${turfId}/slots/generate`, { days }),
  createCustomSlots: (turfId: string, data: { date: string; startHour: number; endHour: number }) =>
    api.post(`/turfs/${turfId}/slots/custom`, data),
  getRevenue: () => api.get('/bookings/owner/revenue'),
};

export const matchmakingApi = {
  predict: (bookingId: string) => api.post('/matchmaking/predict', { bookingId }),
};

export const pollsApi = {
  start: (data: { bookingId: string; topic: string; options: string[] }) =>
    api.post('/polls/start', data),
  vote: (data: { bookingId: string; topic: string; option: string }) =>
    api.post('/polls/vote', data),
  close: (data: { bookingId: string; topic: string }) =>
    api.post('/polls/close', data),
};

export default api;
