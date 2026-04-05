import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  User, Mail, Phone, MapPin, Quote, Lock, 
  Save, Calendar, Building2, ShieldCheck, 
  LogOut, ChevronRight, Settings
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usersApi } from '../services/api';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { Link, useNavigate } from 'react-router-dom';

const ProfilePage: React.FC = () => {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const isOwner = user?.role === 'owner';

  // Profile Form State
  // Profile Form State initialized from user context
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    city: user?.city || '',
    tagline: user?.tagline || '',
  });

  // Sync form with user data when it changes (e.g. after login or update)
  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
        city: user.city || '',
        tagline: user.tagline || '',
      });
    }
  }, [user]);

  // Fetch latest profile on mount
  useEffect(() => {
    usersApi.getProfile()
      .then(({ data }) => updateUser(data))
      .catch(err => console.error('Failed to sync profile:', err));
  }, [updateUser]);

  // Password Form State
  const [passForm, setPassForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await usersApi.updateProfile(profileForm);
      updateUser(data);
      setSuccess('Profile updated successfully! ✨');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passForm.newPassword !== passForm.confirmPassword) {
      return setError('Passwords do not match');
    }
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await usersApi.updatePassword({
        currentPassword: passForm.currentPassword,
        newPassword: passForm.newPassword,
      });
      setSuccess('Password changed successfully! 🔐');
      setPassForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen pt-24 pb-20 bg-[#F8FAFC]">
      {/* Background elements */}
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-turf-100/30 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] bg-violet-100/30 rounded-full blur-[120px]" />
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT COLUMN: Sidebar Card */}
          <div className="lg:col-span-4 space-y-6">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-[2.5rem] p-8 shadow-xl shadow-slate-200/50 border border-slate-100 text-center relative overflow-hidden"
            >
              {/* Decorative accent */}
              <div className={`absolute top-0 left-0 right-0 h-2 ${isOwner ? 'bg-violet-500' : 'bg-turf-500'}`} />
              
              <div className="relative inline-block mt-4">
                <div className={`w-32 h-32 rounded-[2rem] flex items-center justify-center text-white shadow-2xl transition-transform hover:scale-105 duration-300 ${isOwner ? 'bg-gradient-to-br from-violet-500 to-purple-600' : 'bg-gradient-to-br from-turf-500 to-emerald-600'}`}>
                  {isOwner ? <Building2 size={56} /> : <User size={56} />}
                </div>
              </div>

              <div className="mt-6">
                <h2 className="text-2xl font-black text-obsidian-950">{user?.name}</h2>
                <div className="flex items-center justify-center gap-2 mt-2">
                  <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${isOwner ? 'bg-violet-50 text-violet-700 border-violet-100' : 'bg-turf-50 text-turf-700 border-turf-100'}`}>
                    <ShieldCheck size={12} /> {user?.role}
                  </span>
                </div>
              </div>

              <div className="mt-8 space-y-3">
                <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-left">
                  <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-slate-400">
                    <Mail size={18} />
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Email Address</p>
                    <p className="text-sm font-bold text-obsidian-800 truncate">{user?.email}</p>
                  </div>
                </div>
                {profileForm.city && (
                  <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 text-left">
                    <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-slate-400">
                      <MapPin size={18} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Location</p>
                      <p className="text-sm font-bold text-obsidian-800">{profileForm.city}</p>
                    </div>
                  </div>
                )}
              </div>

              {profileForm.tagline && (
                <div className="mt-8 relative pt-6 text-center">
                  <Quote size={24} className="absolute top-0 left-1/2 -translate-x-1/2 text-slate-100" />
                  <p className="text-slate-500 italic text-sm font-medium leading-relaxed px-4">
                    "{profileForm.tagline}"
                  </p>
                </div>
              )}

              <div className="mt-10 pt-8 border-t border-slate-50 flex flex-col gap-3">
                <Link to={isOwner ? "/owner" : "/bookings"}>
                  <Button variant="outline" className="w-full justify-between group rounded-2xl h-14">
                    <span className="flex items-center gap-2">
                      {isOwner ? <Building2 size={18} /> : <Calendar size={18} />}
                      {isOwner ? "Manage My Turfs" : "My Bookings"}
                    </span>
                    <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
                  </Button>
                </Link>
                <button 
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 p-3 text-red-500 font-bold hover:bg-red-50 rounded-2xl transition-colors mt-2"
                >
                  <LogOut size={18} /> Logout Account
                </button>
              </div>
            </motion.div>
          </div>

          {/* RIGHT COLUMN: Settings Sections */}
          <div className="lg:col-span-8 space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-white rounded-2xl shadow-md flex items-center justify-center text-turf-600 border border-slate-50">
                  <Settings size={22} />
                </div>
                <div>
                  <h1 className="text-3xl font-black text-obsidian-950">Profile Settings</h1>
                  <p className="text-slate-500 font-medium">Update your personal information and security</p>
                </div>
              </div>

              {(success || error) && (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className={`p-5 rounded-3xl font-bold text-sm mb-6 flex items-center gap-3 ${
                    success ? 'bg-turf-50 text-turf-800 border border-turf-100' : 'bg-red-50 text-red-800 border border-red-100'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${success ? 'bg-turf-100' : 'bg-red-100'}`}>
                    {success ? '✓' : '!'}
                  </div>
                  {success || error}
                </motion.div>
              )}

              <div className="space-y-8">
                {/* Account Info Form */}
                <section className="bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-xl shadow-slate-200/40 border border-slate-50">
                  <h3 className="text-xl font-black text-obsidian-900 mb-8 flex items-center gap-3">
                    <User size={22} className="text-turf-500" /> Basic Information
                  </h3>
                  <form onSubmit={handleProfileUpdate} className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <Input
                        label="Full Name"
                        value={profileForm.name}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                        icon={<User size={18} />}
                        required
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                      <Input
                        label="Phone Number"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        icon={<Phone size={18} />}
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <Input
                        label="City"
                        placeholder="e.g. Mumbai, Bangalore"
                        value={profileForm.city}
                        onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                        icon={<MapPin size={18} />}
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                      <Input
                        label="Tagline (Public display)"
                        placeholder="e.g. Born to play!"
                        value={profileForm.tagline}
                        onChange={(e) => setProfileForm({ ...profileForm, tagline: e.target.value })}
                        icon={<Quote size={18} />}
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                    </div>
                    <div className="pt-4 flex justify-end">
                      <Button type="submit" isLoading={loading} className="px-10 h-14 rounded-2xl text-base font-black shadow-xl shadow-turf-200/50">
                        <Save size={20} className="mr-2" /> Save Changes
                      </Button>
                    </div>
                  </form>
                </section>

                {/* Password Form */}
                <section className="bg-white rounded-[2.5rem] p-8 sm:p-10 shadow-xl shadow-slate-200/40 border border-slate-50">
                  <h3 className="text-xl font-black text-obsidian-900 mb-8 flex items-center gap-3">
                    <Lock size={22} className="text-amber-500" /> Security & Privacy
                  </h3>
                  <form onSubmit={handlePasswordUpdate} className="space-y-6">
                    <div className="max-w-md">
                      <Input
                        label="Current Password"
                        type="password"
                        placeholder="••••••••"
                        value={passForm.currentPassword}
                        onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
                        icon={<Lock size={18} />}
                        required
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <Input
                        label="New Password"
                        type="password"
                        placeholder="New Password"
                        value={passForm.newPassword}
                        onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
                        icon={<ShieldCheck size={18} />}
                        required
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                      <Input
                        label="Confirm New Password"
                        type="password"
                        placeholder="Confirm"
                        value={passForm.confirmPassword}
                        onChange={(e) => setPassForm({ ...passForm, confirmPassword: e.target.value })}
                        icon={<ShieldCheck size={18} />}
                        required
                        className="bg-slate-50 border-transparent focus:bg-white"
                      />
                    </div>
                    <div className="pt-4 flex justify-end">
                      <Button 
                        type="submit" 
                        variant="ghost" 
                        isLoading={loading} 
                        className="text-amber-600 hover:bg-amber-50 font-black h-14 px-8 rounded-2xl"
                      >
                        <Lock size={20} className="mr-2" /> Update Password
                      </Button>
                    </div>
                  </form>
                </section>
              </div>
            </motion.div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
