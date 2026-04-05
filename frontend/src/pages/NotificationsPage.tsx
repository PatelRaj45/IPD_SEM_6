import React, { useEffect, useState } from 'react';
import { bookingsApi } from '../services/api';
import { Bell, MapPin, Calendar, Clock, Loader2, Sparkles, CheckCircle2, XCircle, Users, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const NotificationsPage: React.FC = () => {
  const [invites, setInvites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchInvites();
  }, []);

  const fetchInvites = async () => {
    try {
      const res = await bookingsApi.getMyInvites();
      setInvites(res.data);
    } catch (err) {
      console.error('Failed to fetch invites:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRespond = async (inviteId: string, accept: boolean) => {
    setProcessing(inviteId);
    try {
      await bookingsApi.respondToInvite(inviteId, accept);
      setInvites(prev => prev.filter(i => i.invite_id !== inviteId));
      if (accept) {
        alert('🎉 Successfully joined the team! Redirecting to bookings...');
        navigate('/bookings');
      }
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to process invitation');
    } finally {
      setProcessing(null);
    }
  };

  const formatTime = (iso: string) => {
    if (!iso) return '--:--';
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (iso: string) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white pt-28 pb-16">
      <div className="max-w-3xl w-full mx-auto px-4 md:px-8">
        
        {/* Page Header */}
        <div className="mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-obsidian-950 flex items-center gap-3">
              <div className="w-12 h-12 bg-turf-100 rounded-2xl flex items-center justify-center">
                <Bell className="text-turf-600" size={24} />
              </div>
              Team Invites
            </h1>
            <p className="text-slate-500 font-medium mt-2 ml-[60px]">Review your AI-powered matchmaking invites.</p>
          </div>
          <div className="bg-white px-4 py-2.5 rounded-full border border-slate-200 shadow-sm flex items-center gap-2.5 self-start sm:self-auto">
            <span className="relative flex h-3 w-3">
              {invites.length > 0 && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-turf-400 opacity-75"></span>}
              <span className="relative inline-flex rounded-full h-3 w-3 bg-turf-500"></span>
            </span>
            <span className="font-bold text-slate-700 text-sm">{invites.length} Pending</span>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-10 h-10 animate-spin text-turf-500" />
              <p className="text-slate-400 font-medium">Loading invites...</p>
            </div>
          </div>
        ) : invites.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-sm flex flex-col items-center">
            <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mb-6 border-2 border-slate-100">
              <Bell className="w-12 h-12 text-slate-200" />
            </div>
            <h3 className="text-xl font-bold text-obsidian-900 mb-2">You're all caught up!</h3>
            <p className="text-slate-500 max-w-md mx-auto leading-relaxed">You don't have any pending invites at the moment. When a captain thinks you're a good match, it will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-5">
            {invites.map(invite => (
              <div key={invite.invite_id} className="bg-white rounded-3xl border border-slate-200 shadow-sm hover:shadow-lg hover:border-slate-300 transition-all duration-300 relative overflow-hidden">
                
                {/* Decorative AI watermark */}
                <div className="absolute -top-6 -right-6 opacity-[0.04] pointer-events-none">
                  <Sparkles size={140} className="text-turf-600" />
                </div>

                <div className="p-6 relative z-10">
                  {/* Turf Header */}
                  <div className="mb-5">
                    <h3 className="text-xl font-black text-obsidian-950">{invite.turf_name}</h3>
                    <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-1 font-medium">
                      <MapPin size={14} className="text-slate-400 flex-shrink-0" /> 
                      {invite.turf_address}, {invite.turf_city}
                    </p>
                  </div>

                  {/* Date-Time-Score row */}
                  <div className="flex flex-wrap gap-3 mb-6">
                    <div className="bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100 flex items-center gap-2">
                      <Calendar size={15} className="text-slate-400" />
                      <span className="font-semibold text-slate-700 text-sm">{formatDate(invite.start_time)}</span>
                    </div>
                    <div className="bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-100 flex items-center gap-2">
                      <Clock size={15} className="text-slate-400" />
                      <span className="font-semibold text-slate-700 text-sm">
                        {formatTime(invite.start_time)} — {formatTime(invite.end_time)}
                      </span>
                    </div>
                    <div className="bg-turf-50 px-3.5 py-2 rounded-xl border border-turf-100 flex items-center gap-2">
                      <Sparkles size={15} className="text-turf-500" />
                      <span className="font-semibold text-turf-800 text-sm">Avg Score: {Math.round(invite.avg_skill_score || 0)}</span>
                    </div>
                  </div>

                  {/* Captain + Team + Actions */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 bg-slate-50 rounded-2xl border border-slate-100 p-4">
                    
                    {/* Captain info */}
                    <div className="flex-1">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1">Invited By</p>
                      <p className="font-bold text-slate-800 text-sm flex items-center gap-2">
                        <Trophy size={14} className="text-amber-500" />
                        {invite.captain_name}
                        <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-[10px] font-black">Score {invite.captain_score}</span>
                      </p>
                    </div>
                    
                    {/* Team size */}
                    <div className="flex-shrink-0 text-center sm:text-right px-4 sm:border-l border-slate-200">
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1">Team</p>
                      <p className="font-bold text-slate-800 text-sm flex items-center gap-1.5 justify-center sm:justify-end">
                        <Users size={14} className="text-slate-400" />
                        {invite.current_members} / {invite.max_players}
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2.5 sm:border-l border-slate-200 sm:pl-4">
                      <button
                        onClick={() => handleRespond(invite.invite_id, true)}
                        disabled={processing === invite.invite_id}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-2 bg-turf-600 text-white font-bold py-2.5 px-5 rounded-xl hover:bg-turf-700 hover:shadow-lg hover:shadow-turf-500/30 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                      >
                        {processing === invite.invite_id ? <Loader2 className="animate-spin w-4 h-4"/> : <><CheckCircle2 className="w-4 h-4"/> Accept</>}
                      </button>
                      <button
                        onClick={() => handleRespond(invite.invite_id, false)}
                        disabled={processing === invite.invite_id}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-2 bg-white text-rose-500 border-2 border-rose-100 font-bold py-2 px-4 rounded-xl hover:bg-rose-50 hover:border-rose-200 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                      >
                        {processing === invite.invite_id ? <Loader2 className="animate-spin w-4 h-4"/> : <><XCircle className="w-4 h-4"/> Decline</>}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationsPage;
