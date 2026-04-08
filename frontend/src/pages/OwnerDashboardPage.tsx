import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, Plus, Calendar, TrendingUp, LogOut,
  MapPin, DollarSign, Users, Clock, CheckCircle, XCircle,
  AlertCircle, Loader2, ArrowLeft, Zap, Settings, BarChart3, ImagePlus, X, Edit3
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { ownerApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import type { Turf } from '../types/api';

type Tab = 'turfs' | 'slots' | 'revenue';

interface RevenueData {
  totalRevenue: number;
  totalBookings: number;
  confirmedBookings: number;
  recentBookings: Array<{
    id: string;
    amount: number;
    status: string;
    created_at: string;
    turf_name: string;
    address: string;
  }>;
  turfStats: Array<{
    turf_id: string;
    turf_name: string;
    address: string;
    total_bookings: number;
    total_revenue: number;
    confirmed_bookings: number;
  }>;
}

const statusConfig: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  confirmed: { label: 'Confirmed', icon: <CheckCircle size={14} />, cls: 'bg-turf-50 text-turf-700 border-turf-200' },
  pending: { label: 'Pending', icon: <AlertCircle size={14} />, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  cancelled: { label: 'Cancelled', icon: <XCircle size={14} />, cls: 'bg-red-50 text-red-700 border-red-200' },
  completed: { label: 'Completed', icon: <CheckCircle size={14} />, cls: 'bg-slate-50 text-slate-500 border-slate-200' },
  checked_in: { label: 'Checked In', icon: <CheckCircle size={14} />, cls: 'bg-blue-50 text-blue-700 border-blue-200' },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Sub-components ─────────────────────────────────────────────────────────────

const StatCard: React.FC<{
  label: string;
  value: string | number;
  icon: React.ReactNode;
  gradient: string;
  delay?: number;
}> = ({ label, value, icon, gradient, delay = 0 }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
    className={`${gradient} rounded-2xl p-5 relative overflow-hidden`}
  >
    <div className="absolute top-0 right-0 w-24 h-24 rounded-full opacity-10 bg-white -translate-y-6 translate-x-6" />
    <div className="relative z-10">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-bold uppercase tracking-widest opacity-80">{label}</p>
        <div className="opacity-70">{icon}</div>
      </div>
      <p className="text-3xl font-black">{value}</p>
    </div>
  </motion.div>
);

// ── Turfs Tab ──────────────────────────────────────────────────────────────────

const TurfsTab: React.FC = () => {
  const [turfs, setTurfs] = useState<Turf[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTurf, setEditingTurf] = useState<Turf | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [form, setForm] = useState({ name: '', address: '', pricePerHour: '', description: '', city: '' });
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);

  useEffect(() => {
    ownerApi.getMyTurfs()
      .then(({ data }) => setTurfs(Array.isArray(data) ? data : []))
      .catch(() => setTurfs([]))
      .finally(() => setLoading(false));
  }, []);

  const update = (f: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [f]: e.target.value }));

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setFormError('Image must be under 5 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setImagePreview(result);
      setImageBase64(result);
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => { setImagePreview(null); setImageBase64(null); };

  const handleEdit = (turf: Turf) => {
    setEditingTurf(turf);
    setForm({
      name: turf.name,
      address: turf.address,
      pricePerHour: String(turf.price_per_hour),
      description: turf.description || '',
      city: turf.city || '',
    });
    setImagePreview(turf.image_url || null);
    setShowForm(true);
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.address || !form.pricePerHour) {
      return setFormError('Name, address and price are required.');
    }
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        address: form.address,
        pricePerHour: Number(form.pricePerHour),
        description: form.description,
        imageUrl: imageBase64 || undefined,
        city: form.city,
      };

      if (editingTurf) {
        const { data } = await ownerApi.updateTurf(editingTurf.id, payload);
        setTurfs((prev) => prev.map((t) => (t.id === data.id ? data : t)));
        setSuccessMsg('Turf updated successfully! 🛠️');
      } else {
        const { data } = await ownerApi.createTurf(payload);
        setTurfs((prev) => [data, ...prev]);
        setSuccessMsg('Turf created successfully! 🎉');
      }

      setForm({ name: '', address: '', pricePerHour: '', description: '', city: '' });
      setImagePreview(null);
      setImageBase64(null);
      setShowForm(false);
      setEditingTurf(null);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setFormError(msg || `Failed to ${editingTurf ? 'update' : 'create'} turf.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-obsidian-950">My Turfs</h2>
          <p className="text-slate-500 text-sm mt-0.5">{turfs.length} listing{turfs.length !== 1 ? 's' : ''}</p>
        </div>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => { 
            if (showForm && editingTurf) {
              setEditingTurf(null);
              setForm({ name: '', address: '', pricePerHour: '', description: '', city: '' });
              setImagePreview(null);
            }
            setShowForm(!showForm); 
            setFormError(''); 
          }}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-lg ${
            showForm
              ? 'bg-slate-100 text-slate-700 shadow-none'
              : 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-violet-200'
          }`}
        >
          {showForm ? <ArrowLeft size={16} /> : <Plus size={16} />}
          {showForm ? 'Cancel' : 'Add Turf'}
        </motion.button>
      </div>

      {successMsg && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="bg-turf-50 border border-turf-200 text-turf-700 px-4 py-3 rounded-xl font-semibold text-sm"
        >
          {successMsg}
        </motion.div>
      )}

      {/* Create/Edit Turf Form */}
      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            onSubmit={handleSubmit}
            className="glass rounded-2xl p-6 border border-violet-100 space-y-4 overflow-hidden"
          >
            <h3 className="text-lg font-black text-obsidian-900 flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg flex items-center justify-center">
                {editingTurf ? <Edit3 size={16} className="text-white" /> : <Plus size={16} className="text-white" />}
              </div>
              {editingTurf ? `Edit: ${editingTurf.name}` : 'New Turf Listing'}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input id="turf-name" label="Turf Name" placeholder="Green Pitch Arena" value={form.name} onChange={update('name')} icon={<Building2 size={16} />} required />
              <Input id="turf-price" label="Price per Hour (₹)" type="number" placeholder="500" value={form.pricePerHour} onChange={update('pricePerHour')} icon={<DollarSign size={16} />} required />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input id="turf-address" label="Address" placeholder="123, Sports Complex, Mumbai" value={form.address} onChange={update('address')} icon={<MapPin size={16} />} required />
              <Input id="turf-city" label="City" placeholder="Mumbai" value={form.city} onChange={update('city')} icon={<MapPin size={16} />} required />
            </div>

            {/* Image Upload */}
            <div className="flex flex-col gap-1">
              <label className="text-sm font-bold text-obsidian-700">Turf Photo</label>
              {imagePreview ? (
                <div className="relative w-full h-40 rounded-xl overflow-hidden border border-violet-200">
                  <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={clearImage}
                    className="absolute top-2 right-2 w-7 h-7 bg-black/50 rounded-full flex items-center justify-center text-white hover:bg-black/70 transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="turf-image"
                  className="flex flex-col items-center justify-center gap-2 w-full h-32 rounded-xl border-2 border-dashed border-violet-200 bg-violet-50 hover:border-violet-400 hover:bg-violet-100 cursor-pointer transition-all"
                >
                  <ImagePlus size={24} className="text-violet-400" />
                  <p className="text-sm text-violet-600 font-semibold">Click to upload photo</p>
                  <p className="text-xs text-slate-400">JPG, PNG, WEBP — max 5 MB</p>
                  <input
                    id="turf-image"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageChange}
                  />
                </label>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-bold text-obsidian-700">Description (e.g. Football, Cricket, Badminton...)</label>
              <textarea
                id="turf-desc"
                value={form.description}
                onChange={update('description')}
                placeholder="Describe your turf — surface type, facilities, sports (Football, Cricket...)"
                rows={3}
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 resize-none placeholder:text-slate-400"
              />
            </div>

            {formError && <p className="text-sm text-red-500">{formError}</p>}

            <Button id="turf-submit" type="submit" isLoading={submitting} className="w-full bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700">
              {editingTurf ? 'Update Turf Listing' : 'Create Turf Listing'}
            </Button>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Turf List */}
      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-slate-100 rounded-2xl h-24 animate-pulse" />
          ))}
        </div>
      ) : turfs.length === 0 ? (
        <div className="text-center py-16 glass rounded-2xl">
          <Building2 size={40} className="mx-auto text-slate-300 mb-4" />
          <p className="text-slate-400 font-semibold text-lg">No turfs yet</p>
          <p className="text-slate-400 text-sm mt-1">Click "Add Turf" to create your first listing</p>
        </div>
      ) : (
        <div className="space-y-3">
          {turfs.map((turf, i) => (
            <motion.div
              key={turf.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              whileHover={{ y: -2 }}
              className="glass rounded-2xl p-5 flex items-center justify-between gap-4 hover:shadow-lg hover:shadow-violet-50 transition-shadow"
            >
              <div className="flex items-center gap-4">
                {turf.image_url ? (
                  <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 shadow-md">
                    <img
                      src={turf.image_url}
                      alt={turf.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-md shadow-violet-200">
                    <Building2 size={20} className="text-white" />
                  </div>
                )}
                <div>
                  <h3 className="font-black text-obsidian-950">{turf.name}</h3>
                  <div className="flex flex-col">
                    <p className="text-slate-500 text-xs flex items-center gap-1 mt-0.5">
                      <MapPin size={12} /> {turf.address}
                    </p>
                    <p className="text-violet-600 text-[10px] font-bold uppercase tracking-wider mt-0.5">
                      📍 {turf.city || 'Unknown City'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 mr-2">
                  <span className={`text-[10px] font-black uppercase tracking-widest ${turf.is_active ? 'text-turf-600' : 'text-slate-400'}`}>
                    {turf.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    onClick={async () => {
                      try {
                        const { data } = await ownerApi.toggleTurfStatus(turf.id, !turf.is_active);
                        setTurfs((prev) => prev.map((t) => (t.id === data.id ? data : t)));
                      } catch (err) {
                        console.error('Failed to toggle status', err);
                      }
                    }}
                    className={`w-10 h-5 rounded-full relative transition-colors duration-200 focus:outline-none ${
                      turf.is_active ? 'bg-turf-500' : 'bg-slate-300'
                    }`}
                  >
                    <motion.div
                      animate={{ x: turf.is_active ? 20 : 2 }}
                      className="absolute top-1 w-3 h-3 bg-white rounded-full shadow-sm"
                    />
                  </button>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-black text-violet-700 text-lg">₹{turf.price_per_hour}<span className="text-xs font-semibold text-slate-400">/hr</span></p>
                </div>
                <button
                  onClick={() => handleEdit(turf)}
                  className="p-2.5 rounded-xl bg-slate-50 text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-all border border-transparent hover:border-violet-100"
                  title="Edit Turf"
                >
                  <Edit3 size={18} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Slots Tab ──────────────────────────────────────────────────────────────────

const SlotsTab: React.FC = () => {
  const [turfs, setTurfs] = useState<Turf[]>([]);
  const [loadingTurfs, setLoadingTurfs] = useState(true);
  const [selectedTurf, setSelectedTurf] = useState<Turf | null>(null);
  const [mode, setMode] = useState<'auto' | 'custom'>('auto');
  const [days, setDays] = useState('30');
  const [date, setDate] = useState('');
  const [startHour, setStartHour] = useState('6');
  const [endHour, setEndHour] = useState('22');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    ownerApi.getMyTurfs()
      .then(({ data }) => setTurfs(Array.isArray(data) ? data : []))
      .catch(() => setTurfs([]))
      .finally(() => setLoadingTurfs(false));
  }, []);

  const handleGenerate = async () => {
    if (!selectedTurf) return;
    setSubmitting(true);
    setResult(null);
    try {
      const { data } = await ownerApi.generateSlots(selectedTurf.id, Number(days));
      setResult({ success: true, message: `Generated ${data.created ?? data.count ?? ''} slots for the next ${days} days!` });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setResult({ success: false, message: msg || 'Failed to generate slots.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustom = async () => {
    if (!selectedTurf || !date) return;
    setSubmitting(true);
    setResult(null);
    try {
      const { data } = await ownerApi.createCustomSlots(selectedTurf.id, {
        date,
        startHour: Number(startHour),
        endHour: Number(endHour),
      });
      setResult({ success: true, message: `Created ${data.created ?? data.count ?? ''} slots for ${date}!` });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setResult({ success: false, message: msg || 'Failed to create slots.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black text-obsidian-950">Manage Slots</h2>
        <p className="text-slate-500 text-sm mt-0.5">Generate or customize booking slots for your turfs</p>
      </div>

      {loadingTurfs ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 size={28} className="animate-spin text-turf-500" />
        </div>
      ) : turfs.length === 0 ? (
        <div className="text-center py-16 glass rounded-2xl">
          <Calendar size={40} className="mx-auto text-slate-300 mb-4" />
          <p className="text-slate-400 font-semibold">Create a turf first to manage slots</p>
        </div>
      ) : (
        <>
          {/* Turf Selector */}
          <div>
            <p className="text-sm font-bold text-obsidian-700 mb-3">Select Turf</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {turfs.map((t) => (
                <motion.button
                  key={t.id}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => { setSelectedTurf(t); setResult(null); }}
                  className={`text-left p-4 rounded-xl border-2 transition-all ${
                    selectedTurf?.id === t.id
                      ? 'border-turf-500 bg-turf-50 shadow-md shadow-turf-100'
                      : 'border-slate-200 bg-white hover:border-turf-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${selectedTurf?.id === t.id ? 'bg-turf-500' : 'bg-slate-100'}`}>
                      <Building2 size={16} className={selectedTurf?.id === t.id ? 'text-white' : 'text-slate-500'} />
                    </div>
                    <div>
                      <p className="font-bold text-obsidian-900 text-sm">{t.name}</p>
                      <p className="text-slate-400 text-xs">{t.address}</p>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

          {selectedTurf && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center gap-2 text-turf-700 font-bold mb-1">
                <Settings size={16} /> Slot Configuration — {selectedTurf.name}
              </div>

              {/* Mode Toggle */}
              <div className="flex gap-2 bg-slate-100 p-1 rounded-xl w-fit">
                {(['auto', 'custom'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => { setMode(m); setResult(null); }}
                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                      mode === m ? 'bg-white text-obsidian-900 shadow-sm' : 'text-slate-500 hover:text-obsidian-700'
                    }`}
                  >
                    {m === 'auto' ? '⚡ Auto Generate' : '🎯 Custom Slots'}
                  </button>
                ))}
              </div>

              {mode === 'auto' ? (
                <div className="space-y-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-bold text-obsidian-700">Generate for next <span className="text-turf-600">{days}</span> days</label>
                    <input
                      type="range"
                      min={7}
                      max={90}
                      value={days}
                      onChange={(e) => setDays(e.target.value)}
                      className="accent-turf-500"
                    />
                    <div className="flex justify-between text-xs text-slate-400">
                      <span>7 days</span>
                      <span>90 days</span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-500">
                    This will create hourly slots from <strong>6 AM – 10 PM</strong> for the next <strong>{days} days</strong>, skipping already-created slots.
                  </p>
                  <Button id="gen-slots" onClick={handleGenerate} isLoading={submitting} className="w-full gap-2">
                    <Zap size={16} /> Generate {days}-Day Slots
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-3">
                      <label className="text-sm font-bold text-obsidian-700 mb-1 block">Date</label>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        min={new Date().toISOString().split('T')[0]}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-turf-400"
                      />
                    </div>
                    <div>
                      <label className="text-sm font-bold text-obsidian-700 mb-1 block">Start Hour</label>
                      <select
                        value={startHour}
                        onChange={(e) => setStartHour(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-turf-400"
                      >
                        {Array.from({ length: 18 }, (_, i) => i + 5).map((h) => (
                           <option key={h} value={h}>{h}:00 ({h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-bold text-obsidian-700 mb-1 block">End Hour</label>
                      <select
                        value={endHour}
                        onChange={(e) => setEndHour(e.target.value)}
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-turf-400"
                      >
                        {Array.from({ length: 18 }, (_, i) => i + 6).map((h) => (
                          <option key={h} value={h}>{h}:00 ({h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-bold text-obsidian-700 mb-1 block">Duration</label>
                      <div className="px-4 py-3 rounded-xl border border-slate-100 bg-slate-50 text-sm text-slate-600 font-semibold">
                        {Number(endHour) - Number(startHour)} hrs → {Number(endHour) - Number(startHour)} slots
                      </div>
                    </div>
                  </div>
                  <Button id="custom-slots" onClick={handleCustom} isLoading={submitting} className="w-full gap-2" disabled={!date}>
                    <Calendar size={16} /> Create Custom Slots
                  </Button>
                </div>
              )}

              <AnimatePresence>
                {result && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`px-4 py-3 rounded-xl text-sm font-semibold ${
                      result.success
                        ? 'bg-turf-50 text-turf-700 border border-turf-200'
                        : 'bg-red-50 text-red-600 border border-red-200'
                    }`}
                  >
                    {result.success ? '✅' : '❌'} {result.message}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
};

// ── Revenue Tab ────────────────────────────────────────────────────────────────

const RevenueTab: React.FC = () => {
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ownerApi.getRevenue()
      .then(({ data: d }) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={32} className="animate-spin text-turf-500" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-20 glass rounded-2xl">
        <BarChart3 size={40} className="mx-auto text-slate-300 mb-4" />
        <p className="text-slate-400 font-semibold">Could not load revenue data</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black text-obsidian-950">Revenue Overview</h2>
        <p className="text-slate-500 text-sm mt-0.5">Earnings and booking statistics across all your turfs</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Revenue"
          value={`₹${data.totalRevenue.toLocaleString('en-IN')}`}
          icon={<TrendingUp size={20} className="text-white" />}
          gradient="bg-gradient-to-br from-turf-500 to-emerald-600 text-white"
          delay={0}
        />
        <StatCard
          label="Total Bookings"
          value={data.totalBookings}
          icon={<Users size={20} className="text-white" />}
          gradient="bg-gradient-to-br from-violet-500 to-purple-600 text-white"
          delay={0.08}
        />
        <StatCard
          label="Confirmed"
          value={data.confirmedBookings}
          icon={<CheckCircle size={20} className="text-white" />}
          gradient="bg-gradient-to-br from-blue-500 to-cyan-600 text-white"
          delay={0.16}
        />
      </div>

      {/* Per-Turf Breakdown */}
      {data.turfStats.length > 0 && (
        <div className="glass rounded-2xl p-6 space-y-4">
          <h3 className="font-black text-obsidian-900 text-lg flex items-center gap-2">
            <Building2 size={18} className="text-violet-500" /> Per-Turf Breakdown
          </h3>
          <div className="space-y-3">
            {data.turfStats.map((t) => {
              const pct = data.totalRevenue > 0 ? (t.total_revenue / data.totalRevenue) * 100 : 0;
              return (
                <motion.div
                  key={t.turf_id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="p-4 bg-slate-50 rounded-xl"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="font-black text-obsidian-900">{t.turf_name}</p>
                      <p className="text-xs text-slate-400 flex items-center gap-1">
                        <MapPin size={10} /> {t.address}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-turf-700">₹{t.total_revenue.toLocaleString('en-IN')}</p>
                      <p className="text-xs text-slate-400">{t.confirmed_bookings}/{t.total_bookings} confirmed</p>
                    </div>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, ease: 'easeOut' }}
                      className="h-full bg-gradient-to-r from-turf-400 to-emerald-500 rounded-full"
                    />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{pct.toFixed(1)}% of total revenue</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Bookings */}
      {data.recentBookings.length > 0 && (
        <div className="glass rounded-2xl p-6 space-y-4">
          <h3 className="font-black text-obsidian-900 text-lg flex items-center gap-2">
            <Clock size={18} className="text-turf-500" /> Recent Bookings
          </h3>
          <div className="space-y-2">
            {data.recentBookings.map((b, i) => {
              const sc = statusConfig[b.status] ?? statusConfig.pending;
              return (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${sc.cls}`}>
                      {sc.icon} {sc.label}
                    </span>
                    <div>
                      <p className="font-bold text-obsidian-900 text-sm">{b.turf_name}</p>
                      <p className="text-xs text-slate-400">{formatDate(b.created_at)}</p>
                    </div>
                  </div>
                  <p className="font-black text-turf-700">₹{Number(b.amount).toFixed(0)}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {data.totalBookings === 0 && (
        <div className="text-center py-16 glass rounded-2xl">
          <BarChart3 size={40} className="mx-auto text-slate-300 mb-4" />
          <p className="text-slate-400 font-semibold">No bookings yet</p>
          <p className="text-slate-400 text-sm mt-1">Revenue will appear here once players book your turfs</p>
        </div>
      )}
    </div>
  );
};

// ── Main Page ──────────────────────────────────────────────────────────────────

const OwnerDashboardPage: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('turfs');

  useEffect(() => {
    if (!isAuthenticated) { navigate('/login'); return; }
    if (user && user.role !== 'owner') { navigate('/'); }
  }, [isAuthenticated, user, navigate]);

  const handleLogout = () => { logout(); navigate('/login'); };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'turfs', label: 'My Turfs', icon: <Building2 size={17} /> },
    { id: 'slots', label: 'Manage Slots', icon: <Calendar size={17} /> },
    { id: 'revenue', label: 'Revenue', icon: <TrendingUp size={17} /> },
  ];

  return (
    <div className="min-h-screen pt-24 pb-12">
      {/* Background blobs */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-violet-200 rounded-full opacity-20 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-turf-200 rounded-full opacity-15 blur-3xl" />
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-8 space-y-6">

        {/* Profile Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-neo-yellow neo-border neo-shadow-lg p-6 mb-8"
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-black neo-border rounded-2xl flex items-center justify-center shadow-[4px_4px_0_0_rgba(0,0,0,0.15)] flex-shrink-0">
                <Building2 size={28} className="text-neo-yellow" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-black uppercase tracking-tighter leading-none">{user?.name}</h1>
                <p className="text-black/60 text-xs font-bold mt-1">{user?.email}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 bg-black text-neo-yellow text-[10px] font-black rounded-sm border border-black uppercase tracking-widest">
                    🏢 Turf Owner
                  </span>
                  {user?.city && (
                    <span className="px-3 py-1 bg-white text-black text-[10px] font-black rounded-sm border-2 border-black uppercase tracking-widest">
                      📍 {user.city}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/">
                <Button variant="outline" size="sm" className="bg-white border-2 border-black text-black font-black hover:bg-slate-50 shadow-[2px_2px_0_0_#000]">Explore</Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout} className="text-red-600 font-bold gap-1 bg-transparent border-0 hover:bg-red-50">
                <LogOut size={15} /> Logout
              </Button>
            </div>
          </div>
        </motion.div>

        {/* Financial Setup Alert */}
        {user?.role === 'owner' && (!user.upi_id && !user.bank_account_no) && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-red-500 text-white neo-border neo-shadow p-5 flex flex-col md:flex-row items-center justify-between gap-4 border-l-8 border-l-black"
          >
            <div className="flex items-center gap-4">
              <div className="bg-black p-3 rounded-full">
                <Zap size={24} className="text-neo-yellow animate-pulse" />
              </div>
              <div>
                <h4 className="font-black uppercase tracking-tighter text-lg">Payout Configuration Required</h4>
                <p className="text-xs font-bold opacity-90 uppercase">Payments from bookings cannot be processed until you add your bank or UPI details.</p>
              </div>
            </div>
            <Link to="/profile">
              <Button className="bg-black text-white hover:bg-slate-900 border-2 border-white px-6 font-black uppercase tracking-widest text-[10px] h-11">
                Setup Payouts
              </Button>
            </Link>
          </motion.div>
        )}

        {/* Tab Bar */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex gap-4 p-1 rounded-sm overflow-x-auto pb-2 no-scrollbar"
        >
          {tabs.map((tab) => (
            <motion.button
              key={tab.id}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 min-w-[120px] flex items-center justify-center gap-2 py-3 px-4 rounded-sm text-[10px] font-black uppercase tracking-widest transition-all border-2 ${
                activeTab === tab.id
                  ? 'bg-neo-yellow text-black border-black shadow-[4px_4px_0_0_#000]'
                  : 'bg-white text-black/50 border-slate-200 hover:border-black hover:text-black'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </motion.button>
          ))}
        </motion.div>

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            {activeTab === 'turfs' && <TurfsTab />}
            {activeTab === 'slots' && <SlotsTab />}
            {activeTab === 'revenue' && <RevenueTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

export default OwnerDashboardPage;
