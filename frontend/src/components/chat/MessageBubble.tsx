import React from 'react';
import type { ChatMessage } from '../../services/chatService';
import { twMerge } from 'tailwind-merge';

interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  showName?: boolean;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isMe, showName }) => {
  return (
    <div className={twMerge('flex flex-col mb-4', isMe ? 'items-end' : 'items-start')}>
      {showName && !isMe && (
        <span className="text-xs font-medium text-slate-500 mb-1 ml-2">
          {message.user_name}
        </span>
      )}
      <div
        className={twMerge(
          'max-w-[80%] px-4 py-2 rounded-2xl shadow-sm text-sm transition-all animate-slide-up',
          isMe
            ? 'bg-turf-600 text-white rounded-br-none'
            : 'bg-white text-slate-800 rounded-bl-none border border-slate-100'
        )}
      >
        <p className="whitespace-pre-wrap break-words">{message.message}</p>
        <div
          className={twMerge(
            'text-[10px] mt-1 opacity-70 flex justify-end',
            isMe ? 'text-turf-100' : 'text-slate-400'
          )}
        >
          {new Date(message.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
