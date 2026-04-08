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
      className={`bg-white rounded-none overflow-hidden hover:shadow-none transition-all duration-300 cursor-pointer group border-4 border-black ${
        isRecommended ? 'shadow-[8px_8px_0_0_#FFF] bg-emerald-400' : 'shadow-[8px_8px_0_0_#000]'
      }`}
    >
      {/* Turf Image */}
      <div className="h-48 relative overflow-hidden bg-black border-b-4 border-black">
        {(turf as any).image_url ? (
          <img src={(turf as any).image_url} alt={turf.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-neo-yellow opacity-80">
            <Building2 size={48} className="text-black/50" />
          </div>
        )}
        
        {isRecommended && (
          <div className="absolute top-4 left-4">
            <span className="px-3 py-1 bg-black text-neo-yellow text-[10px] font-black border-2 border-black uppercase tracking-widest flex items-center gap-1">
              <Zap size={10} fill="currentColor" /> Recommended
            </span>
          </div>
        )}
        
        <div className="absolute top-4 right-4">
          <span className="flex items-center gap-1 px-3 py-1 bg-white text-black border-2 border-black text-xs font-black">
            <Star size={12} fill="currentColor" /> 4.8
          </span>
        </div>

        <div className="absolute bottom-4 left-4">
          <span className="px-3 py-1 bg-white border-2 border-black text-black text-[10px] font-black uppercase tracking-tighter flex items-center gap-1">
            <MapPin size={10} /> {(turf as any).city || 'Unknown City'}
          </span>
        </div>
      </div>

      <div className={`p-5 ${isRecommended ? 'bg-emerald-400' : 'bg-white'}`}>
        <h3 className="text-lg font-black text-black uppercase group-hover:text-amber-500 transition-colors line-clamp-1">
          {turf.name}
        </h3>
        <p className="flex items-center gap-1 text-black font-bold text-sm mt-1">
          <MapPin size={14} /> {turf.address}
        </p>
        {turf.description && (
          <p className="text-black text-xs mt-2 line-clamp-2 leading-relaxed font-bold border-t border-black pt-2 border-dashed">
            {turf.description}
          </p>
        )}
        <div className="flex items-center justify-between mt-4">
          <div className="bg-white border-2 border-black px-2 py-1">
            <span className="text-x font-black text-black">
              ₹{Number(turf.price_per_hour).toFixed(0)}
            </span>
            <span className="text-black text-[10px] font-black uppercase ml-1">/hr</span>
          </div>
          <Link to={`/turf/${turf.id}`}>
            <Button size="sm" className="font-black bg-black text-white hover:bg-slate-800 border-2 border-black hover:translate-x-1">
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
  const [activeSort, setActiveSort] = useState<'none' | 'price_low' | 'price_high' | 'rating'>('none');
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
      let list = Array.isArray(data) ? data : data.turfs ?? [];
      
      // Frontend Sort
      if (activeSort === 'price_low') list.sort((a: any, b: any) => Number(a.price_per_hour) - Number(b.price_per_hour));
      else if (activeSort === 'price_high') list.sort((a: any, b: any) => Number(b.price_per_hour) - Number(a.price_per_hour));
      else if (activeSort === 'rating') list.sort(() => 0); // Placeholder for rating sort if rating exists in DB
      
      setTurfs(list);
    } catch {
      setError('Could not load turfs. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [search, activeFilter]);

  useEffect(() => {
    const t = setTimeout(fetchTurfs, 300);
    return () => clearTimeout(t);
  }, [fetchTurfs, activeSort]);

  return (
    <div className="min-h-screen pt-24 pb-12 bg-neo-yellow">
      {/* Hero */}
      <div className="relative overflow-hidden mb-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-2 bg-black text-neo-yellow text-xs font-black uppercase tracking-widest mb-6 border-4 border-black shadow-[4px_4px_0_0_#FFF]">
              <Zap size={14} fill="currentColor" /> Premium Turf Platform
            </span>
            <h1 className="text-6xl md:text-8xl font-black text-black leading-[0.9] tracking-tighter uppercase" style={{ textShadow: '4px 4px 0px #FFF' }}>
              GET YOUR
              <span className="block bg-black text-neo-yellow px-4 py-2 mt-2 border-4 border-black transform -rotate-1 inline-block">
                GAME ON.
              </span>
            </h1>
            <p className="text-black text-lg sm:text-xl md:text-2xl mt-8 max-w-2xl mx-auto font-black uppercase tracking-tight">
              Join thousands of players and book the best multi-sport turfs in your city instantly.
            </p>
          </motion.div>

          {/* Search bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mt-12 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-white p-3 max-w-2xl mx-auto border-4 border-black shadow-[8px_8px_0_0_#000]"
          >
            <div className="flex-1 flex items-center gap-3 px-4 bg-slate-50 border-2 border-black py-2">
              <Search size={24} className="text-black flex-shrink-0" />
              <input
                id="turf-search"
                type="text"
                placeholder="Find a pitch..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-12 outline-none text-black placeholder:text-slate-400 text-xl uppercase font-black bg-transparent"
              />
            </div>
            <Button className="h-16 px-8 text-xl font-black bg-black text-neo-yellow hover:bg-slate-800 border-2 border-black" onClick={fetchTurfs}>
              SEARCH
            </Button>
          </motion.div>

          {/* Sport filters */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="flex flex-wrap justify-center gap-3 mt-10"
          >
            {SPORT_FILTERS.map((f) => (
              <motion.button
                key={f}
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setActiveFilter(f)}
                className={`px-8 py-3 font-black text-sm uppercase tracking-widest transition-all border-4 border-black shadow-[4px_4px_0_0_#000] ${activeFilter === f
                    ? 'bg-black text-neo-yellow'
                    : 'bg-white text-black hover:bg-emerald-400'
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
              <div key={i} className="bg-slate-200 border-4 border-black h-80 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-20 bg-white border-4 border-black shadow-[8px_8px_0_0_#000]">
            <p className="text-red-500 font-black text-2xl uppercase tracking-tighter">{error}</p>
            <Button className="mt-6 bg-black text-white" onClick={fetchTurfs}>Retry Loading</Button>
          </div>
        ) : turfs.length === 0 ? (
          <div className="text-center py-32 bg-white border-4 border-black shadow-[8px_8px_0_0_#000]">
            <div className="w-24 h-24 bg-neo-yellow border-4 border-black flex items-center justify-center mx-auto mb-6 transform -rotate-6">
              <Search size={48} className="text-black" />
            </div>
            <p className="text-black text-3xl font-black uppercase tracking-tighter">No turfs found for "{search || activeFilter}"</p>
            <Button variant="outline" className="mt-8 border-4 border-black bg-emerald-400 text-black px-8 font-black uppercase" onClick={() => { setSearch(''); setActiveFilter('All'); }}>
              Reset Filters
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-8 px-2">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-black border-2 border-black flex items-center justify-center text-neo-yellow shadow-[4px_4px_0_0_#FFF]">
                  <Filter size={24} />
                </div>
                <h2 className="text-4xl font-black text-black uppercase tracking-tighter">
                  AVAILABLE PITCHES
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <select 
                  className="bg-white border-2 border-black text-black font-black text-xs uppercase px-3 py-2 outline-none focus:ring-2 focus:ring-black"
                  value={activeSort}
                  onChange={(e: any) => setActiveSort(e.target.value)}
                >
                  <option value="none">SORT BY: RELEVANCE</option>
                  <option value="price_low">PRICE: LOW TO HIGH</option>
                  <option value="price_high">PRICE: HIGH TO LOW</option>
                  <option value="rating">RATING: HIGHEST</option>
                </select>
                <span className="px-4 py-2 bg-white border-2 border-black text-black font-black text-xs uppercase">
                  {turfs.length} Found
                </span>
              </div>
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
