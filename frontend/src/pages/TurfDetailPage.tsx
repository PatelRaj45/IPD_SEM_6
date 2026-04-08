import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, Clock, ChevronLeft, ChevronRight, Calendar, CreditCard, Plus, Minus, Mail, Phone } from 'lucide-react';
import { turfsApi, bookingsApi, paymentsApi } from '../services/api';
import type { Turf, Slot } from '../types/api';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import { slotSocketService } from '../services/slotSocketService';

// Declare Razorpay on window
declare global {
  interface Window { Razorpay: new (opts: Record<string, unknown>) => { open: () => void, on: (event: string, callback: Function) => void }; }
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

// Use local calendar date (not UTC) so IST users don't get the wrong day
function formatDate(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const TurfDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [turf, setTurf] = useState<Turf | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  // New: start slot selection + hours
  const [startSlot, setStartSlot] = useState<Slot | null>(null);
  const [hours, setHours] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [error, setError] = useState('');

  // Fetch turf info
  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    turfsApi.getById(id).then(({ data }) => {
      setTurf(data);
      setIsLoading(false);
    }).catch(() => {
      setTurf(null);
      setIsLoading(false);
    });
  }, [id]);

  // Fetch slots for selected date
  useEffect(() => {
    if (!id) return;
    turfsApi.getSlotsByDate(id, formatDate(selectedDate)).then(({ data }) => {
      const fetchedSlots = Array.isArray(data) ? data : data.slots ?? [];
      // Initialize with is_locked: false if not present
      setSlots(fetchedSlots.map((s: Slot) => ({ ...s, is_locked: false })));
      setStartSlot(null);
      setHours(1);
    }).catch(() => setSlots([]));
  }, [id, selectedDate]);

  // WebSocket Integration for Slot Locking
  useEffect(() => {
    if (!id || !isAuthenticated || !user) return;

    slotSocketService.connect();
    slotSocketService.joinTurf(id);

    const handleSlotUpdate = (data: { slotId: string; status: 'locked' | 'available'; userId?: string }) => {
      console.log('Slot status update received:', data);
      setSlots((prev) =>
        prev.map((s) => {
          if (s.id === data.slotId) {
            return { 
              ...s, 
              is_locked: data.status === 'locked', 
              locked_by: data.userId 
            };
          }
          return s;
        })
      );
    };

    const handleLockError = (data: { slotId: string, message: string }) => {
      setError(data.message);
      setStartSlot(null);
    };

    slotSocketService.on('slot_update', handleSlotUpdate);
    slotSocketService.on('lock_error', handleLockError);

    return () => {
      slotSocketService.off('slot_update', handleSlotUpdate);
      slotSocketService.off('lock_error', handleLockError);
      // If user leaves the page, we should ideally unlock their held slots
      // but the backend cleanup on disconnect handles it too.
    }
  }, [id, isAuthenticated, user]);

  // Handle slot locking when user picks a start slot
  const handleSlotSelection = (slot: Slot) => {
    if (slot.is_booked || slot.is_locked) return;
    
    // Unlock previous if exists
    if (startSlot && id) {
      slotSocketService.unlockSlot(startSlot.id, user!.id, id);
    }

    setStartSlot(slot);
    setHours(1);

    // Lock new
    if (id && user) {
      slotSocketService.lockSlot(slot.id, user.id, id);
    }
  };

  const changeDate = (delta: number) => {
    setSelectedDate((d) => {
      const next = new Date(d);
      next.setDate(next.getDate() + delta);
      return next;
    });
  };

  // Derive which slots are selected: startSlot + next (hours-1) contiguous available slots
  const selectedSlots = useMemo<Slot[]>(() => {
    if (!startSlot) return [];
    const startIdx = slots.findIndex((s) => s.id === startSlot.id);
    if (startIdx === -1) return [];

    const picked: Slot[] = [];
    let i = startIdx;
    while (picked.length < hours && i < slots.length) {
      const s = slots[i];
      if (s.is_booked) break; // contiguous block must be unbooked
      picked.push(s);
      i++;
    }
    return picked;
  }, [startSlot, hours, slots]);

  // Max hours user can pick from chosen start
  const maxHoursFromStart = useMemo<number>(() => {
    if (!startSlot) return 1;
    const startIdx = slots.findIndex((s) => s.id === startSlot.id);
    if (startIdx === -1) return 1;
    let count = 0;
    let i = startIdx;
    // CONTIGUITY RULE: Must be unbooked AND not locked by someone else
    while (i < slots.length) {
      const s = slots[i];
      if (s.is_booked) break;
      if (s.is_locked && s.locked_by !== user?.id) break;
      count++;
      i++;
    }
    return Math.max(count, 1);
  }, [startSlot, slots, user]);

  // Clamp hours when start changes
  useEffect(() => {
    setHours((h) => Math.min(h, maxHoursFromStart));
  }, [maxHoursFromStart]);

  const totalAmount = turf ? turf.price_per_hour * (selectedSlots.length || hours) : 0;

  const handleBook = async () => {
    if (!isAuthenticated) return navigate('/login');
    if (selectedSlots.length === 0 || !turf) return;
    if (isBooking) return;

    setIsBooking(true);
    setError('');

    const timeoutId = setTimeout(() => {
      setIsBooking(false);
      setError('Connection timed out. Please try again.');
    }, 15000);

    try {
      const { data: booking } = await bookingsApi.create(
        selectedSlots.map((s) => s.id),
        turf.id
      );

      const { data: order } = await paymentsApi.createOrder(booking.id.toString());
      clearTimeout(timeoutId);

      const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_Rg93BzZZquTFKE';

      if (typeof window.Razorpay === 'undefined') {
        setError('Payment gateway (Razorpay) failed to load. Check your internet or ad-blocker.');
        return;
      }

      const options = {
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency,
        name: 'Turfmate Platform',
        description: `Booking at ${turf.name}`,
        order_id: order.id,
        handler: async (response: any) => {
          try {
            await paymentsApi.verify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              bookingId: booking.id.toString()
            });
            setBookingSuccess(true);
            setTimeout(() => navigate(`/squad/${booking.id}`), 2000);
          } catch (err: any) {
            setError(err.response?.data?.error || 'Payment verification failed');
          }
        },
        prefill: {
          name: user?.name,
          contact: user?.phone,
        },
        theme: { color: '#10b981' },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', () => setError('Payment failed or was cancelled.'));
      rzp.open();

    } catch (err: any) {
      clearTimeout(timeoutId);
      console.error('Room creation error:', err);
      const msg = err.response?.data?.error || err.message || 'An unexpected error occurred.';
      setError(msg);
    } finally {
      setIsBooking(false);
    }
  };

  if (isLoading) return (
    <div className="min-h-screen pt-24 flex items-center justify-center">
      <div className="w-16 h-16 border-4 border-turf-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!turf) return (
    <div className="min-h-screen pt-24 flex items-center justify-center text-slate-500 text-xl">
      Turf not found.
    </div>
  );

  return (
    <div className="min-h-screen pt-24 pb-12">
      <AnimatePresence>
        {bookingSuccess && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-neo-yellow/20 backdrop-blur-md"
          >
            <div className="bg-white neo-border neo-shadow-lg p-12 text-center max-w-sm">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="w-20 h-20 bg-neo-yellow neo-border rounded-full flex items-center justify-center mx-auto mb-6"
              >
                <span className="text-4xl font-black text-black">✓</span>
              </motion.div>
              <h2 className="text-3xl font-black text-black uppercase tracking-tighter">Confirmed!</h2>
              <p className="text-black font-bold mt-2">Redirecting to bookings...</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* Back */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-black hover:bg-neo-yellow neo-border neo-shadow px-4 py-2 font-black uppercase text-xs mb-8 transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none bg-white">
          <ChevronLeft size={16} /> Back to explore
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Turf Info + Slot Selection */}
          <div className="lg:col-span-2 space-y-6">
            {/* Hero image */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-72 md:h-96 neo-border neo-shadow relative overflow-hidden"
              style={
                (turf as Turf & { image_url?: string }).image_url
                  ? { backgroundImage: `url(${(turf as Turf & { image_url?: string }).image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              {!(turf as Turf & { image_url?: string }).image_url && (
                <div className="absolute inset-0 bg-neo-yellow">
                  <div className="absolute inset-0 flex items-center justify-center opacity-10">
                    <div className="w-56 h-56 border-8 border-black rounded-full" />
                    <div className="absolute w-full h-2 bg-black" />
                    <div className="absolute h-full w-2 bg-black" />
                  </div>
                </div>
              )}
              {/* Overlay gradient for text legibility */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute bottom-6 left-6">
                <h1 className="text-4xl md:text-5xl font-black text-neo-yellow uppercase tracking-tighter leading-none">{turf.name}</h1>
                <p className="flex items-center gap-2 text-white font-bold mt-2 uppercase tracking-wide text-sm">
                  <MapPin size={16} className="text-neo-yellow" /> {turf.address}
                </p>
              </div>
            </motion.div>

            {/* Description */}
            {turf.description && (
              <motion.div className="bg-white neo-border neo-shadow p-6">
                <h2 className="text-xl font-black text-black uppercase tracking-tight mb-3">About this turf</h2>
                <p className="font-bold text-slate-700 leading-relaxed">{turf.description}</p>
              </motion.div>
            )}

            {/* Owner Info */}
            {(turf.owner_email || turf.owner_phone) && (
              <motion.div className="bg-neo-yellow neo-border neo-shadow p-6">
                <h2 className="text-xl font-black text-black uppercase tracking-tight mb-4">
                   Contact Owner
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {turf.owner_email && (
                    <div className="flex items-center gap-3 p-4 bg-white neo-border neo-shadow transition-all hover:bg-slate-50">
                      <div className="w-10 h-10 bg-black text-neo-yellow flex items-center justify-center">
                        <Mail size={20} />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Email</p>
                        <p className="font-black text-black truncate">{turf.owner_email}</p>
                      </div>
                    </div>
                  )}
                  {turf.owner_phone && (
                    <div className="flex items-center gap-3 p-4 bg-white neo-border neo-shadow transition-all hover:bg-slate-50">
                      <div className="w-10 h-10 bg-black text-neo-yellow flex items-center justify-center">
                        <Phone size={20} />
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Phone</p>
                        <p className="font-black text-black">{turf.owner_phone}</p>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* Slot Selection */}
            <motion.div className="bg-white neo-border neo-shadow p-6">
              <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-3">
                <Calendar size={24} className="text-black" /> Select Start Time
              </h2>

              {/* Date picker */}
              <div className="flex items-center gap-4 mb-8 bg-black p-1 neo-border">
                <button
                  onClick={() => changeDate(-1)}
                  disabled={selectedDate <= new Date(new Date().setHours(0, 0, 0, 0))}
                  className="p-3 bg-white hover:bg-neo-yellow text-black neo-border transition-all disabled:opacity-30 active:translate-x-[2px] active:translate-y-[2px]"
                >
                  <ChevronLeft size={24} />
                </button>
                <div className="flex-1 text-center py-2">
                  <span className="font-black text-white uppercase tracking-tighter text-xl">
                    {selectedDate.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                </div>
                <button 
                  onClick={() => changeDate(1)} 
                  className="p-3 bg-white hover:bg-neo-yellow text-black neo-border transition-all active:translate-x-[2px] active:translate-y-[2px]"
                >
                  <ChevronRight size={24} />
                </button>
              </div>

              {/* Step 1: Pick a start slot */}
              {slots.length === 0 ? (
                <p className="text-center text-slate-400 py-8">No slots available for this date.</p>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-500 mb-3">
                    Step 1 — Pick your start time <span className="text-slate-400 font-normal">(available slots only)</span>
                  </p>
                  <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 mb-8">
                    {slots.map((slot) => {
                      const isSelected = startSlot?.id === slot.id;
                      const isInRange = selectedSlots.some((s) => s.id === slot.id) && !isSelected;
                      return (
                        <motion.button
                          key={slot.id}
                          whileTap={!slot.is_booked && !slot.is_locked ? { x: 2, y: 2 } : {}}
                          onClick={() => handleSlotSelection(slot)}
                          disabled={slot.is_booked || (slot.is_locked && slot.locked_by !== user?.id)}
                          className={`p-4 neo-border font-black transition-all flex flex-col items-center gap-1 relative ${slot.is_booked
                              ? 'bg-slate-100 text-slate-400 opacity-50 cursor-not-allowed'
                              : isSelected
                                ? 'bg-neo-yellow text-black neo-shadow'
                                : slot.is_locked
                                  ? 'bg-amber-100 text-amber-700 border-dashed opacity-80 cursor-not-allowed'
                                  : isInRange
                                    ? 'bg-neo-yellow/30 text-black border-dotted'
                                    : 'bg-white text-black hover:bg-neo-yellow'
                            }`}
                        >
                          <Clock size={14} className={slot.is_booked ? 'text-slate-400' : 'text-black'} />
                          <span className="text-sm uppercase tracking-tighter">{formatTime(slot.start_time)}</span>
                          {slot.is_locked && slot.locked_by !== user?.id && (
                            <span className="text-[10px] font-black uppercase absolute -top-3 left-1 bg-black text-white px-2 py-0.5 neo-border">Held</span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Step 2: Pick hours */}
                  {startSlot && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="mt-4 bg-neo-yellow neo-border neo-shadow p-6"
                    >
                      <p className="text-lg font-black text-black uppercase tracking-tighter mb-4">
                        Step 2 — Duration
                        <span className="text-black/60 font-black ml-2">(Max {maxHoursFromStart}h from start)</span>
                      </p>
                      <div className="flex items-center gap-6">
                        <button
                          onClick={() => setHours((h) => Math.max(1, h - 1))}
                          className="w-14 h-14 bg-white neo-border flex items-center justify-center text-black hover:bg-slate-100 transition-all active:translate-x-[2px] active:translate-y-[2px]"
                        >
                          <Minus size={24} strokeWidth={4} />
                        </button>
                        <div className="flex-1 flex flex-col items-center">
                          <span className="text-6xl font-black text-black leading-none">{selectedSlots.length}</span>
                          <span className="text-black font-black uppercase tracking-widest text-sm">Hours</span>
                        </div>
                        <button
                          onClick={() => setHours((h) => Math.min(maxHoursFromStart, h + 1))}
                          className="w-14 h-14 bg-white neo-border flex items-center justify-center text-black hover:bg-slate-100 transition-all active:translate-x-[2px] active:translate-y-[2px]"
                        >
                          <Plus size={24} strokeWidth={4} />
                        </button>
                      </div>

                      {selectedSlots.length > 0 && (
                        <div className="mt-6 pt-4 border-t-2 border-black/10 flex items-center justify-center gap-3">
                          <div className="bg-white px-4 py-2 neo-border font-black text-sm uppercase">
                            {formatTime(selectedSlots[0].start_time)}
                          </div>
                          <ChevronRight size={20} className="text-black" />
                          <div className="bg-white px-4 py-2 neo-border font-black text-sm uppercase">
                            {formatTime(selectedSlots[selectedSlots.length - 1].end_time)}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </>
              )}
            </motion.div>
          </div>

          {/* Right: Booking Summary */}
          <div className="lg:col-span-1">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white neo-border neo-shadow p-6 sticky top-28"
            >
              <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 border-b-4 border-black pb-2">Booking Summary</h2>

              <div className="space-y-6">
                <div className="flex justify-between items-start">
                  <span className="font-black uppercase text-slate-400 text-xs">Turf</span>
                  <span className="font-black text-black text-right uppercase tracking-tighter leading-tight max-w-[60%]">{turf.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-black uppercase text-slate-400 text-xs">Rate</span>
                  <span className="font-black text-black uppercase">₹{turf.price_per_hour}/hr</span>
                </div>

                <AnimatePresence>
                  {selectedSlots.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-6 bg-slate-50 p-4 neo-border border-dashed"
                    >
                      <div className="flex justify-between">
                        <span className="font-black uppercase text-slate-400 text-xs">Date</span>
                        <span className="font-black text-black uppercase">
                          {selectedDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-black uppercase text-slate-400 text-xs">Time</span>
                        <span className="font-black text-black uppercase">{formatTime(selectedSlots[0].start_time)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-black uppercase text-slate-400 text-xs">Duration</span>
                        <span className="font-black text-black uppercase">{selectedSlots.length} Hours</span>
                      </div>
                      <div className="flex justify-between text-xl font-black pt-4 border-t-4 border-black">
                        <span className="uppercase tracking-tighter">Total</span>
                        <motion.span
                          key={totalAmount}
                          initial={{ scale: 1.1 }}
                          animate={{ scale: 1 }}
                          className="text-neo-yellow-dark [text-shadow:2px_2px_0px_#000]"
                        >
                          ₹{totalAmount}
                        </motion.span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {error && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-red-500 text-sm mt-3 bg-red-50 rounded-xl p-3 text-center">
                  {error}
                </motion.p>
              )}

              <Button
                id="book-now-btn"
                className="w-full mt-8 gap-3 py-5 rounded-none text-black"
                disabled={selectedSlots.length === 0}
                isLoading={isBooking}
                onClick={handleBook}
              >
                <CreditCard size={20} strokeWidth={3} />
                {isAuthenticated
                   ? selectedSlots.length > 0
                     ? `CREATE SQUAD ROOM`
                     : 'SELECT TIME'
                   : 'LOGIN TO BOOK'}
              </Button>

              {!isAuthenticated && (
                <p className="text-xs text-slate-400 text-center mt-3">You need to be logged in to book</p>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TurfDetailPage;
