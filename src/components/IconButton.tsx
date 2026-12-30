import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { formatShortcut } from '../lib/platform';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  shortcut?: string;
  active?: boolean;
  tip?: 'below' | 'above' | 'left';
  children: ReactNode;
}

export function IconButton({ label, shortcut, active, tip = 'below', children, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? 'is-active' : ''} ${className}`}
      aria-label={label}
      aria-pressed={active}
      {...rest}
    >
      {children}
      <span className={`tip tip--${tip}`} aria-hidden>
        {label}
        {shortcut && <kbd>{formatShortcut(shortcut)}</kbd>}
      </span>
    </button>
  );
}
