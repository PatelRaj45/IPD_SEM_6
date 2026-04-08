import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar, Clock, MapPin, CheckCircle, XCircle, AlertCircle, User as UserIcon, Users, LogOut, KeyRound, Loader2, Star, X, Sparkles } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { bookingsApi, ratingsApi, paymentsApi } from '../services/api';
import type { Booking, User } from '../types/api';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

declare global {
  interface Window { Razorpay: new (opts: Record<string, unknown>) => { open: () => void, on: (event: string, callback: Function) => void }; }
}

import { clsx } from 'clsx';

const statusConfig = {
  confirmed: { label: 'Confirmed', icon: <CheckCircle size={16} />, cls: 'bg-emerald-400 text-black neo-border' },
  pending: { label: 'Pending', icon: <AlertCircle size={16} />, cls: 'bg-neo-yellow text-black neo-border' },
  cancelled: { label: 'Cancelled', icon: <XCircle size={16} />, cls: 'bg-red-500 text-white neo-border' },
  completed: { label: 'Completed', icon: <CheckCircle size={16} />, cls: 'bg-slate-200 text-slate-500 neo-border' },
  checked_in: { label: 'Checked In', icon: <CheckCircle size={16} />, cls: 'bg-blue-400 text-black neo-border' },
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

const BookingCard: React.FC<{
  booking: Booking;
  onReview?: () => void;
  onPay?: (b: Booking) => void;
  onCancel?: (b: Booking) => void;
  onExpire?: () => void;
  user?: User | null;
}> = ({ booking, onReview, onPay, onCancel, onExpire, user }) => {
  const status = statusConfig[booking.status] ?? statusConfig.pending;
  const now = new Date().getTime();
  const endTime = booking.slot ? new Date(booking.slot.end_time).getTime() : 0;
  const isPast = endTime > 0 && now > endTime;
  const isReviewWindowOpen = isPast; // Allow rating any time after the match ends

  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    if (booking.status !== 'pending') return;
    const createdAt = new Date(booking.created_at).getTime();
    const expiresAt = createdAt + 30 * 60 * 1000;

    const timer = setInterval(() => {
      const remaining = Math.max(0, expiresAt - new Date().getTime());
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(timer);
        onExpire?.();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [booking]);

  const formatLeft = (ms: number) => {
    const min = Math.floor(ms / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="bg-white neo-card p-0 hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all overflow-hidden"
    >
      <div className="flex flex-col md:flex-row">
        {/* Left side: Main Content */}
        <div className="flex-1 p-5 lg:p-6 lg:px-7">
          <div className="flex justify-between items-center mb-4">
            <div className="flex flex-col items-start gap-1">
              <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold border shadow-sm ${status.cls}`}>
                {status.icon} {status.label}
              </span>
              {booking.status === 'pending' && timeLeft !== null && (
                <span className={`text-[10px] font-black uppercase tracking-wider ${timeLeft < 5 * 60 * 1000 ? 'text-red-500 animate-pulse' : 'text-amber-600'}`}>
                  Expires in {formatLeft(timeLeft)}
                </span>
              )}
            </div>
            <p className="text-2xl font-black text-turf-600 md:hidden">₹{Number(booking.amount).toFixed(0)}</p>
          </div>

          <h3 className="text-2xl font-black text-obsidian-950 mb-4 tracking-tight">
            {booking.turf ? booking.turf.name : `Booking #${booking.id.slice(0, 8)}`}
          </h3>

          <div className="flex flex-wrap gap-x-6 gap-y-3 mt-2 text-sm text-slate-600">
            {booking.slot && (
              <>
                <span className="flex items-center gap-2">
                  <Calendar size={16} className="text-turf-500" /> <span className="font-semibold">{formatDate(booking.slot.start_time)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Clock size={16} className="text-turf-500" /> <span className="font-semibold">{formatTime(booking.slot.start_time)} – {formatTime(booking.slot.end_time)}</span>
                </span>
              </>
            )}
            {booking.turf && (
              <span className="flex items-center gap-2">
                <MapPin size={16} className="text-turf-500" /> <span className="font-medium truncate max-w-[200px]">{booking.turf.address}</span>
              </span>
            )}
            {booking.member_count !== undefined && (
              <div className={clsx(
                "flex items-center gap-1.5 px-3 py-1 rounded-full border shadow-sm font-bold transition-all duration-300",
                (booking.member_count || 0) >= (booking.max_players || 12)
                  ? "text-rose-600 bg-rose-50 border-rose-200"
                  : "text-turf-700 bg-white border-turf-200"
              )}>
                <Users size={16} className={(booking.member_count || 0) >= (booking.max_players || 12) ? "text-rose-500" : "text-turf-500"} /> 
                <span className="text-sm">{booking.member_count} / {booking.max_players || 12}</span>
                <span className="text-[10px] uppercase tracking-tighter opacity-70 ml-0.5">Players</span>
              </div>
            )}
          </div>
        </div>

        {/* Right side: Actions / Price */}
        <div className="bg-slate-50/80 border-t md:border-t-0 md:border-l border-slate-100 p-5 lg:p-6 flex flex-col justify-between items-end min-w-[220px]">
          <div className="hidden md:block text-right w-full mb-5">
            <p className="text-3xl font-black text-turf-600 tracking-tight">₹{Number(booking.amount).toFixed(0)}</p>
          </div>

          <div className="w-full space-y-2.5 mt-auto">
            {booking.join_code && (
              <div className="bg-neo-yellow px-3 py-2 neo-border flex items-center justify-between transition-all hover:bg-neo-yellow-dark">
                <span className="text-[10px] uppercase font-black text-black/60 tracking-wider">Join Code</span>
                <span className="font-mono text-xl font-black text-black tracking-widest">{booking.join_code}</span>
              </div>
            )}

            {booking.status === 'pending' && user?.id === booking.user_id && (
              <div className="w-full space-y-2">
                <Button
                  size="sm"
                  onClick={() => onPay?.(booking)}
                  className="w-full bg-turf-600 hover:bg-turf-700 text-white font-bold h-11 shadow-md shadow-emerald-500/10"
                >
                  Pay ₹{Number(booking.amount).toFixed(0)} Now
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onCancel?.(booking)}
                  className="w-full text-red-500 hover:bg-red-50 font-bold h-9 bg-transparent border-0"
                >
                  Cancel Booking
                </Button>
              </div>
            )}

            {['confirmed', 'completed', 'checked_in'].includes(booking.status) && (
              <div className="w-full space-y-2">
                <Link to={`/squad/${booking.id}`} className="block w-full">
                  <Button size="sm" variant="primary" className="w-full gap-2">
                    <Sparkles size={16} /> Squad Dashboard
                  </Button>
                </Link>

                {/* Captain-only cancellation for confirmed bookings (4-hour rule) */}
                {booking.status === 'confirmed' && user?.id === booking.user_id && (() => {
                  const startTime = booking.slot?.start_time ? new Date(booking.slot.start_time).getTime() : 0;
                  const canCancel = startTime - Date.now() > 4 * 60 * 60 * 1000;
                  return canCancel && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onCancel?.(booking)}
                      className="w-full text-red-500 hover:bg-red-50 font-bold h-9 bg-transparent border-0 opacity-80 hover:opacity-100"
                    >
                      Cancel Match
                    </Button>
                  );
                })()}
              </div>
            )}

            {isPast && ['completed', 'checked_in', 'confirmed'].includes(booking.status) && (
              isReviewWindowOpen ? (
                booking.is_rated ? (
                  <div className="text-[11px] text-center text-turf-600 font-bold bg-turf-50/50 py-2.5 rounded-xl border border-turf-100 uppercase tracking-widest flex items-center justify-center gap-2">
                    <CheckCircle size={14} /> Already Rated
                  </div>
                ) : (
                  <Button size="sm" onClick={onReview} className="w-full bg-gradient-to-r from-turf-600 to-emerald-500 hover:from-turf-700 hover:to-emerald-600 font-bold tracking-wide shadow-md shadow-emerald-500/20 text-white border-0 transition-all hover:scale-[1.02]">
                    <Star size={16} className="mr-1 inline-block" fill="currentColor" /> Review Players
                  </Button>
                )
              ) : (
                <div className="text-[11px] text-center text-slate-500 font-bold bg-slate-100/80 py-2.5 rounded-xl border border-slate-200 uppercase tracking-widest">
                  Ratings Closed
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

const DashboardPage: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>('upcoming');
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Rating Modal State
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [participants, setParticipants] = useState<User[]>([]);
  const [ratings, setRatings] = useState<{ ratedUserId: string; rating: number }[]>([]);
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const fetchBookings = async () => {
    try {
      const { data } = await bookingsApi.getMyBookings();
      setBookings(Array.isArray(data) ? data : data.bookings ?? []);
    } catch (err) {
      setBookings([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) { navigate('/login'); return; }
    fetchBookings();
  }, [isAuthenticated, navigate]);

  const nowTime = new Date().getTime();
  const upcoming = bookings.filter((b) => {
    const isPastTime = b.slot?.end_time && new Date(b.slot.end_time).getTime() < nowTime;
    if (isPastTime) return false;

    // Explicitly hide expired pending bookings
    if (b.status === 'pending') {
      const expiresAt = new Date(b.created_at).getTime() + 30 * 60 * 1000;
      if (nowTime > expiresAt) return false;
    }

    return ['pending', 'confirmed', 'checked_in'].includes(b.status);
  });

  const past = bookings.filter((b) => {
    const isPastTime = b.slot?.end_time && new Date(b.slot.end_time).getTime() < nowTime;
    if (isPastTime) return true;

    // Explicitly show expired pending bookings in past
    if (b.status === 'pending') {
      const expiresAt = new Date(b.created_at).getTime() + 30 * 60 * 1000;
      if (nowTime > expiresAt) return true;
    }

    return ['completed', 'cancelled'].includes(b.status);
  });
  const displayed = activeTab === 'upcoming' ? upcoming : past;

  const handleLogout = () => { logout(); navigate('/login'); };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setIsJoining(true);
    setJoinError('');
    try {
      const { data: joinData } = await bookingsApi.joinBooking(joinCode.trim());
      // Refresh bookings so they appear in list
      const { data } = await bookingsApi.getMyBookings();
      setBookings(Array.isArray(data) ? data : data.bookings ?? []);
      setJoinCode('');
      setActiveTab('upcoming');
      
      // Navigate to the squad room using the UUID returned from the join call
      if (joinData.bookingId) {
        navigate(`/squad/${joinData.bookingId}`);
      }
    } catch (err: any) {
      setJoinError(err.response?.data?.error || 'Invalid or expired code');
    } finally {
      setIsJoining(false);
    }
  };

  const openReviewModal = async (b: Booking) => {
    setReviewBooking(b);
    setParticipants([]);
    try {
      const { data } = await bookingsApi.getDetails(b.id);
      const others = (data.participants || []).filter((p: any) => p.id !== user?.id);
      setParticipants(others);
      setRatings(others.map((p: any) => ({ ratedUserId: p.id, rating: 10 }))); // Default to 10
    } catch (err) {
      setReviewBooking(null);
    }
  };

  const submitRatings = async () => {
    if (!reviewBooking) return;
    setIsSubmittingRating(true);
    try {
      await ratingsApi.submitBulk(reviewBooking.id, ratings);
      alert('Ratings submitted successfully!');
      setReviewBooking(null);
    } catch (e: any) {
      console.error(e);
      alert(e.response?.data?.error || 'Failed to submit ratings');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const handlePayNow = async (booking: Booking) => {
    if (isProcessingPayment) return;
    setIsProcessingPayment(true);

    try {
      // 1. Create/Retrieve Razorpay order
      const { data: order } = await paymentsApi.createOrder(booking.id);

      if (typeof window.Razorpay === 'undefined') {
        alert('Payment gateway failed to load. Please refresh.');
        setIsProcessingPayment(false);
        return;
      }

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_Rg93BzZZquTFKE',
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'TurfX',
        description: `Booking #${booking.id.slice(0, 8)}`,
        order_id: order.id,
        prefill: { name: user?.name || '', email: user?.email || '' },
        theme: { color: '#22c55e' },
        handler: async (response: any) => {
          try {
            await paymentsApi.verify({
              bookingId: booking.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            fetchBookings();
          } catch (verifyErr) {
            alert('Payment verification failed.');
          } finally {
            setIsProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: () => setIsProcessingPayment(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to initiate payment.');
      setIsProcessingPayment(false);
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    if (!window.confirm('Are you sure you want to cancel this booking and release the slots?')) return;
    try {
      await paymentsApi.cancel(booking.id);
      fetchBookings();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to cancel booking.');
    }
  };

  return (
    <div className="min-h-screen pt-24 pb-12">
      <div className="max-w-5xl mx-auto px-4 md:px-8">
        {/* Profile header */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-neo-yellow neo-border neo-shadow-lg p-8 mb-12 flex flex-col md:flex-row items-center justify-between gap-8 border-l-8 border-l-black"
        >
          <div className="flex items-center justify-between flex-wrap gap-4 w-full md:w-auto">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 bg-black neo-border rounded-xl flex items-center justify-center shadow-[4px_4px_0_0_rgba(0,0,0,0.15)]">
                <UserIcon size={32} className="text-neo-yellow" />
              </div>
              <div>
                <h1 className="text-3xl font-black text-black uppercase tracking-tighter leading-none">{user?.name}</h1>
                <p className="text-black/60 font-bold text-xs mt-1">{user?.email}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="inline-block px-3 py-1 bg-black text-neo-yellow text-[10px] font-black rounded-sm border border-black uppercase tracking-widest px-2">
                    {user?.role === 'owner' ? '🏢 Owner' : '⚽ Player'}
                  </span>
                  <span className="inline-block px-3 py-1 bg-white text-black text-[10px] font-black rounded-sm border-2 border-black uppercase tracking-widest px-2">
                    LVL {Math.floor((user?.skill_score || 0) / 10) || 1}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/">
                <Button variant="outline" size="sm" className="bg-white border-2 border-black text-black font-black hover:bg-slate-50 shadow-[2px_2px_0_0_#000]">Explore</Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout} className="text-red-600 font-black gap-2 bg-transparent border-0 hover:bg-red-50">
                <LogOut size={16} /> Logout
              </Button>
            </div>
          </div>

          {/* Stats Bar */}
          <div className="flex flex-col md:flex-row gap-4 w-full md:w-auto">
            <div className="bg-white neo-border p-4 shadow-[4px_4px_0_0_#000] text-center min-w-[120px]">
              <p className="text-[10px] font-black text-black/40 uppercase tracking-widest">Skill Score</p>
              <p className="text-4xl font-black text-black mt-1">{user?.skill_score ?? '—'}</p>
            </div>
            <div className="bg-black neo-border p-4 shadow-[4px_4px_0_0_#FFF] text-center text-white min-w-[120px]">
              <p className="text-[10px] font-black text-neo-yellow uppercase tracking-widest">Matches</p>
              <p className="text-4xl font-black mt-1">{bookings.length}</p>
            </div>
          </div>
        </motion.div>

        {/* Join Booking Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white neo-border p-6 mb-12 shadow-[8px_8px_0_0_#000] flex flex-col md:flex-row items-center justify-between gap-6"
        >
          <div>
            <h3 className="font-black text-2xl uppercase tracking-tighter text-black flex items-center gap-2">
              <KeyRound size={24} className="text-neo-yellow-dark" /> Join Squad Room
            </h3>
            <p className="text-xs font-black uppercase tracking-widest text-slate-500 mt-2">Enter a 6-digit squad code to jump directly into the lobby.</p>
          </div>
          <form onSubmit={handleJoin} className="flex flex-col sm:flex-row w-full md:w-auto items-start sm:items-center gap-3 relative">
            <div className="flex flex-col w-full sm:w-auto">
              <input
                type="text"
                placeholder="000000"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ''))}
                className="neo-border h-14 w-full sm:w-40 font-mono text-center tracking-[0.3em] uppercase text-xl font-black bg-slate-50 focus:bg-white outline-none focus:ring-4 focus:ring-neo-yellow transition-all"
              />
              {joinError && <span className="text-red-500 font-black text-[10px] uppercase absolute -bottom-5 left-0">{joinError}</span>}
            </div>
            <Button type="submit" disabled={isJoining || joinCode.length !== 6} className="h-14 w-full sm:w-32 bg-black text-neo-yellow hover:bg-slate-800 border-2 border-black border-l-4 border-b-4">
              {isJoining ? <Loader2 size={24} className="animate-spin text-neo-yellow mx-auto" /> : 'ENTER CODE'}
            </Button>
          </form>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-3 mb-6">
          {(['upcoming', 'past'] as const).map((tab) => (
            <motion.button
              key={tab}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === tab
                ? 'turf-gradient text-white shadow-lg shadow-emerald-200'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-turf-300'
                }`}
            >
              {tab === 'upcoming' ? `Upcoming (${upcoming.length})` : `Past (${past.length})`}
            </motion.button>
          ))}
        </div>

        {/* Bookings list */}
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-slate-100 rounded-2xl h-28 animate-pulse" />
            ))}
          </div>
        ) : displayed.length === 0 ? (
          <div className="text-center py-20 glass rounded-3xl">
            <p className="text-slate-400 text-xl font-semibold">No {activeTab} bookings</p>
            {activeTab === 'upcoming' && (
              <Link to="/">
                <Button className="mt-4">Find a Turf</Button>
              </Link>
            )}
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <div className="space-y-4">
              {displayed.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  user={user}
                  onReview={() => openReviewModal(booking)}
                  onPay={handlePayNow}
                  onCancel={handleCancelBooking}
                  onExpire={fetchBookings}
                />
              ))}
            </div>
          </AnimatePresence>
        )}
      </div>

      {/* Review Modal */}
      <AnimatePresence>
        {reviewBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl relative overflow-hidden"
            >
              <button
                onClick={() => setReviewBooking(null)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>

              <h2 className="text-2xl font-black text-obsidian-950 mb-1">Review Teammates</h2>
              <p className="text-sm text-slate-500 mb-6">Rate your peers (1-10) to affect their skill score.</p>

              <div className="space-y-5 max-h-[60vh] overflow-y-auto pr-2">
                {participants.length === 0 ? (
                  <p className="text-center text-slate-400 py-6">No other participants found in this booking.</p>
                ) : (
                  participants.map((p) => {
                    const currentVal = ratings.find(r => r.ratedUserId === p.id)?.rating || 10;
                    return (
                      <div key={p.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-bold text-obsidian-900">{p.name}</span>
                          <span className="text-xs font-semibold px-2 py-1 bg-turf-100 text-turf-700 rounded-lg">
                            Score: {currentVal}
                          </span>
                        </div>
                        <div className="flex gap-1 justify-between">
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                            <button
                              key={num}
                              onClick={() => setRatings(prev => prev.map(r => r.ratedUserId === p.id ? { ...r, rating: num } : r))}
                              className={`w-8 h-8 flex items-center justify-center rounded-full text-[13px] font-bold transition-all ${currentVal === num
                                ? 'bg-turf-500 text-white shadow-md shadow-turf-200 scale-110'
                                : 'bg-white text-slate-400 border border-slate-200 hover:border-turf-300 hover:text-turf-600'
                                }`}
                            >
                              {num}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end gap-3">
                <Button variant="ghost" onClick={() => setReviewBooking(null)}>Cancel</Button>
                <Button
                  onClick={submitRatings}
                  disabled={isSubmittingRating || participants.length === 0}
                  className="px-8"
                >
                  {isSubmittingRating ? <Loader2 size={18} className="animate-spin" /> : 'Submit Ratings'}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DashboardPage;
