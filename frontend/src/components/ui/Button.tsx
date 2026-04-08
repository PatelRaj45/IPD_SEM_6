import React from 'react';
import { motion } from 'framer-motion';
import type { HTMLMotionProps } from 'framer-motion';
import { cn } from '../../utils/cn';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'ref'> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, ...props }, ref) => {
    const variants = {
      primary: 'bg-neo-yellow text-black neo-border neo-shadow hover:bg-neo-yellow-dark focus:ring-black',
      secondary: 'bg-black text-white neo-border neo-shadow hover:bg-obsidian-800 focus:ring-obsidian-700',
      outline: 'bg-white text-black neo-border neo-shadow hover:bg-slate-50 focus:ring-black',
      ghost: 'text-black hover:bg-neo-yellow/20 focus:ring-black',
      danger: 'bg-red-500 text-white neo-border neo-shadow hover:bg-red-600 focus:ring-red-400',
    };

    const sizes = {
      sm: 'px-4 py-2 text-xs uppercase tracking-wider',
      md: 'px-6 py-3 text-sm uppercase tracking-widest',
      lg: 'px-8 py-4 text-base uppercase tracking-widest',
      icon: 'p-2 neo-border neo-shadow',
    };

    return (
      <motion.button
        ref={ref}
        whileTap={{ x: 2, y: 2, boxShadow: '0px 0px 0px 0px #000' }}
        className={cn(
          'inline-flex items-center justify-center font-black transition-all disabled:opacity-40 disabled:pointer-events-none active:translate-x-[2px] active:translate-y-[2px]',
          variants[variant],
          sizes[size],
          className
        )}
        disabled={isLoading}
        {...props}
      >
        {isLoading ? (
          <div className="flex items-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <span className="text-[10px]">Processing...</span>
          </div>
        ) : children}
      </motion.button>
    );
  }
);

Button.displayName = 'Button';

export default Button;
