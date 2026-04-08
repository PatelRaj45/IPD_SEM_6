import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  Users, 
  MessageSquare, 
  Lock, 
  BarChart3,
  Sparkles,
  MapPin,
  Calendar,
  Clock,
  UserPlus,
  Search,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';
import { bookingsApi, matchmakingApi, pollsApi, paymentsApi, usersApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { chatService } from '../services/chatService';
import Button from '../components/ui/Button';
import NeoCard from '../components/ui/NeoCard';
import { clsx } from 'clsx';

// --- Sub-components ---

// 1. AI Recommendations Card
const AIPlayerCard: React.FC<{ player: any; onInvite: (id: string) => void; onMessage: (id: string) => void; isInvited: boolean }> = ({ player, onInvite, onMessage, isInvited }) => (
  <div className="bg-white neo-border p-4 mb-4 group transition-all hover:bg-neo-yellow/5">
    <div className="flex justify-between items-start mb-3">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 bg-black neo-border flex items-center justify-center text-neo-yellow font-black text-xl">
          {player.name?.[0] || 'U'}
        </div>
        <div>
          <h4 className="font-black text-black uppercase tracking-tighter leading-none">{player.name}</h4>
          <p className="text-[10px] font-black text-slate-400 mt-1 uppercase tracking-widest">{player.city || 'Local'}</p>
        </div>
      </div>
      <div className="text-right">
        <div className="text-xl font-black text-neo-yellow-dark [text-shadow:1px_1px_0px_#000]">
          {player.confidence_score}%
        </div>
        <p className="text-[8px] font-black uppercase text-black">AI Match</p>
      </div>
    </div>
    
    <div className="grid grid-cols-2 gap-2 mb-4">
      <div className="bg-slate-50 p-2 neo-border border-slate-200">
        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Skill Score</p>
        <p className="font-black text-sm">{player.skill_score || 50}</p>
      </div>
      <div className="bg-slate-50 p-2 neo-border border-slate-200">
        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Match Quality</p>
        <p className="font-black text-sm uppercase text-emerald-600">High</p>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-2">
      <Button 
        variant="outline" 
        size="sm" 
        className={clsx(
          "w-full gap-2 py-2 h-auto text-[10px] border-black text-black",
          isInvited ? "bg-slate-400" : "bg-neo-yellow"
        )}
        onClick={() => onInvite(player.id)}
        disabled={isInvited}
      >
        <UserPlus size={12} /> {isInvited ? 'SENT' : 'Invite'}
      </Button>
      <Button 
        variant="outline" 
        size="sm" 
        className="w-full gap-2 py-2 h-auto text-[10px] bg-black text-white"
        onClick={() => onMessage(player.id)}
      >
        <MessageSquare size={12} /> Chat
      </Button>
    </div>
  </div>
);

// 2. Poll Manager
const PollSection: React.FC<{ bookingId: string; isCaptain: boolean }> = ({ bookingId, isCaptain }) => {
  const [activePoll, setActivePoll] = useState<any>(null);
  const [topic, setTopic] = useState('match_time');
  const [options] = useState(['18:00', '19:00', '20:00']);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    const handleMessage = (msg: any) => {
      if (msg.message.startsWith('POLL:START|')) {
        const parts = msg.message.split('|');
        setActivePoll({ topic: parts[1], options: parts[2].split(','), votes: {} });
      } else if (msg.message.startsWith('POLL:VOTE|')) {
        const parts = msg.message.split('|');
        if (activePoll && parts[1] === activePoll.topic) {
          const opt = parts[2];
          setActivePoll((prev: any) => ({
            ...prev,
            votes: { ...prev.votes, [opt]: (prev.votes[opt] || 0) + 1 }
          }));
        }
      } else if (msg.message.startsWith('POLL:DECIDED|')) {
        const parts = msg.message.split('|');
        if (activePoll && parts[1] === activePoll.topic) {
          setActivePoll(null); // Close on decision
        }
      }
    };

    chatService.on('message', handleMessage);
    return () => chatService.off('message', handleMessage);
  }, [activePoll]);

  const handleStartPoll = async () => {
    console.log('🚀 Launching voting for booking:', bookingId, { topic, options });
    try {
      await pollsApi.start({ bookingId, topic, options });
    } catch (err) {
      console.error('❌ Voting launch failed:', err);
    }
  };

  const handleVote = async (option: string) => {
    try {
      await pollsApi.vote({ bookingId, topic, option });
    } catch (err) {
      console.error(err);
    }
  };

  const handleClosePoll = async () => {
    if (!activePoll) return;
    setIsClosing(true);
    try {
      await pollsApi.close({ bookingId, topic: activePoll.topic });
    } catch (err) {
      console.error(err);
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <div className="space-y-4">
      {!activePoll && isCaptain && (
        <div className="bg-white neo-border p-4">
          <h3 className="font-black uppercase tracking-tighter mb-4 flex items-center gap-2">
            <BarChart3 size={18} /> Start a Poll
          </h3>
          <div className="space-y-3">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-400">Topic</label>
              <select 
                className="w-full neo-border p-2 font-black uppercase text-xs"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="match_time">Preferred Time</option>
                <option value="duration">Game Duration</option>
                <option value="strategy">Game Mode</option>
              </select>
            </div>
            <Button size="sm" className="w-full" onClick={handleStartPoll}>
              Launch Voting
            </Button>
          </div>
        </div>
      )}

      {activePoll && (
        <div className="bg-neo-yellow neo-border neo-shadow p-4">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-black uppercase tracking-tighter text-black">Active Poll: {activePoll.topic.replace('_', ' ')}</h3>
            <span className="bg-black text-neo-yellow text-[10px] px-2 py-0.5 neo-border">LIVE</span>
          </div>
          <div className="space-y-2">
            {activePoll.options.map((opt: string) => {
              const count = activePoll.votes[opt] || 0;
              const total = Object.values(activePoll.votes).reduce((a: any, b: any) => a + b, 0) as number;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              
              return (
                <button 
                  key={opt}
                  onClick={() => handleVote(opt)}
                  className="w-full bg-white neo-border p-3 flex justify-between items-center transition-all hover:translate-x-1 group"
                >
                  <span className="font-black uppercase text-xs">{opt}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 bg-slate-100 neo-border overflow-hidden">
                      <div className="h-full bg-black transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-[10px] font-black">{pct}%</span>
                  </div>
                </button>
              );
            })}
          </div>
          {isCaptain && (
            <Button 
              size="sm" 
              variant="secondary" 
              className="w-full mt-4 bg-black text-white hover:bg-slate-800"
              onClick={handleClosePoll}
              disabled={isClosing}
            >
              {isClosing ? 'Closing...' : 'Finalize Decision'}
            </Button>
          )}
        </div>
      )}
      
      {!activePoll && !isCaptain && (
        <div className="bg-slate-50 neo-border p-8 text-center border-dashed">
          <p className="text-slate-400 font-black uppercase text-xs">Waiting for Captain to start a poll...</p>
        </div>
      )}
    </div>
  );
};

