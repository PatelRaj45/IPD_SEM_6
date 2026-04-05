import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, MapPin, Star, ArrowRight, Zap, Filter, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { turfsApi } from '../services/api';
import type { Turf } from '../types/api';
import Button from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';

const SPORT_FILTERS = ['All', 'Football', 'Cricket', 'Badminton', 'Basketball', 'Tennis'];

const TurfCard: React.FC<{ turf: Turf; index: number; isRecommended?: boolean }> = ({ turf, index, isRecommended }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -6, scale: 1.01 }}
      className={`glass rounded-3xl overflow-hidden hover:shadow-2xl transition-all duration-300 cursor-pointer group border ${
        isRecommended ? 'border-turf-400 shadow-xl shadow-turf-50' : 'border-slate-50 shadow-lg shadow-slate-100'
      }`}
    >
      {/* Turf Image */}
      <div className="h-48 relative overflow-hidden bg-slate-100">
        {(turf as any).image_url ? (
          <img src={(turf as any).image_url} alt={turf.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
        ) : (
          <div className="w-full h-full turf-gradient flex items-center justify-center opacity-80">
            <Building2 size={48} className="text-white/50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
        
        {isRecommended && (
          <div className="absolute top-4 left-4">
            <span className="px-3 py-1 bg-turf-500 text-white text-[10px] font-black rounded-full shadow-lg shadow-turf-200 uppercase tracking-widest flex items-center gap-1">
              <Zap size={10} fill="currentColor" /> Recommended for You
            </span>
          </div>
        )}
        
        <div className="absolute top-4 right-4">
          <span className="flex items-center gap-1 px-3 py-1 bg-white/90 backdrop-blur-sm text-amber-600 text-xs font-bold rounded-full shadow-sm">
            <Star size={12} fill="currentColor" /> 4.8
          </span>
        </div>

        <div className="absolute bottom-4 left-4">
          <span className="px-3 py-1 bg-black/40 backdrop-blur-md text-white text-[10px] font-bold rounded-full uppercase tracking-tighter flex items-center gap-1">
            <MapPin size={10} /> {(turf as any).city || 'Unknown City'}
          </span>
        </div>
      </div>

      <div className="p-5">
        <h3 className="text-lg font-black text-obsidian-950 group-hover:text-turf-600 transition-colors line-clamp-1">
          {turf.name}
        </h3>
        <p className="flex items-center gap-1 text-slate-500 text-sm mt-1">
          <MapPin size={14} /> {turf.address}
        </p>
        {turf.description && (
          <p className="text-slate-600 text-xs mt-2 line-clamp-2 leading-relaxed font-medium">
            {turf.description}
          </p>
        )}
        <div className="flex items-center justify-between mt-4">
          <div>
            <span className="text-2xl font-black text-turf-600">
              ₹{Number(turf.price_per_hour).toFixed(0)}
            </span>
            <span className="text-slate-400 text-xs font-bold ml-1">/hr</span>
          </div>
          <Link to={`/turf/${turf.id}`}>
            <Button size="sm" className="rounded-2xl px-4 font-black">
              Book <ArrowRight size={14} className="ml-1" />
            </Button>
          </Link>
        </div>
      </div>
    </motion.div>
  );
};

const HomePage: React.FC = () => {
  const { user } = useAuth();
  const [turfs, setTurfs] = useState<Turf[]>([]);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTurfs = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const params: any = {};
      if (search) params.search = search;
      if (activeFilter !== 'All') params.category = activeFilter;
      
      // If user has city, Pass it for recommendations (handled by backend order by)
      const { data } = await turfsApi.getAll(params);
      setTurfs(Array.isArray(data) ? data : data.turfs ?? []);
    } catch {
      setError('Could not load turfs. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [search, activeFilter]);

  useEffect(() => {
    const t = setTimeout(fetchTurfs, 300);
    return () => clearTimeout(t);
  }, [fetchTurfs]);

  return (
    <div className="min-h-screen pt-24 pb-12 bg-white">
      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] turf-gradient rounded-full opacity-5 blur-3xl" />
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-100 rounded-full text-turf-700 text-xs font-black uppercase tracking-widest mb-6">
              <Zap size={14} fill="currentColor" /> Premium Turf Booking
            </span>
            <h1 className="text-5xl md:text-7xl font-black text-obsidian-950 leading-tight">
              Ready to
              <span className="block bg-gradient-to-r from-turf-500 to-emerald-600 bg-clip-text text-transparent italic">
                Get Your Game On?
              </span>
            </h1>
            <p className="text-slate-400 text-lg sm:text-xl mt-4 max-w-2xl mx-auto font-medium">
              Join thousands of players and book the best multi-sport turfs in your city instantly.
            </p>
          </motion.div>

          {/* Search bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mt-10 flex items-center gap-3 bg-white rounded-[2rem] p-2.5 shadow-2xl shadow-slate-100 border border-slate-100 max-w-2xl mx-auto ring-4 ring-slate-50/50"
          >
            <div className="flex-1 flex items-center gap-3 px-4">
              <Search size={20} className="text-turf-500 flex-shrink-0" />
              <input
                id="turf-search"
                type="text"
                placeholder="Search by name, area or city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full outline-none text-obsidian-900 placeholder:text-slate-400 text-lg bg-transparent font-bold"
              />
            </div>
            <Button className="rounded-2xl px-8 h-12 text-base font-black shadow-lg shadow-turf-100" onClick={fetchTurfs}>
              Find Turf
            </Button>
          </motion.div>

          {/* Sport filters */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-wrap justify-center gap-2.5 mt-8"
          >
            {SPORT_FILTERS.map((f) => (
              <motion.button
                key={f}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setActiveFilter(f)}
                className={`px-6 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider transition-all border ${activeFilter === f
                    ? 'turf-gradient text-white border-transparent shadow-xl shadow-emerald-200'
                    : 'bg-slate-50 text-slate-500 border-slate-100 hover:border-turf-200 hover:bg-white hover:text-turf-600'
                  }`}
              >
                {f}
              </motion.button>
            ))}
          </motion.div>
        </div>
      </div>

      {/* Turfs grid */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 mt-10">
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-slate-100 rounded-[2.5rem] h-80 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-20 glass rounded-[2.5rem]">
            <p className="text-red-500 font-black text-xl">{error}</p>
            <Button className="mt-4" onClick={fetchTurfs}>Retry Loading</Button>
          </div>
        ) : turfs.length === 0 ? (
          <div className="text-center py-32 glass rounded-[2.5rem]">
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Search size={32} className="text-slate-300" />
            </div>
            <p className="text-slate-500 text-2xl font-black">No turfs found matching "{search || activeFilter}"</p>
            <p className="text-slate-400 mt-2 font-medium">Try searching for something else or explore all turfs</p>
            <Button variant="outline" className="mt-8 border-slate-200 rounded-2xl px-8" onClick={() => { setSearch(''); setActiveFilter('All'); }}>
              Clear All Filters
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-8 px-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-turf-500 rounded-xl flex items-center justify-center text-white shadow-lg shadow-turf-100">
                  <Filter size={18} />
                </div>
                <h2 className="text-3xl font-black text-obsidian-950">
                  Available <span className="text-turf-500">Turfs</span>
                </h2>
              </div>
              <span className="px-4 py-2 bg-slate-50 text-slate-500 rounded-xl font-bold text-sm">
                Showing {turfs.length} results
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {turfs.map((turf, i) => (
                <TurfCard 
                  key={turf.id} 
                  turf={turf} 
                  index={i} 
                  isRecommended={(user as any)?.city && (turf as any).city === (user as any).city}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default HomePage;
