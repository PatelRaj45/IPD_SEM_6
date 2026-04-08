import React from 'react';
import { cn } from '../../utils/cn';

interface NeoCardProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'white' | 'yellow' | 'black';
}

const NeoCard: React.FC<NeoCardProps> = ({ children, className, variant = 'white' }) => {
  const variants = {
    white: 'bg-white text-black',
    yellow: 'bg-neo-yellow text-black',
    black: 'bg-black text-white',
  };

  return (
    <div className={cn(
      'neo-border neo-shadow p-6 transition-all',
      variants[variant],
      className
    )}>
      {children}
    </div>
  );
};

export default NeoCard;
