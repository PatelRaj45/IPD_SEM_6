// ─── API Types matching the backend exactly ───────────────────────────────────

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'user' | 'owner' | 'admin';
  skill_score: number;
  city?: string;
  tagline?: string;
  created_at: string;
  upi_id?: string;
  bank_account_no?: string;
  ifsc_code?: string;
}

export interface Turf {
  id: string;
  name: string;
  address: string;
  owner_id: string;
  price_per_hour: number;
  description?: string;
  image_url?: string;
  city?: string;
  is_active: boolean;
  owner_name?: string;
  owner_email?: string;
  owner_phone?: string;
  created_at: string;
}

export interface Slot {
  id: string;
  turf_id: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
  is_locked?: boolean;
  locked_by?: string;
}

export interface Booking {
  id: string;
  user_id: string;
  turf_id: string;
  slot_id: string;
  amount: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'checked_in';
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  join_code?: string;
  member_count?: number;
  max_players?: number;
  is_rated?: boolean;
  created_at: string;
  updated_at: string;
  turf?: Turf;
  slot?: Slot;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
}
