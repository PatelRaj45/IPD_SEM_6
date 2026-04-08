import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import Button from '../components/ui/Button';

const NotFoundPage: React.FC = () => (
  <div className="min-h-screen flex flex-col items-center justify-center bg-neo-yellow px-4 relative overflow-hidden">
    {/* Background elements */}
    <div className="absolute top-10 left-10 w-32 h-32 bg-black opacity-10"></div>
    <div className="absolute bottom-20 right-20 w-64 h-64 bg-emerald-400 opacity-20 transform rotate-45"></div>

    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white neo-border p-12 max-w-lg text-center shadow-[16px_16px_0_0_#000] relative z-10"
    >
      <div className="w-full bg-black text-neo-yellow font-black uppercase text-xs p-2 neo-border-b mb-8 flex justify-between items-center">
        <span>Error 404</span>
        <span className="animate-pulse">● REC</span>
      </div>

      <h1 className="text-9xl font-black text-black mb-0 tracking-tighter leading-none" style={{ textShadow: '4px 4px 0px #34d399' }}>404</h1>
      <h2 className="text-3xl font-black text-black uppercase tracking-tight bg-neo-yellow inline-block px-4 py-1 mt-4 mb-6 neo-border transform -rotate-2">
        OFF THE PITCH
      </h2>
      <p className="text-sm font-bold uppercase tracking-widest text-slate-500 mb-8 border-t-2 border-black border-dashed pt-6 max-w-sm mx-auto">
        Looks like you kicked the ball out of bounds. This turf doesn't exist.
      </p>

      <Link to="/" className="block w-full">
        <Button className="w-full bg-black text-neo-yellow hover:bg-slate-800 text-lg py-4 border-4 border-black font-black uppercase">
          Back to Lobby
        </Button>
      </Link>
    </motion.div>
  </div>
);

export default NotFoundPage;
