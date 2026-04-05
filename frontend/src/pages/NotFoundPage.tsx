import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import Button from '../components/ui/Button';

const NotFoundPage: React.FC = () => (
  <div className="min-h-screen flex flex-col items-center justify-center text-center px-4">
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Turf icon */}
      <div className="w-24 h-24 turf-gradient rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-emerald-200">
        <span className="text-5xl">🏟️</span>
      </div>

      <h1 className="text-8xl font-black text-obsidian-950 mb-2">404</h1>
      <h2 className="text-2xl font-bold text-slate-600 mb-2">Page not found</h2>
      <p className="text-slate-400 max-w-sm mx-auto mb-8">
        Looks like this pitch doesn't exist. Head back to explore available turfs.
      </p>

      <Link to="/">
        <Button>Back to Home</Button>
      </Link>
    </motion.div>
  </div>
);

export default NotFoundPage;