// 3. Player Search
const PlayerSearch: React.FC<{ onInvite: (id: string) => void; invitedIds: Set<string> }> = ({ onInvite, invitedIds }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  const search = async () => {
    if (query.length < 2) return;
    setSearching(true);
    try {
      const { data } = await usersApi.search(query);
      setResults(data);
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="bg-white neo-border p-4 mb-6">
      <h3 className="font-black uppercase text-xs mb-3 flex items-center gap-2">
        <Search size={14} /> Search Players
      </h3>
      <div className="flex gap-2">
        <input 
          type="text" 
          value={query} 
          onChange={e => setQuery(e.target.value)}
          placeholder="Enter name or email..."
          className="flex-1 neo-border px-3 py-2 text-xs font-bold outline-none"
        />
        <Button size="sm" onClick={search} disabled={searching} className="px-4">
          <ArrowRight size={16} />
        </Button>
      </div>
      {results.length > 0 && (
        <div className="mt-4 space-y-2 max-h-48 overflow-y-auto pr-2">
          {results.map(r => (
            <div key={r.id} className="flex items-center justify-between p-2 bg-slate-50 neo-border border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-black text-neo-yellow flex items-center justify-center font-black text-[10px]">
                  {r.name?.[0] || 'U'}
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase text-black">{r.name}</p>
                  <p className="text-[8px] font-medium text-slate-400">{r.city || 'Anywhere'}</p>
                </div>
              </div>
              <Button 
                variant="outline" 
                size="sm" 
                className={clsx(
                  "h-7 px-2 text-[8px] border-none shadow-none text-white",
                  invitedIds.has(r.id) ? "bg-slate-400" : "bg-emerald-400"
                )}
                onClick={() => onInvite(r.id)}
                disabled={invitedIds.has(r.id)}
              >
                {invitedIds.has(r.id) ? 'SENT' : 'INVITE'}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
const DecisionTimeline: React.FC<{ status: string }> = ({ status }) => {
  const steps = [
    { id: 'scouting', label: 'Scouting', icon: Search },
    { id: 'decision', label: 'Decision', icon: BarChart3 },
    { id: 'payment', label: 'Payment', icon: CheckCircle2 },
    { id: 'locked', label: 'Locked', icon: Lock },
  ];

  const currentIdx = steps.findIndex(s => s.id === status) || 0;

  return (
    <div className="bg-white neo-border neo-shadow p-6 mb-8">
      <div className="flex justify-between relative">
        {/* Progress Line */}
        <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-100 -translate-y-1/2" />
        <div 
          className="absolute top-1/2 left-0 h-1 bg-neo-yellow -translate-y-1/2 transition-all duration-1000" 
          style={{ width: `${(currentIdx / (steps.length - 1)) * 100}%` }}
        />
        
        {steps.map((step, i) => {
          const Icon = step.icon;
          const isPast = i < currentIdx;
          const isActive = i === currentIdx;
          return (
            <div key={step.id} className="relative z-10 flex flex-col items-center">
              <div className={clsx(
                "w-12 h-12 neo-border flex items-center justify-center transition-all duration-500",
                isPast ? "bg-black text-neo-yellow" : isActive ? "bg-neo-yellow text-black neo-shadow-lg scale-110" : "bg-white text-slate-300"
              )}>
                <Icon size={20} className={isActive ? "animate-pulse" : ""} />
              </div>
              <span className={clsx(
                "mt-2 text-[10px] font-black uppercase tracking-tighter",
                isActive ? "text-black" : "text-slate-400"
              )}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// 3. Squad Chat Panel
const SquadChat: React.FC<{ roomId: string; userId: string }> = ({ roomId, userId }) => {
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const chatRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Attempt to load history if endpoint exists
    fetch(`/api/chat/rooms/${roomId}/messages`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` }
    })
      .then(r => r.json())
      .then(d => {
         if(Array.isArray(d)) setMessages(d.reverse());
      })
      .catch(console.error);

    const onMessage = (msg: any) => {
      if (msg.room_id === roomId && !msg.message.startsWith('POLL:')) {
        setMessages(prev => [...prev, msg]);
      }
    };
    chatService.on('message', onMessage);
    return () => chatService.off('message', onMessage);
  }, [roomId]);

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [messages]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    chatService.sendMessage(roomId, userId, newMessage.trim());
    setNewMessage('');
  };

  return (
    <div className="bg-white neo-border neo-shadow flex flex-col h-[400px]">
      <div className="bg-black text-neo-yellow p-4 neo-border-b font-black uppercase tracking-tighter flex items-center justify-between">
        <span>Squad Talk</span>
        <MessageSquare size={18} />
      </div>
      <div className="flex-1 p-4 overflow-y-auto space-y-4" ref={chatRef}>
        {messages.map((m, i) => {
           const isMe = m.user_id === userId;
           return (
             <div key={i} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
               <span className="text-[10px] font-black text-slate-400 uppercase mb-1">{isMe ? 'You' : m.user_name || 'Member'}</span>
               <div className={`px-4 py-2 neo-border font-bold text-sm ${isMe ? 'bg-neo-yellow text-black' : 'bg-slate-100 text-black'}`}>
                 {m.message}
               </div>
             </div>
           )
        })}
      </div>
      <form onSubmit={send} className="flex p-2 bg-slate-50 border-t-2 border-black">
        <input 
          type="text" 
          value={newMessage} 
          onChange={e => setNewMessage(e.target.value)} 
          placeholder="Say something..." 
          className="flex-1 bg-transparent px-3 py-2 outline-none font-bold placeholder:text-slate-400"
        />
        <button type="submit" className="bg-neo-yellow px-4 neo-border hover:bg-black hover:text-neo-yellow transition-colors font-black uppercase text-xs">
          Send
        </button>
      </form>
    </div>
  );
};

// --- Main Page ---

const SquadPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [booking, setBooking] = useState<any>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMatchmaking, setIsMatchmaking] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());

  const fetchData = async (refreshAI = false) => {
    try {
      if (!refreshAI) setIsLoading(true);
      const { data } = await bookingsApi.getDetails(id!);
      setBooking(data);
      
      // AI Fetch
      setIsMatchmaking(true);
      const { data: aiData } = await matchmakingApi.predict(id!);
      setCandidates(aiData || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
      setIsMatchmaking(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Connect chat
    const roomId = `room_${id}`;
    chatService.connect();
    if (user?.id) chatService.joinRoom(roomId, user.id);
    return () => chatService.disconnect();
  }, [id, user?.id]);

  const handleInvite = async (userId: string) => {
    if (invitedIds.has(userId)) return;
    try {
      await bookingsApi.sendInvite(id!, userId);
      setInvitedIds(prev => new Set(prev).add(userId));
      setSuccessMsg('Invitation Sent Successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.error || 'Failed to send invite');
    }
  };

  const handleRefreshAI = () => {
    fetchData(true);
  };

  const handleMessagePlayer = async (userId: string) => {
    try {
      const room = await chatService.getOrCreate1v1(userId);
      navigate(`/chat?roomId=${room.id}`);
    } catch (err) {
      console.error(err);
      alert('Failed to open chat');
    }
  };

  const handleProceedToPayment = async () => {
    try {
      if (typeof window.Razorpay === 'undefined') {
        alert('Payment gateway failed to load.');
        return;
      }
      
      const { data: order } = await paymentsApi.createOrder(booking.id);
      
      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_Rg93BzZZquTFKE',
        amount: order.amount,
        currency: order.currency || 'INR',
        name: 'TurfX',
        description: 'Squad Finalization',
        order_id: order.id,
        prefill: { name: user?.name, email: user?.email },
        theme: { color: '#22c55e' },
        handler: async (response: any) => {
          try {
            await paymentsApi.verify({
              bookingId: booking.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            await bookingsApi.finalize(id!);
            setSuccessMsg('Booking Finalized! Match is Locked.');
            setTimeout(() => fetchData(), 1000);
          } catch (err) {
            console.error(err);
            alert('Verification failed.');
          }
        }
      };
      
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err: any) {
      console.error(err);
      alert('Payment initialization failed');
    }
  };

  if (isLoading) return <div className="p-20 text-center font-black uppercase animate-pulse">Initializing Squad Room...</div>;
  if (!booking) return <div className="p-20 text-center font-black uppercase">Squad Room Not Found</div>;

  const isCaptain = user?.id === booking.user_id;

  return (
    <div className="min-h-screen pt-24 pb-12 bg-[#fafafa]">
      {successMsg && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-emerald-400 neo-border neo-shadow px-6 py-2 font-black uppercase text-white animate-bounce">
          {successMsg}
        </div>
      )}
      
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        
        {/* Header Bar */}
        <div className="bg-black neo-border mb-8 p-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-neo-yellow neo-border flex items-center justify-center">
              <Users size={32} className="text-black" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-white uppercase tracking-tighter leading-none">
                {booking.turf?.name || "Squad Room"}
              </h1>
              <div className="flex items-center gap-3 mt-2">
                <span className="bg-neo-yellow text-black text-[10px] font-black px-2 py-0.5 neo-border">
                  STATE: {booking.status.toUpperCase()}
                </span>
                <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                  <Lock size={12} /> {isCaptain ? 'ROOM CAPTAIN' : 'MEMBER'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-center md:items-end">
            <p className="text-neo-yellow text-[10px] font-black uppercase tracking-widest mb-1">Squad Join Code</p>
            <div 
              className="bg-white neo-border px-6 py-2 text-3xl font-black tracking-[0.2em] text-black cursor-pointer hover:bg-neo-yellow/10 transition-colors group relative"
              onClick={() => {
                const code = booking.join_code || id?.slice(0, 6);
                navigator.clipboard.writeText(code);
                setSuccessMsg('Join Code Copied!');
                setTimeout(() => setSuccessMsg(null), 2000);
              }}
            >
              {booking.join_code || (id?.slice(0, 6).toUpperCase())}
              <div className="absolute -top-2 -right-2 bg-black text-neo-yellow text-[8px] px-1 hidden group-hover:block">CLICK TO COPY</div>
            </div>
          </div>
        </div>

        {/* Timeline */}
        <DecisionTimeline status={booking.status === 'confirmed' ? 'locked' : booking.status === 'pending' ? 'scouting' : 'decision'} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left: AI Scouting Dashboard */}
          <div className="lg:col-span-3">
            <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-2">
              <Sparkles size={24} className="text-neo-yellow-dark" /> AI Scout
            </h2>
            <NeoCard variant="white" className="p-4 bg-slate-50 border-dashed">
              <div className="flex justify-between items-center mb-6">
                <p className="text-[10px] font-black uppercase text-slate-400">RL-Powered Matches</p>
                {isMatchmaking && <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />}
              </div>
              
              <div className="space-y-4">
                {candidates.length > 0 ? (
                  candidates.map(p => (
                    <div key={p.id} className="flex items-center justify-between">
                      <AIPlayerCard player={p} onInvite={handleInvite} onMessage={handleMessagePlayer} isInvited={invitedIds.has(p.id)} />
                      <div className="flex flex-col items-end">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-amber-500 italic drop-shadow-sm">{p.confidence_score}%</span>
                        </div>
                        <div className="flex flex-col items-end -mt-1">
                          <span className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">AI MATCH</span>
                          <span className="text-[7px] font-medium text-slate-300 uppercase tracking-tighter -mt-0.5">(Skill + Location + Availability)</span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-12 text-center">
                    <p className="text-xs font-black text-slate-400 uppercase">No recommendations found</p>
                  </div>
                )}
              </div>
              
              {isCaptain && booking.status !== 'confirmed' && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full mt-4 bg-white"
                  onClick={handleRefreshAI}
                  disabled={isMatchmaking}
                >
                  {isMatchmaking ? 'Analyzing...' : 'Refresh AI Engine'}
                </Button>
              )}
            </NeoCard>
          </div>

          {/* Middle: Decision & Team Area */}
          <div className="lg:col-span-6 space-y-8">
            <div>
              <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-2">
                <BarChart3 size={24} /> Decision Hub
              </h2>
              <PollSection bookingId={booking.id} isCaptain={isCaptain} />
            </div>

            <div>
              <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-2">
                <Users size={24} /> Squad Roster 
                <span className="text-base text-slate-400 ml-2">({booking.participants?.length || 0} Players)</span>
              </h2>
              {isCaptain && <PlayerSearch onInvite={handleInvite} invitedIds={invitedIds} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Captain card */}
                <div className="bg-neo-yellow neo-border neo-shadow p-4 flex items-center gap-4">
                  <div className="w-12 h-12 bg-black neo-border flex items-center justify-center text-neo-yellow font-black">
                    C
                  </div>
                  <div>
                    <h4 className="font-black uppercase tracking-tighter text-black">{booking.captain?.name || booking.user?.name}</h4>
                    <p className="text-[10px] font-black uppercase text-black/60 tracking-widest flex items-center gap-1">
                      <MapPin size={10} /> {booking.captain?.city || booking.user?.city || 'Local'}
                    </p>
                  </div>
                </div>
                
                {/* Participant matching logic here */}
                {booking.participants?.map((p: any) => (
                  <div key={p.id} className="bg-white neo-border p-4 flex items-center gap-4 transition-all hover:translate-y-[-2px]">
                    <div className="w-12 h-12 bg-slate-100 neo-border flex items-center justify-center text-black font-black">
                      {p.name?.[0] || 'U'}
                    </div>
                    <div>
                      <h4 className="font-black uppercase tracking-tighter text-black">{p.name}</h4>
                      <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest flex items-center gap-1">
                        <MapPin size={10} /> {p.city || 'Local'}
                      </p>
                    </div>
                  </div>
                ))}
                
                {/* Empty slots placeholders */}
                {[...Array(Math.max(0, 5 - (booking.participants?.length || 0)))].map((_, i) => (
                  <div key={i} className="bg-white/50 border-2 border-slate-200 border-dashed p-4 flex items-center gap-4 opacity-50">
                    <div className="w-12 h-12 border-2 border-slate-200 border-dashed animate-pulse" />
                    <div className="space-y-1">
                      <div className="h-3 w-24 bg-slate-200" />
                      <div className="h-2 w-12 bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Turf & Actions */}
          <div className="lg:col-span-3">
            <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-2">
              <MapPin size={24} /> Match Info
            </h2>
            <NeoCard variant="black" className="p-0 overflow-hidden mb-8">
              <div className="h-32 bg-neo-yellow flex items-center justify-center border-b-4 border-black">
                <MapPin size={48} className="text-black" />
              </div>
              <div className="p-6">
                <h3 className="text-xl font-black text-neo-yellow uppercase tracking-tighter mb-4">{booking.turf?.name}</h3>
                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-white">
                    <Calendar size={18} className="text-neo-yellow" />
                    <span className="font-black uppercase text-xs">
                      {booking.slot?.start_time ? new Date(booking.slot.start_time).toLocaleDateString() : 'TBD'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-white">
                    <Clock size={18} className="text-neo-yellow" />
                    <span className="font-black uppercase text-xs">
                      {booking.slot?.start_time ? new Date(booking.slot.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : 'TBD'}
                    </span>
                  </div>
                </div>
                
                <Button variant="primary" className="w-full mt-6 gap-2" onClick={() => navigate('/locker-room/' + id)}>
                  <MessageSquare size={18} /> Open Locker Room
                </Button>
              </div>
            </NeoCard>
            
            {isCaptain && booking.status !== 'confirmed' && (
              <NeoCard variant="yellow" className="text-center p-6 bg-emerald-400 mb-8">
                <h3 className="text-2xl font-black uppercase tracking-tight text-white [text-shadow:2px_2px_0px_#000]">Finalize Booking</h3>
                <p className="text-[10px] font-black uppercase text-black mt-2">Locked state requires payment</p>
                <Button variant="secondary" className="w-full mt-4" onClick={handleProceedToPayment}>
                  PROCEED TO PAYMENT
                </Button>
              </NeoCard>
            )}

            {/* Chat section */}
            <h2 className="text-2xl font-black text-black uppercase tracking-tighter mb-6 flex items-center gap-2">
              <MessageSquare size={24} /> Discussion
            </h2>
            <SquadChat roomId={`room_${id}`} userId={user?.id || ''} />
          </div>

        </div>
      </div>
    </div>
  );
};

export default SquadPage;
