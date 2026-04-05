import React from 'react';
import type { ChatRoom } from '../../services/chatService';
import { clsx } from 'clsx';
import { Users, User, MessageCircle, Crown } from 'lucide-react';

interface ChatSidebarProps {
  bookingRoom?: ChatRoom;
  rooms: ChatRoom[];
  activeRoomId?: string;
  onRoomSelect: (roomId: string) => void;
  onMemberSelect: (memberId: string) => void;
  currentUserId: string;
  loading?: boolean;
}

const ChatSidebar: React.FC<ChatSidebarProps> = ({ bookingRoom, rooms, activeRoomId, onRoomSelect, onMemberSelect, currentUserId, loading }) => {
  const groupUnread = bookingRoom?.unread_count || 0;

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-white border-r border-slate-200 w-80 p-4 space-y-4">
        {[1, 2, 3].map(i => (
          <div key={i} className="flex gap-3 animate-pulse">
            <div className="w-12 h-12 bg-slate-100 rounded-full" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-3 bg-slate-100 rounded w-1/2" />
              <div className="h-3 bg-slate-100 rounded w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!bookingRoom) {
    return (
      <div className="flex flex-col h-full bg-white border-r border-slate-200 w-80 items-center justify-center text-slate-400 p-8 text-center">
        <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-20" />
        <p className="text-sm">Group chat not found.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-80 overflow-y-auto overflow-x-hidden">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-turf-600" />
          Conversations
        </h2>
      </div>

      <div className="flex-1 divide-y divide-slate-50">
        {/* Main Group Button */}
        <button
          onClick={() => onRoomSelect(bookingRoom.id)}
          className={clsx(
            'w-full flex items-center gap-4 p-4 text-left transition-all hover:bg-slate-50 group border-b border-slate-100',
            activeRoomId === bookingRoom.id ? 'bg-turf-50/50 border-r-4 border-turf-500' : ''
          )}
        >
          <div className={clsx(
            'w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 bg-turf-100 text-turf-600',
            activeRoomId === bookingRoom.id ? 'scale-110 shadow-sm transition-transform' : ''
          )}>
            <Users size={24} />
          </div>
          <div className="flex-1 min-w-0 pr-2 flex items-center justify-between">
            <div>
              <h3 className={clsx('font-bold text-sm truncate', activeRoomId === bookingRoom.id ? 'text-turf-900' : 'text-slate-800')}>
                Match Group
              </h3>
              <p className="text-xs text-slate-500 truncate group-hover:text-slate-600">
                Group communication
              </p>
            </div>
            {groupUnread > 0 && (
              <span className="bg-turf-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                {groupUnread}
              </span>
            )}
          </div>
        </button>

        {/* Members List */}
        <div className="p-3 text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-50">
          Match Participants
        </div>

        {bookingRoom.members?.filter(m => m.id !== currentUserId).map(member => {
          const directRoom = rooms.find(r => r.type === '1v1' && r.other_user_id === member.id);
          const unread = directRoom?.unread_count || 0;
          return (
            <button
              key={member.id}
              onClick={() => onMemberSelect(member.id)}
              className="w-full flex items-center gap-4 p-3 pr-4 text-left transition-all hover:bg-slate-50 group hover:pl-5"
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-obsidian-100 text-obsidian-600 transition-transform group-hover:scale-110 shadow-sm">
                <User size={20} />
              </div>
              <div className="flex-1 min-w-0 pr-2 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-sm text-slate-800 truncate capitalize">
                      {member.name}
                    </h3>
                    {bookingRoom.booking_details?.captain_id === member.id && (
                      <span className="flex items-center gap-0.5 bg-amber-50 text-amber-600 text-[9px] font-black px-1.5 py-0.5 rounded border border-amber-100 uppercase tracking-tighter">
                        <Crown size={10} /> Captain
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate group-hover:text-turf-600 font-medium italic">
                    {member.tagline || 'No tagline set'}
                  </p>
                </div>
                {unread > 0 && (
                  <span className="bg-turf-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                    {unread}
                  </span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  );
};

export default ChatSidebar;
