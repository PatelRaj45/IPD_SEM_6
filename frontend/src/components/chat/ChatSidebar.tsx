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
  const groupRooms = rooms.filter(r => r.type === 'booking');
  const directRooms = rooms.filter(r => r.type === '1v1');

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

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-80 overflow-y-auto overflow-x-hidden">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-turf-600" />
          Conversations
        </h2>
      </div>

      <div className="flex-1 divide-y divide-slate-50">
        {/* Match Groups Section */}
        {groupRooms.length > 0 && (
          <>
            <div className="p-3 text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50">
              Match Groups
            </div>
            {groupRooms.map(room => (
              <button
                key={room.id}
                onClick={() => onRoomSelect(room.id)}
                className={clsx(
                  'w-full flex items-center gap-4 p-4 text-left transition-all hover:bg-slate-50 group border-b border-slate-100',
                  activeRoomId === room.id ? 'bg-turf-50/50 border-r-4 border-turf-500' : ''
                )}
              >
                <div className={clsx(
                  'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-turf-100 text-turf-600',
                  activeRoomId === room.id ? 'scale-110 shadow-sm' : ''
                )}>
                  <Users size={20} />
                </div>
                <div className="flex-1 min-w-0 pr-2">
                  <h3 className={clsx('font-bold text-sm truncate', activeRoomId === room.id ? 'text-turf-900' : 'text-slate-800')}>
                    {room.room_name || 'Match Group'}
                  </h3>
                  <p className="text-[10px] text-slate-500 truncate">
                    {room.last_message || 'Group coordination'}
                  </p>
                </div>
                {room.unread_count > 0 && (
                  <span className="bg-turf-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {room.unread_count}
                  </span>
                )}
              </button>
            ))}
          </>
        )}

        {/* Current Match Context: Team Members */}
        {bookingRoom && (
          <>
            <div className="p-3 text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50">
              In this Match
            </div>
            {bookingRoom.members?.filter(m => m.id !== currentUserId).map(member => {
              const directRoom = directRooms.find(r => r.other_user_id === member.id);
              const unread = directRoom?.unread_count || 0;
              return (
                <button
                  key={member.id}
                  onClick={() => onMemberSelect(member.id)}
                  className="w-full flex items-center gap-4 p-3 pr-4 text-left transition-all hover:bg-slate-50 group"
                >
                  <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 bg-obsidian-100 text-obsidian-600">
                    <User size={18} />
                  </div>
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-[13px] text-slate-800 truncate capitalize">
                        {member.name}
                      </h3>
                      {bookingRoom.booking_details?.captain_id === member.id && (
                        <Crown size={12} className="text-amber-500 fill-amber-500" />
                      )}
                    </div>
                  </div>
                  {unread > 0 && (
                    <span className="bg-turf-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {unread}
                    </span>
                  )}
                </button>
              )
            })}
          </>
        )}
        
        {/* Direct Messages Section */}
        {directRooms.length > 0 && (
          <>
            <div className="p-3 text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50">
              Direct Messages
            </div>
            {directRooms.map(room => {
              // Only show in DM section if we aren't currently viewing them in the "Match context" list
              return (
              <button
                key={room.id}
                onClick={() => onRoomSelect(room.id)}
                className={clsx(
                  'w-full flex items-center gap-4 p-4 text-left transition-all hover:bg-slate-50 group border-b border-slate-100',
                  activeRoomId === room.id ? 'bg-turf-50/50 border-r-4 border-turf-500' : ''
                )}
              >
                <div className={clsx(
                  'w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-obsidian-100 text-obsidian-600',
                  activeRoomId === room.id ? 'scale-110 shadow-sm' : ''
                )}>
                  <User size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className={clsx('font-bold text-sm truncate', activeRoomId === room.id ? 'text-turf-900' : 'text-slate-800')}>
                    {room.room_name}
                  </h3>
                  <p className="text-[10px] text-slate-500 truncate">
                    {room.last_message || 'Start chatting...'}
                  </p>
                </div>
                {room.unread_count > 0 && (
                  <span className="bg-turf-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    {room.unread_count}
                  </span>
                )}
              </button>
            )})}
          </>
        )}

        {rooms.length === 0 && !loading && (
          <div className="p-8 text-center text-slate-400">
            <p className="text-xs">No active chats found.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatSidebar;
