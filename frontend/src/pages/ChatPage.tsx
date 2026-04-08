import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import type { ChatRoom } from '../services/chatService';
import { chatService } from '../services/chatService';
import ChatSidebar from '../components/chat/ChatSidebar';
import ChatWindow from '../components/chat/ChatWindow';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';

const ChatPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = searchParams.get('booking');
  const roomIdParam = searchParams.get('roomId');
  
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const initChat = async () => {
      setLoading(true);
      try {
        const userRooms = await chatService.getRooms();
        setRooms(userRooms);
        
        // Find the specific room or booking room
        if (roomIdParam) {
          setActiveRoomId(roomIdParam);
        } else if (bookingId) {
          const bRoom = userRooms.find(r => r.type === 'booking' && r.booking_id === bookingId);
          if (bRoom) setActiveRoomId(bRoom.id);
        }
        chatService.connect();
      } catch (err) {
        console.error('Failed to initialize chat:', err);
      } finally {
        setLoading(false);
      }
    };

    initChat();
  }, [user, bookingId, roomIdParam, navigate]);

  const refreshRooms = async () => {
    try {
      const userRooms = await chatService.getRooms();
      setRooms(userRooms);
    } catch (err) {
      console.error('Failed to refresh rooms:', err);
    }
  };

  useEffect(() => {
    // Refresh rooms list when a message arrives
    const handleNewMessage = async (msg: any) => {
      try {
        const updatedRooms = await chatService.getRooms();
        // If message is for currently active room, instantly mark as read
        if (msg && activeRoomId && msg.room_id === activeRoomId) {
          chatService.markAsRead(activeRoomId).catch(() => {});
          setRooms(updatedRooms.map(r => r.id === activeRoomId ? { ...r, unread_count: 0 } : r));
        } else {
          setRooms(updatedRooms);
        }
      } catch (e) {}
    };

    chatService.on('message', handleNewMessage);
    
    return () => {
      chatService.off('message', handleNewMessage);
    };
  }, [activeRoomId]);

  useEffect(() => {
    if (activeRoomId) {
      chatService.markAsRead(activeRoomId).catch(console.error);
      setRooms(prev => prev.map(r => r.id === activeRoomId ? { ...r, unread_count: 0 } : r));
    }
  }, [activeRoomId]);

  const activeRoom = rooms.find(r => r.id === activeRoomId);

  if (!user) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-80px)] text-slate-500">
        Please login to access the chat.
      </div>
    );
  }

  const bookingRoom = rooms.find(r => r.type === 'booking' && r.booking_id === bookingId);

  const handleMemberSelect = async (memberId: string) => {
    try {
      const room = await chatService.getOrCreate1v1(memberId);
      // Ensure it's in the list of rooms if not already
      setRooms(prev => {
        if (!prev.find(r => r.id === room.id)) {
          return [...prev, room];
        }
        return prev;
      });
      setActiveRoomId(room.id);
    } catch(e) {
      console.error(e);
    }
  };

  return (
    <div className="max-w-7xl mx-auto h-[calc(100vh-80px)] pt-24 px-4 md:px-0">
      <div className="flex h-full glass rounded-3xl overflow-hidden border border-slate-200/50 shadow-2xl transition-all">
        {/* Sidebar */}
        <div className={clsx(
          "w-full md:w-80 border-r border-slate-200 h-full transition-all duration-300",
          activeRoomId && activeRoomId !== bookingRoom?.id ? "hidden md:block" : "block"
        )}>
          <ChatSidebar 
            bookingRoom={bookingRoom} 
            rooms={rooms}
            activeRoomId={activeRoomId || undefined} 
            onRoomSelect={setActiveRoomId} 
            onMemberSelect={handleMemberSelect}
            currentUserId={user.id}
            loading={loading}
          />
        </div>

        {/* Main Chat Area */}
        <div className={clsx(
          "flex-1 h-full transition-all duration-300",
          !activeRoomId ? "hidden md:flex items-center justify-center bg-slate-50/30" : "flex flex-col"
        )}>
          <AnimatePresence mode="wait">
            {activeRoom ? (
              <motion.div 
                key={activeRoom.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="w-full h-full"
              >
                <ChatWindow 
                  room={activeRoom} 
                  userId={user.id} 
                  onRoomUpdate={refreshRooms}
                />
              </motion.div>
            ) : (
              <div className="flex flex-col items-center text-center px-10">
                <div className="w-24 h-24 bg-turf-100 text-turf-600 rounded-full flex items-center justify-center mb-6 shadow-md border-4 border-white transition-transform hover:scale-110">
                  <span className="font-extrabold text-3xl italic tracking-tighter">
                    T<span className="text-emerald-500">X</span>
                  </span>
                </div>
                <h2 className="text-2xl font-black text-slate-800 mb-3 tracking-wide">Welcome to TurfX Chat</h2>
                <p className="text-slate-500 max-w-sm mb-8 font-medium leading-relaxed">
                  Select a chat from the sidebar to view messages. 
                  Coordinate with your team or directly message participants.
                </p>
                <div className="flex gap-4">
                  <div className="px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-semibold text-slate-600 shadow-sm">
                    1:1 Private Chats
                  </div>
                  <div className="px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-semibold text-slate-600 shadow-sm">
                    Booking Teams
                  </div>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
