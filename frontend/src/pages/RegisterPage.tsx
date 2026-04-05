import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Mail, Lock, Phone, ArrowRight, Check, Trophy, Building2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

type Step = 0 | 1 | 2;
type Role = 'user' | 'owner';

const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(0);
  const [role, setRole] = useState<Role>('user');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' });

  const update = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((p) => ({ ...p, [field]: e.target.value }));

  const selectRole = (r: Role) => {
    setRole(r);
    setStep(1);
  };

  const goNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email) return setError('Please fill in all fields.');
    setError('');
    setStep(2);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    if (form.password.length < 6) return setError('Password must be at least 6 characters.');
    setError('');
    setIsLoading(true);
    try {
      await register({ name: form.name, email: form.email.trim(), password: form.password, phone: form.phone, role });
      navigate(role === 'owner' ? '/owner' : '/');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string; message?: string } } })?.response?.data?.error
        || (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Registration failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const slideVariants = {
    enter: (dir: number) => ({ x: dir * 60, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir * -60, opacity: 0 }),
  };

  const stepLabels = ['Role', 'Info', 'Password'];

  return (
    <div className="min-h-screen flex items-center justify-center px-4 pt-20 pb-10">
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-turf-200 rounded-full opacity-30 blur-3xl animate-pulse-slow" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-teal-200 rounded-full opacity-20 blur-3xl animate-pulse-slow" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-100 rounded-full opacity-10 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
            className="w-16 h-16 turf-gradient rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-200 mx-auto mb-4"
          >
            <div className="w-8 h-8 border-2 border-white rounded-full" />
          </motion.div>
          <h1 className="text-3xl font-black text-obsidian-950">Join TurfX</h1>
          <p className="text-slate-500 mt-1">
            {step === 0 ? 'How will you use TurfX?' : step === 1 ? 'Tell us about yourself' : 'Secure your account'}
          </p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-3 mb-6">
          {([0, 1, 2] as Step[]).map((s) => (
            <div key={s} className="flex items-center gap-2">
              <motion.div
                animate={{
                  backgroundColor: step > s ? '#22c55e' : step === s ? '#16a34a' : '#e2e8f0',
                  scale: step === s ? 1.15 : 1,
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                style={{ color: step >= s ? 'white' : '#94a3b8' }}
              >
                {step > s ? <Check size={14} /> : stepLabels[s][0]}
              </motion.div>
              {s < 2 && (
                <motion.div
                  animate={{ backgroundColor: step > s ? '#22c55e' : '#e2e8f0' }}
                  className="w-10 h-1 rounded-full"
                />
              )}
            </div>
          ))}
        </div>

        <div className="glass rounded-3xl p-8 shadow-2xl shadow-slate-100 overflow-hidden">
          <AnimatePresence mode="wait" custom={1}>

            {/* ── Step 0: Role Selection ─────────────────────────────── */}
            {step === 0 && (
              <motion.div
                key="step0"
                custom={-1}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.35, ease: 'easeInOut' }}
                className="space-y-4"
              >
                <h2 className="text-xl font-bold text-obsidian-900 mb-4 text-center">I want to...</h2>

                {/* Player Card */}
                <motion.button
                  id="role-player"
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => selectRole('user')}
                  className="w-full text-left p-5 rounded-2xl border-2 border-transparent bg-gradient-to-br from-emerald-50 to-teal-50 hover:border-turf-400 hover:shadow-lg hover:shadow-emerald-100 transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-200 group-hover:shadow-xl transition-shadow flex-shrink-0">
                      <Trophy size={26} className="text-white" />
                    </div>
                    <div>
                      <p className="text-lg font-black text-obsidian-950 group-hover:text-turf-700 transition-colors">
                        Book a Turf
                      </p>
                      <p className="text-sm text-slate-500 mt-0.5">
                        Find and book pitches, join matches, and track your game
                      </p>
                    </div>
                    <ArrowRight
                      size={20}
                      className="ml-auto text-slate-300 group-hover:text-turf-500 group-hover:translate-x-1 transition-all flex-shrink-0"
                    />
                  </div>
                </motion.button>

                {/* Owner Card */}
                <motion.button
                  id="role-owner"
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => selectRole('owner')}
                  className="w-full text-left p-5 rounded-2xl border-2 border-transparent bg-gradient-to-br from-violet-50 to-purple-50 hover:border-violet-400 hover:shadow-lg hover:shadow-violet-100 transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-200 group-hover:shadow-xl transition-shadow flex-shrink-0">
                      <Building2 size={26} className="text-white" />
                    </div>
                    <div>
                      <p className="text-lg font-black text-obsidian-950 group-hover:text-violet-700 transition-colors">
                        List My Turf
                      </p>
                      <p className="text-sm text-slate-500 mt-0.5">
                        Create listings, manage slots, and grow your revenue
                      </p>
                    </div>
                    <ArrowRight
                      size={20}
                      className="ml-auto text-slate-300 group-hover:text-violet-500 group-hover:translate-x-1 transition-all flex-shrink-0"
                    />
                  </div>
                </motion.button>
              </motion.div>
            )}

            {/* ── Step 1: Personal Info ──────────────────────────────── */}
            {step === 1 && (
              <motion.form
                key="step1"
                custom={1}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.35, ease: 'easeInOut' }}
                onSubmit={goNext}
                className="space-y-5"
              >
                <div className="flex items-center gap-3 mb-1">
                  <button type="button" onClick={() => setStep(0)} className="text-slate-400 hover:text-turf-600 transition-colors text-sm font-semibold cursor-pointer">← Back</button>
                  <div>
                    <h2 className="text-xl font-bold text-obsidian-900">Your Info</h2>
                  </div>
                  {/* Role badge */}
                  <span className={`ml-auto px-3 py-1 rounded-full text-xs font-bold border ${role === 'owner' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-turf-50 text-turf-700 border-turf-200'}`}>
                    {role === 'owner' ? '🏢 Owner' : '⚽ Player'}
                  </span>
                </div>
                <Input id="reg-name" label="Full Name" placeholder="John Doe" value={form.name} onChange={update('name')} icon={<User size={18} />} required />
                <Input id="reg-email" label="Email Address" type="email" placeholder="you@example.com" value={form.email} onChange={update('email')} icon={<Mail size={18} />} required />
                <Input id="reg-phone" label="Phone (optional)" type="tel" placeholder="+91 9876543210" value={form.phone} onChange={update('phone')} icon={<Phone size={18} />} />
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <Button id="reg-next" type="submit" className="w-full">Next <ArrowRight size={18} className="ml-2" /></Button>
              </motion.form>
            )}

            {/* ── Step 2: Password ───────────────────────────────────── */}
            {step === 2 && (
              <motion.form
                key="step2"
                custom={1}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.35, ease: 'easeInOut' }}
                onSubmit={handleRegister}
                className="space-y-5"
              >
                <div className="flex items-center gap-3 mb-1">
                  <button type="button" onClick={() => setStep(1)} className="text-slate-400 hover:text-turf-600 transition-colors text-sm font-semibold">← Back</button>
                  <h2 className="text-xl font-bold text-obsidian-900">Set password</h2>
                </div>
                <Input id="reg-password" label="Password" type="password" placeholder="Min 6 characters" value={form.password} onChange={update('password')} icon={<Lock size={18} />} required />
                <Input id="reg-confirm" label="Confirm Password" type="password" placeholder="Repeat password" value={form.confirmPassword} onChange={update('confirmPassword')} icon={<Lock size={18} />} required />
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <Button id="reg-submit" type="submit" className={`w-full ${role === 'owner' ? 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700' : ''}`} isLoading={isLoading}>
                  {role === 'owner' ? 'Create Owner Account' : 'Create Account'}
                </Button>
              </motion.form>
            )}

          </AnimatePresence>

          <div className="mt-5 text-center">
            <p className="text-slate-500">
              Already have an account?{' '}
              <Link to="/login" className="text-turf-600 font-bold hover:underline">Sign in</Link>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default RegisterPage;
