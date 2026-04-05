import React, { useState, useEffect, useRef } from 'react';
import type { ChatMessage, ChatRoom } from '../../services/chatService';
import { chatService } from '../../services/chatService';
import MessageBubble from './MessageBubble';
import { Send, Users, User, ArrowLeft, Loader2, Calendar, Clock, MapPin, Phone, Shield, Settings, ChevronUp, ChevronDown, Check, X, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { bookingsApi } from '../../services/api';

interface ChatWindowProps {
  room: ChatRoom;
  userId: string;
  onRoomUpdate?: () => void;
}

const ChatWindow: React.FC<ChatWindowProps> = ({ room, userId, onRoomUpdate }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Capacity Management
  const [editingCapacity, setEditingCapacity] = useState(false);
  const [tempCapacity, setTempCapacity] = useState(room.booking_details?.max_players || 12);
  const [updating, setUpdating] = useState(false);

  // AI Matchmaking
  const [showAIModal, setShowAIModal] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [invitedUsers, setInvitedUsers] = useState<Set<string>>(new Set());

  const isCaptain = room.booking_details?.captain_id === userId;

  const handleCapacitySave = async () => {
    if (!room.booking_id) return;
    setUpdating(true);
    try {
      await bookingsApi.updateCapacity(room.booking_id, tempCapacity);
      // Trigger parent refresh instead of reloading
      setEditingCapacity(false);
      onRoomUpdate?.();
    } catch (err) {
      console.error('Failed to update capacity:', err);
      alert('Failed to update capacity. Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  const loadRecommendations = async () => {
    if (!room.booking_id) return;
    setLoadingAI(true);
    try {
      const res = await bookingsApi.getRecommendations(room.booking_id);
      setRecommendations(res.data);
    } catch (err) {
      console.error('Failed to load recommendations:', err);
      alert('Unable to load AI recommendations at this time.');
    } finally {
      setLoadingAI(false);
    }
  };

  const handleOpenAIModal = () => {
    setShowAIModal(true);
    loadRecommendations();
  };

  const handleInvite = async (targetUserId: string) => {
    if (!room.booking_id) return;
    try {
      await bookingsApi.sendInvite(room.booking_id, targetUserId);
      setInvitedUsers(prev => new Set(prev).add(targetUserId));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to send invite');
    }
  };

  useEffect(() => {
    const fetchMessages = async () => {
      setLoading(true);
      try {
        const history = await chatService.getMessages(room.id);
        setMessages(history);
        chatService.joinRoom(room.id, userId);
      } catch (err) {
        console.error('Error fetching messages:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMessages();

    // Listen for new messages
    const handleNewMessage = (msg: ChatMessage) => {
      if (msg.room_id === room.id) {
        setMessages(prev => [...prev, msg]);
      }
    };

    chatService.on('message', handleNewMessage);
    return () => chatService.off('message', handleNewMessage);
  }, [room.id, userId]);

  useEffect(() => {
    // Scroll to bottom when messages update
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    chatService.sendMessage(room.id, userId, input.trim());
    setInput('');
  };

  const isPastGroupChat = room.type === 'booking' &&
    room.booking_details &&
    new Date(room.booking_details.end_time).getTime() < Date.now();

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      {/* Header */}
      <div className="border-b border-slate-200 z-10 sticky top-0 bg-white/95 backdrop-blur-md">
        {room.type === 'booking' && room.booking_details ? (
          /* ═══════════════════════════════════════════════
             GROUP CHAT HEADER — Two-row spacious layout
             ═══════════════════════════════════════════════ */
          <div className="px-4 md:px-6 py-3">
            {/* Row 1: Back + Turf Name + Info */}
            <div className="flex items-center gap-3 mb-2.5">
              <Link to="/bookings" className="p-2 ml-1 text-slate-500 hover:text-turf-600 transition-colors bg-slate-50 rounded-lg hover:bg-turf-50 flex-shrink-0">
                <ArrowLeft size={18} />
              </Link>
              <div className="w-10 h-10 rounded-xl bg-turf-600 flex items-center justify-center text-white shadow-md shadow-turf-600/20 flex-shrink-0">
                <Users size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-black text-obsidian-950 truncate text-xl">{room.booking_details.turf_name}</h3>
              </div>

              {/* Player Count Badge — always visible right side */}
              <div className={clsx(
                "flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition-all shadow-sm flex-shrink-0",
                (room.members?.length || 0) >= (room.booking_details?.max_players || 12)
                  ? "text-rose-600 bg-rose-50 border-rose-200"
                  : "text-turf-700 bg-turf-50 border-turf-200"
              )}>
                <Users size={14} className={clsx((room.members?.length || 0) >= (room.booking_details?.max_players || 12) ? "text-rose-500" : "text-turf-500")} />
                <span className="text-sm font-black">{room.members?.length || 0}<span className="opacity-40 mx-0.5">/</span>{room.booking_details?.max_players || 12}</span>
                <span className="text-[11px] uppercase tracking-tight opacity-60 hidden sm:inline">Players</span>
              </div>
            </div>

            {/* Row 2: Booking Details + Captain Controls — spread across full width */}
            <div className="flex items-center justify-between gap-3 ml-[52px]">
              {/* Left: Date, Time, Price tags */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 bg-slate-50 text-slate-600 px-2.5 py-1 rounded-lg border border-slate-100 text-xs font-semibold">
                  <Calendar size={13} className="text-slate-500" /> {new Date(room.booking_details.start_time).toLocaleDateString()}
                </span>
                <span className="flex items-center gap-1.5 bg-slate-50 text-slate-600 px-2.5 py-1 rounded-lg border border-slate-100 text-xs font-semibold">
                  <Clock size={13} className="text-slate-500" />
                  {new Date(room.booking_details.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {new Date(room.booking_details.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-lg border border-emerald-100 text-xs font-bold">
                  ₹{room.booking_details.amount}
                </span>
              </div>

              {/* Right: Captain Controls */}
              {isCaptain && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  {editingCapacity ? (
                    <div className="flex items-center bg-white border-2 border-turf-500 rounded-xl shadow-lg shadow-turf-500/10 overflow-hidden ring-4 ring-turf-500/10">
                      <button
                        onClick={() => setTempCapacity(prev => Math.max(2, prev - 1))}
                        className="p-1.5 hover:bg-slate-50 text-slate-400 transition-colors border-r border-slate-100"
                        disabled={updating}
                      >
                        <ChevronDown size={14} />
                      </button>
                      <div className="w-8 flex items-center justify-center bg-slate-50/50">
                        <span className="text-turf-700 font-black text-sm">{tempCapacity}</span>
                      </div>
                      <button
                        onClick={() => setTempCapacity(prev => Math.min(24, prev + 1))}
                        className="p-1.5 hover:bg-slate-50 text-slate-400 transition-colors border-l border-slate-100"
                        disabled={updating}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        onClick={handleCapacitySave}
                        disabled={updating}
                        className="bg-turf-600 text-white px-2.5 py-1.5 hover:bg-turf-700 transition-all font-bold text-xs flex items-center gap-1"
                      >
                        {updating ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      </button>
                      <button
                        onClick={() => { setEditingCapacity(false); setTempCapacity(room.booking_details?.max_players || 12); }}
                        className="p-1.5 hover:bg-rose-50 text-rose-500 transition-colors border-l border-slate-100"
                        disabled={updating}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => setEditingCapacity(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-turf-600 hover:border-turf-300 hover:shadow-md transition-all text-[12px] font-bold group active:scale-95"
                      >
                        <Settings size={13} className="text-slate-500 group-hover:text-turf-500 group-hover:rotate-45 transition-all duration-300" />
                        Limit
                      </button>

                      {(room.members?.length || 0) < (room.booking_details?.max_players || 12) && (
                        <button
                          onClick={handleOpenAIModal}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-turf-600 text-white hover:bg-turf-700 hover:shadow-lg hover:shadow-turf-500/20 transition-all text-[12px] font-bold shadow-sm active:scale-95"
                        >
                          <Sparkles size={13} className="fill-white/20" />
                          Find Players
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (() => {
          /* ═══════════════════════════════════════════════
             1v1 PRIVATE CHAT HEADER — Matching premium style
             ═══════════════════════════════════════════════ */
          const otherMember = room.members?.find(m => m.id === room.other_user_id) || room.members?.find(m => m.id !== userId);
          return (
            <div className="px-4 md:px-6 py-3">
              <div className="flex items-center gap-3">
                <Link to="/bookings" className="p-2 text-slate-500 hover:text-turf-600 transition-colors bg-slate-50 rounded-lg hover:bg-turf-50 flex-shrink-0">
                  <ArrowLeft size={18} />
                </Link>

                {/* Avatar */}
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-obsidian-700 to-obsidian-900 flex items-center justify-center text-white shadow-md shadow-obsidian-800/20 flex-shrink-0">
                  <User size={18} />
                </div>

                {/* Name + Tagline */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-obsidian-950 truncate text-base">{otherMember?.name || room.room_name}</h3>
                    {otherMember?.tagline && (
                      <span className="text-[11px] text-turf-600 font-bold italic truncate max-w-[180px] hidden sm:inline">
                        "{otherMember.tagline}"
                      </span>
                    )}
                  </div>

                  {/* Info badges row */}
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="flex items-center gap-1 text-obsidian-500 text-[11px] font-bold">
                      <Shield size={11} className="text-obsidian-300" /> Private Chat
                    </span>
                    {otherMember?.email && (
                      <span className="flex items-center gap-1 bg-slate-50 text-slate-600 px-2 py-0.5 rounded-md border border-slate-100 text-[12px] font-medium">
                        ✉ {otherMember.email}
                      </span>
                    )}
                    {otherMember?.phone && (
                      <span className="flex items-center gap-1 bg-slate-50 text-slate-600 px-2 py-0.5 rounded-md border border-slate-100 text-[12px] font-medium">
                        <Phone size={11} className="text-slate-500" /> {otherMember.phone}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right side: Skill + City badges */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {otherMember?.skill_score && (
                    <div className="flex items-center gap-1.5 bg-amber-50 text-amber-700 px-2.5 py-1.5 rounded-lg border border-amber-100 text-xs font-bold">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      Score {otherMember.skill_score}
                    </div>
                  )}
                  {otherMember?.city && (
                    <div className="flex items-center gap-1.5 bg-slate-50 text-slate-600 px-2.5 py-1.5 rounded-lg border border-slate-100 text-xs font-semibold hidden sm:flex">
                      <MapPin size={13} className="text-slate-500" /> {otherMember.city}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Message Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth"
      >
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="w-8 h-8 text-turf-500 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400 opacity-50 px-10 text-center">
            <MessageCircle className="w-16 h-16 mb-4" />
            <p className="text-sm font-medium">No messages yet. Send a message to start the conversation!</p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const isMe = msg.user_id === userId;
            const showName = index === 0 || messages[index - 1].user_id !== msg.user_id;
            return (
              <MessageBubble
                key={msg.id}
                message={msg}
                isMe={isMe}
                showName={showName && room.type === 'booking'}
              />
            );
          })
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-slate-100">
        {isPastGroupChat ? (
          <div className="text-center py-3 bg-slate-50 text-slate-500 rounded-xl text-sm font-semibold border border-slate-200">
            This group chat is locked because the booking has ended. You can still message people directly.
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex gap-3 max-w-4xl mx-auto">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Type a message..."
              className="flex-1 px-5 py-3 bg-slate-100 rounded-full text-sm font-medium outline-none transition-all focus:bg-white focus:ring-4 focus:ring-turf-100 ring-offset-1 border border-transparent focus:border-turf-200"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className={clsx(
                "w-12 h-12 rounded-full flex items-center justify-center transition-all shadow-md group",
                input.trim()
                  ? "bg-turf-600 text-white hover:scale-110 active:scale-95 group-hover:shadow-lg group-hover:shadow-turf-200"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              )}
            >
              <Send size={20} className={clsx("transition-transform", input.trim() ? "translate-x-0.5 -translate-y-0.5 rotate-[-15deg]" : "")} />
            </button>
          </form>
        )}
      </div>

      {showAIModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian-950/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl relative overflow-hidden flex flex-col max-h-[80vh]">
            <button
              onClick={() => setShowAIModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:bg-slate-100 rounded-full transition-colors z-10"
            >
              <X size={20} />
            </button>

            <div className="mb-6 pr-8">
              <h2 className="text-2xl font-black text-obsidian-950 flex items-center gap-2">
                <Sparkles className="text-turf-600" size={24} /> AI Matchmaking
              </h2>
              <p className="text-sm text-slate-500 mt-1">We analyzed your group's skill average and location to find the perfect candidates for your team.</p>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 space-y-3">
              {loadingAI ? (
                <div className="flex flex-col items-center justify-center py-10">
                  <div className="w-12 h-12 border-4 border-turf-100 border-t-turf-500 rounded-full animate-spin mb-4" />
                  <p className="text-slate-500 font-bold animate-pulse">Running advanced algorithms...</p>
                </div>
              ) : recommendations.length === 0 ? (
                <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-100">
                  <p className="text-slate-500 font-medium">No suitable candidates found at this moment.</p>
                  <p className="text-xs text-slate-400 mt-1">Try again later when more players join the platform.</p>
                </div>
              ) : (
                recommendations.map(candidate => {
                  const isInvited = invitedUsers.has(candidate.id);
                  return (
                    <div key={candidate.id} className="bg-white border border-slate-200 p-4 rounded-2xl flex items-center justify-between hover:border-turf-300 hover:shadow-md transition-all">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-bold text-obsidian-900">{candidate.name}</h4>
                          <span className="text-[10px] font-bold text-white bg-turf-600 px-2 py-0.5 rounded-full shadow-sm">
                            {candidate.confidence_score}% Match
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                          <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-amber-400" /> Score: {candidate.skill_score}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin size={12} /> {candidate.city || 'Unknown'}
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-600 font-semibold mt-1.5 italic">✓ {candidate.match_reason}</p>
                      </div>

                      <button
                        onClick={() => handleInvite(candidate.id)}
                        disabled={isInvited}
                        className={clsx(
                          "px-4 py-2 rounded-xl font-bold text-xs transition-all",
                          isInvited
                            ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                            : "bg-white border-2 border-turf-500 text-turf-700 hover:bg-turf-50 active:scale-95"
                        )}
                      >
                        {isInvited ? 'Invited' : 'Invite'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Generic MessageCircle fallback if lucide-react doesn't export it in this context
import { MessageCircle } from 'lucide-react';

export default ChatWindow;
