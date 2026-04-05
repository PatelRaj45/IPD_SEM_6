import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Invalid credentials. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 pt-20">
      {/* Animated background blobs */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-turf-200 rounded-full opacity-30 blur-3xl animate-pulse-slow" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-emerald-200 rounded-full opacity-30 blur-3xl animate-pulse-slow" style={{ animationDelay: '2s' }} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
            className="w-16 h-16 turf-gradient rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-200 mx-auto mb-4"
          >
            <div className="w-8 h-8 border-2 border-white rounded-full" />
          </motion.div>
          <h1 className="text-3xl font-black text-obsidian-950">Welcome back</h1>
          <p className="text-slate-500 mt-1">Sign in to book your perfect turf</p>
        </div>

        {/* Form card */}
        <div className="glass rounded-3xl p-8 shadow-2xl shadow-slate-100">
          <form onSubmit={handleLogin} className="space-y-5">
            <Input
              id="login-email"
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              icon={<Mail size={18} />}
              required
            />
            <div className="relative">
              <Input
                id="login-password"
                label="Password"
                type={showPw ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                icon={<Lock size={18} />}
                required
              />
              <button
                type="button"
                className="absolute right-4 top-[42px] text-slate-400 hover:text-turf-600 transition-colors"
                onClick={() => setShowPw(!showPw)}
              >
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, x: -5 }}
                animate={{ opacity: 1, x: 0 }}
                className="text-sm text-red-500 bg-red-50 border border-red-100 rounded-xl p-3 text-center"
              >
                {error}
              </motion.p>
            )}

            <Button id="login-submit" type="submit" className="w-full mt-2" isLoading={isLoading}>
              Sign In <ArrowRight size={18} className="ml-2" />
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-slate-500">
              Don't have an account?{' '}
              <Link to="/register" className="text-turf-600 font-bold hover:underline">
                Create one
              </Link>
            </p>
          </div>

          {/* Dev hint */}
          <div className="mt-4 p-3 bg-turf-50 border border-turf-100 rounded-xl text-xs text-turf-700 text-center">
            🧪 Try: <strong>user1@test.com</strong> / <strong>password123</strong>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default LoginPage;
