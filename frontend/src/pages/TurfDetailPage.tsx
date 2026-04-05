import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin, Clock, ChevronLeft, ChevronRight, Calendar, CreditCard, Plus, Minus, Mail, Phone } from 'lucide-react';
import { turfsApi, bookingsApi, paymentsApi } from '../services/api';
import type { Turf, Slot } from '../types/api';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

// Declare Razorpay on window
declare global {
  interface Window { Razorpay: new (opts: Record<string, unknown>) => { open: () => void }; }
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
      setSlots(Array.isArray(data) ? data : data.slots ?? []);
      setStartSlot(null);
      setHours(1);
    }).catch(() => setSlots([]));
  }, [id, selectedDate]);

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
    while (i < slots.length && !slots[i].is_booked) { count++; i++; }
    return Math.max(count, 1);
  }, [startSlot, slots]);

  // Clamp hours when start changes
  useEffect(() => {
    setHours((h) => Math.min(h, maxHoursFromStart));
  }, [maxHoursFromStart]);

  const totalAmount = turf ? turf.price_per_hour * (selectedSlots.length || hours) : 0;

  const handleBook = async () => {
    if (!isAuthenticated) return navigate('/login');
    if (selectedSlots.length === 0 || !turf) return;
    if (isBooking) return; // Prevent double-clicks

    console.log('--- Razorpay Order Lifecycle ---');
    console.log('Step 1: handleBook Start initiated');
    
    setIsBooking(true);
    setError('');

    // Pre-flight: Check if Razorpay SDK is even loaded (could be blocked by CSP or network)
    if (typeof window.Razorpay === 'undefined') {
      setIsBooking(false);
      setError('Payment gateway (Razorpay) failed to load. Please disable ad-blockers or refresh the page.');
      return;
    }

    // Safety timeout: reset button after 20s if something hangs
    const timeoutId = setTimeout(() => {
      setIsBooking(false);
      setError('Connection timed out. Please try again.');
    }, 60000);

    try {
      console.log('--- Razorpay Order Lifecycle ---');
      console.log('Step 0: Pre-flight check passed');

      // 1. Create booking
      console.log('Step 1: Sending POST /api/bookings...', { turfId: turf.id, slots: selectedSlots.length });
      const { data: booking } = await bookingsApi.create(
        selectedSlots.map((s) => s.id),
        turf.id
      );
      console.log('✅ Step 1 Success: Booking created on Server');

      // 2. Create Razorpay order
      const { data: order } = await paymentsApi.createOrder(booking.id);
      console.log('--- Razorpay Order Lifecycle ---');
      console.log('Step 2: Order Created on Backend');
      console.log(`   - Order ID: ${order?.id}`);
      console.log(`   - Amount: ${order?.amount} paise`);
      console.log(`   - Currency: ${order?.currency}`);

      if (!order?.id) {
        throw new Error('Received an invalid payment order from server.');
      }

      // 3. Check Razorpay SDK is available
      if (typeof window.Razorpay === 'undefined') {
        throw new Error('Payment gateway (Razorpay) not loaded. Please refresh and try again.');
      }

      // 4. Build options
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_Rg93BzZZquTFKE',
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'TurfX',
        description: `${turf.name} — ${selectedSlots.length}h`,
        order_id: order.id,
        prefill: { name: user?.name || '', email: user?.email || '' },
        theme: { color: '#22c55e' },
        handler: async (response: any) => {
          console.log('Razorpay response received:', response);
          setIsBooking(true);
          try {
            await paymentsApi.verify({
              bookingId: booking.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            setBookingSuccess(true);
            setTimeout(() => navigate('/bookings'), 2500);
          } catch (verifyErr: any) {
            console.error('Payment verify failed:', verifyErr);
            const msg = verifyErr.response?.data?.error || 'Payment verification failed.';
            setError(msg + ' Please contact support if money was deducted.');
            setIsBooking(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsBooking(false);
          },
        },
      };

      // 5. Open Razorpay
      const rzp = new window.Razorpay(options);
      rzp.open();
      // Only clear the timeout when the modal successfully opens
      clearTimeout(timeoutId);

    } catch (err: any) {
      clearTimeout(timeoutId);
      console.error('Booking flow error:', err);
      const msg = err.response?.data?.error || err.message || 'An unexpected error occurred.';
      setError(msg);
      // Detailed logging for developers
      if (err.response) {
        console.error('Server response error data:', err.response.data);
      }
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
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          >
            <div className="glass rounded-3xl p-12 text-center shadow-2xl">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, delay: 0.1 }}
                className="w-20 h-20 turf-gradient rounded-full flex items-center justify-center mx-auto mb-4"
              >
                <span className="text-4xl text-white">✓</span>
              </motion.div>
              <h2 className="text-2xl font-black text-obsidian-950">Booking Confirmed!</h2>
              <p className="text-slate-500 mt-1">Redirecting to your bookings...</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* Back */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-turf-600 font-semibold mb-6 transition-colors">
          <ChevronLeft size={20} /> Back to explore
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Turf Info + Slot Selection */}
          <div className="lg:col-span-2 space-y-6">
            {/* Hero image */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="h-72 md:h-96 rounded-3xl relative overflow-hidden shadow-2xl shadow-emerald-100"
              style={
                (turf as Turf & { image_url?: string }).image_url
                  ? { backgroundImage: `url(${(turf as Turf & { image_url?: string }).image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : undefined
              }
            >
              {!(turf as Turf & { image_url?: string }).image_url && (
                <div className="absolute inset-0 turf-gradient">
                  <div className="absolute inset-0 flex items-center justify-center opacity-15">
                    <div className="w-56 h-56 border-4 border-white rounded-full" />
                    <div className="absolute w-full h-0.5 bg-white" />
                    <div className="absolute h-full w-0.5 bg-white" />
                  </div>
                </div>
              )}
              {/* Overlay gradient for text legibility */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <div className="absolute bottom-6 left-6">
                <h1 className="text-3xl md:text-4xl font-black text-white drop-shadow-lg">{turf.name}</h1>
                <p className="flex items-center gap-2 text-white/80 mt-1">
                  <MapPin size={16} /> {turf.address}
                </p>
              </div>
            </motion.div>

            {/* Description */}
            {turf.description && (
              <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass rounded-2xl p-6">
                <h2 className="text-lg font-bold text-obsidian-950 mb-2">About this turf</h2>
                <p className="text-slate-600">{turf.description}</p>
              </motion.div>
            )}

            {/* Owner Info */}
            {(turf.owner_email || turf.owner_phone) && (
              <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass rounded-2xl p-6 border border-turf-100 bg-turf-50/30">
                <h2 className="text-lg font-bold text-obsidian-950 mb-4 flex items-center gap-2">
                   Contact Owner
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {turf.owner_email && (
                    <div className="flex items-center gap-3 p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                      <div className="w-9 h-9 bg-turf-50 rounded-lg flex items-center justify-center text-turf-600">
                        <Mail size={18} />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Email</p>
                        <p className="text-sm font-bold text-obsidian-800 truncate">{turf.owner_email}</p>
                      </div>
                    </div>
                  )}
                  {turf.owner_phone && (
                    <div className="flex items-center gap-3 p-3 bg-white rounded-xl shadow-sm border border-slate-100">
                      <div className="w-9 h-9 bg-turf-50 rounded-lg flex items-center justify-center text-turf-600">
                        <Phone size={18} />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Phone</p>
                        <p className="text-sm font-bold text-obsidian-800">{turf.owner_phone}</p>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* Slot Selection */}
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass rounded-2xl p-6">
              <h2 className="text-lg font-bold text-obsidian-950 mb-4 flex items-center gap-2">
                <Calendar size={20} className="text-turf-500" /> Select Start Time
              </h2>

              {/* Date picker */}
              <div className="flex items-center gap-4 mb-5">
                <button
                  onClick={() => changeDate(-1)}
                  disabled={selectedDate <= new Date(new Date().setHours(0, 0, 0, 0))}
                  className="p-2 rounded-xl hover:bg-turf-50 text-slate-500 hover:text-turf-600 transition-colors border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="font-bold text-obsidian-900 flex-1 text-center text-lg">
                  {selectedDate.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                </span>
                <button onClick={() => changeDate(1)} className="p-2 rounded-xl hover:bg-turf-50 text-slate-500 hover:text-turf-600 transition-colors border border-slate-200">
                  <ChevronRight size={20} />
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
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 mb-5">
                    {slots.map((slot) => {
                      const isSelected = startSlot?.id === slot.id;
                      const isInRange = selectedSlots.some((s) => s.id === slot.id) && !isSelected;
                      return (
                        <motion.button
                          key={slot.id}
                          whileHover={!slot.is_booked ? { scale: 1.04 } : {}}
                          whileTap={!slot.is_booked ? { scale: 0.96 } : {}}
                          onClick={() => {
                            if (slot.is_booked) return;
                            setStartSlot(slot);
                            setHours(1);
                          }}
                          disabled={slot.is_booked}
                          className={`p-2.5 rounded-xl text-xs font-bold border-2 transition-all flex flex-col items-center gap-0.5 ${slot.is_booked
                              ? 'bg-slate-100 text-slate-300 border-slate-100 cursor-not-allowed'
                              : isSelected
                                ? 'turf-gradient text-white border-transparent shadow-lg shadow-emerald-200'
                                : isInRange
                                  ? 'bg-turf-100 text-turf-700 border-turf-300'
                                  : 'bg-white text-obsidian-900 border-slate-200 hover:border-turf-400 hover:bg-turf-50'
                            }`}
                        >
                          <Clock size={12} className={slot.is_booked ? 'text-slate-300' : isSelected ? 'text-white' : 'text-turf-500'} />
                          {formatTime(slot.start_time)}
                        </motion.button>
                      );
                    })}
                  </div>

                  {/* Step 2: Pick hours */}
                  {startSlot && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-2 bg-turf-50 border border-turf-100 rounded-2xl p-4"
                    >
                      <p className="text-sm font-bold text-slate-600 mb-3">
                        Step 2 — How many hours?
                        <span className="text-slate-400 font-normal ml-1">(max {maxHoursFromStart}h available)</span>
                      </p>
                      <div className="flex items-center gap-4">
                        <button
                          onClick={() => setHours((h) => Math.max(1, h - 1))}
                          className="w-10 h-10 rounded-xl bg-white border border-turf-200 flex items-center justify-center text-turf-600 hover:bg-turf-100 transition-colors font-bold"
                        >
                          <Minus size={16} />
                        </button>
                        <div className="flex-1 text-center">
                          <span className="text-3xl font-black text-turf-700">{selectedSlots.length}</span>
                          <span className="text-slate-500 font-semibold ml-1">hr{selectedSlots.length !== 1 ? 's' : ''}</span>
                        </div>
                        <button
                          onClick={() => setHours((h) => Math.min(maxHoursFromStart, h + 1))}
                          className="w-10 h-10 rounded-xl bg-white border border-turf-200 flex items-center justify-center text-turf-600 hover:bg-turf-100 transition-colors font-bold"
                        >
                          <Plus size={16} />
                        </button>
                      </div>

                      {selectedSlots.length > 0 && (
                        <p className="text-center text-sm text-slate-500 mt-3 font-medium">
                          {formatTime(selectedSlots[0].start_time)}
                          {selectedSlots.length > 1 && ` → ${formatTime(selectedSlots[selectedSlots.length - 1].end_time)}`}
                        </p>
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
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className="glass rounded-3xl p-6 sticky top-28 shadow-xl"
            >
              <h2 className="text-xl font-black text-obsidian-950 mb-5">Booking Summary</h2>

              <div className="space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Turf</span>
                  <span className="font-bold text-obsidian-900 text-right max-w-[60%]">{turf.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Rate</span>
                  <span className="font-bold text-turf-600">₹{turf.price_per_hour}/hr</span>
                </div>

                <AnimatePresence>
                  {selectedSlots.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3"
                    >
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Date</span>
                        <span className="font-bold text-obsidian-900">
                          {selectedDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Start</span>
                        <span className="font-bold text-obsidian-900">{formatTime(selectedSlots[0].start_time)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">End</span>
                        <span className="font-bold text-obsidian-900">{formatTime(selectedSlots[selectedSlots.length - 1].end_time)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Duration</span>
                        <span className="font-bold text-obsidian-900">{selectedSlots.length} hr{selectedSlots.length !== 1 ? 's' : ''}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">₹{turf.price_per_hour} × {selectedSlots.length}h</span>
                        <span className="font-bold text-obsidian-900">₹{totalAmount}</span>
                      </div>
                      <hr className="border-slate-100" />
                      <div className="flex justify-between">
                        <span className="font-bold text-obsidian-900">Total</span>
                        <motion.span
                          key={totalAmount}
                          initial={{ scale: 1.2, color: '#16a34a' }}
                          animate={{ scale: 1, color: '#16a34a' }}
                          className="text-2xl font-black text-turf-600"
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
                className="w-full mt-6 gap-2"
                disabled={selectedSlots.length === 0}
                isLoading={isBooking}
                onClick={handleBook}
              >
                <CreditCard size={18} />
                {isAuthenticated
                  ? selectedSlots.length > 0
                    ? `Pay ₹${totalAmount} & Book`
                    : 'Select a time slot'
                  : 'Login to Book'}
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
