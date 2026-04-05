import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, LogIn, Calendar, Search, User, LogOut, Building2, Bell } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { cn } from '../utils/cn';
import Button from './ui/Button';
import { useAuth } from '../context/AuthContext';
import { bookingsApi } from '../services/api';

const Navbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const [unreadInvites, setUnreadInvites] = useState(0);

  const isOwner = user?.role === 'owner';

  useEffect(() => {
    if (isAuthenticated && !isOwner) {
      bookingsApi.getMyInvites().then(res => setUnreadInvites(res.data.length)).catch(() => {});
    }
  }, [isAuthenticated, isOwner, location.pathname]); // re-check on nav

  const navLinks = [
    { name: 'Explore', href: '/', icon: <Search size={18} /> },
    ...(isOwner
      ? [{ name: 'Owner Dashboard', href: '/owner', icon: <Building2 size={18} /> }]
      : [{ name: 'My Bookings', href: '/bookings', icon: <Calendar size={18} /> }]
    ),
  ];

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = () => { logout(); navigate('/login'); setIsOpen(false); };

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300 px-4 py-4 md:px-8',
        scrolled ? 'bg-white/80 backdrop-blur-lg shadow-md' : 'bg-transparent'
      )}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 group">
          <motion.div
            whileHover={{ rotate: 15 }}
            className="w-10 h-10 turf-gradient rounded-xl flex items-center justify-center shadow-lg shadow-emerald-200"
          >
            <div className="w-5 h-5 border-2 border-white rounded-full bg-transparent" />
          </motion.div>
          <span className="text-2xl font-black text-obsidian-950 tracking-tight group-hover:text-turf-600 transition-colors">
            Turf<span className="text-turf-500">X</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.href}
              className={cn(
                'flex items-center gap-2 font-bold transition-all hover:text-turf-500',
                isActive(link.href) ? 'text-turf-500' : 'text-obsidian-900'
              )}
            >
              {link.icon}
              {link.name}
            </Link>
          ))}

          {isAuthenticated ? (
            <div className="flex items-center gap-4">
              {!isOwner && (
                <Link to="/notifications" className="relative group p-2 hover:bg-slate-100 rounded-full transition-colors">
                  <Bell className={cn("transition-colors", unreadInvites > 0 ? "text-turf-600 group-hover:animate-swing" : "text-slate-600")} size={20} />
                  {unreadInvites > 0 && (
                    <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white"></span>
                  )}
                </Link>
              )}
              
              <Link to="/profile">
                <div className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-full font-bold text-sm hover:opacity-90 transition-all',
                  isOwner
                    ? 'bg-violet-50 border border-violet-100 text-violet-700 hover:bg-violet-100'
                    : 'bg-turf-50 border border-turf-100 text-turf-700 hover:bg-turf-100'
                )}>
                  {isOwner ? <Building2 size={15} /> : <User size={16} />}
                  {user?.name.split(' ')[0]}
                </div>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-1 text-slate-500">
                <LogOut size={16} /> Logout
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login">
                <Button variant="ghost" size="sm" className="flex items-center gap-2">
                  <LogIn size={18} /> Login
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">Get Started</Button>
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          className="md:hidden text-obsidian-950 hover:text-turf-600 transition-colors"
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden glass mt-4 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="p-6 flex flex-col gap-4">
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  to={link.href}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    'flex items-center gap-3 text-lg font-bold',
                    isActive(link.href) ? 'text-turf-500' : 'text-obsidian-900'
                  )}
                >
                  {link.icon} {link.name}
                </Link>
              ))}
              <hr className="border-slate-100" />
              {isAuthenticated ? (
                <div className="flex flex-col gap-2">
                  {!isOwner && (
                    <Link to="/notifications" onClick={() => setIsOpen(false)} className="flex items-center gap-3 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50 rounded-xl">
                      <Bell size={18} className={unreadInvites > 0 ? "text-turf-600" : ""} />
                      Notifications {unreadInvites > 0 && <span className="bg-rose-500 text-white text-[10px] px-1.5 rounded-full ml-auto">{unreadInvites}</span>}
                    </Link>
                  )}
                  <Link to="/profile" onClick={() => setIsOpen(false)}>
                    <div className={cn(
                      'flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm',
                      isOwner ? 'bg-violet-50 text-violet-700' : 'bg-turf-50 text-turf-700'
                    )}>
                      {isOwner ? <Building2 size={15} /> : <User size={15} />}
                      {user?.name} · {isOwner ? 'Turf Owner' : 'Player'}
                    </div>
                  </Link>
                  <Button variant="ghost" className="w-full justify-start gap-2 text-red-500" onClick={handleLogout}>
                    <LogOut size={20} /> Logout
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <Link to="/login" onClick={() => setIsOpen(false)}>
                    <Button variant="ghost" className="w-full justify-start gap-2"><LogIn size={20} /> Login</Button>
                  </Link>
                  <Link to="/register" onClick={() => setIsOpen(false)}>
                    <Button className="w-full">Get Started</Button>
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
