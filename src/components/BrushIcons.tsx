import React from 'react';
import { BrushType } from '../types';

interface BrushIconProps {
  brush: BrushType;
  selected?: boolean;
  className?: string;
}

/**
 * Custom vector brush icons modeled directly on Samsung Experience Live Message's
 * 6 circular brush badges: Ink, Glow, Sparkle, Hearts, Frost, and Rainbow.
 */
export const BrushIcon: React.FC<BrushIconProps> = ({ brush, selected = false, className = 'w-6 h-6' }) => {
  const fg = selected ? '#23283d' : '#ffffff';
  const accent = selected ? '#4f46e5' : 'rgba(255,255,255,0.72)';

  switch (brush) {
    case 'ink':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path
            d="M16 5.5C14.1 8.5 12.6 11.4 12.6 14.3C12.6 16.5 14.1 18.2 16 18.2C17.9 18.2 19.4 16.5 19.4 14.3C19.4 11.4 17.9 8.5 16 5.5Z"
            fill={fg}
          />
          <rect x="13.2" y="19.5" width="5.6" height="2.4" rx="1" fill={fg} />
          <path d="M13.6 22.8H18.4L17.9 28H14.1L13.6 22.8Z" fill={fg} />
        </svg>
      );

    case 'glow':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="16" cy="14" r="8.5" stroke={fg} strokeWidth="1.5" strokeOpacity="0.45" />
          <circle cx="16" cy="14" r="5.2" stroke={fg} strokeWidth="1.7" strokeOpacity="0.82" />
          <path
            d="M16 11.5L13.4 18.5H18.6L16 11.5Z"
            fill={fg}
          />
          <path d="M13 19.8H19L19.6 28H12.4L13 19.8Z" fill={fg} />
        </svg>
      );

    case 'sparkle':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* 4-point sparkles */}
          <path d="M10.5 7L11.4 9.5L13.9 10.4L11.4 11.3L10.5 13.8L9.6 11.3L7.1 10.4L9.6 9.5L10.5 7Z" fill={fg} />
          <path d="M21 8.5L21.7 10.4L23.6 11.1L21.7 11.8L21 13.7L20.3 11.8L18.4 11.1L20.3 10.4L21 8.5Z" fill={fg} />
          <circle cx="16" cy="7.2" r="1.35" fill={fg} />
          <circle cx="7.5" cy="16" r="1.2" fill={accent} />
          <circle cx="24.2" cy="15.5" r="1.3" fill={accent} />
          {/* Pen tip */}
          <path d="M16 15.2L13.5 21H18.5L16 15.2Z" fill={fg} />
          <path d="M13.2 22H18.8L19.3 28H12.7L13.2 22Z" fill={fg} />
        </svg>
      );

    case 'hearts':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Center-left heart */}
          <path
            d="M13.2 13.2C13.2 13.2 8.8 10.4 8.8 7.8C8.8 6.4 9.9 5.5 11.1 5.5C12 5.5 12.8 6 13.2 6.8C13.6 6 14.4 5.5 15.3 5.5C16.5 5.5 17.6 6.4 17.6 7.8C17.6 10.4 13.2 13.2 13.2 13.2Z"
            fill={fg}
          />
          {/* Right heart */}
          <path
            d="M21.2 15.6C21.2 15.6 17.9 13.5 17.9 11.5C17.9 10.4 18.7 9.7 19.6 9.7C20.3 9.7 20.9 10.1 21.2 10.7C21.5 10.1 22.1 9.7 22.8 9.7C23.7 9.7 24.5 10.4 24.5 11.5C24.5 13.5 21.2 15.6 21.2 15.6Z"
            fill={fg}
            fillOpacity="0.88"
          />
          {/* Small lower-left heart */}
          <path
            d="M9.6 18.2C9.6 18.2 7.4 16.8 7.4 15.5C7.4 14.8 7.9 14.3 8.5 14.3C9 14.3 9.4 14.6 9.6 15C9.8 14.6 10.2 14.3 10.7 14.3C11.3 14.3 11.8 14.8 11.8 15.5C11.8 16.8 9.6 18.2 9.6 18.2Z"
            fill={accent}
          />
          {/* Pen tip */}
          <path d="M16 16.2L13.5 21.5H18.5L16 16.2Z" fill={fg} />
          <path d="M13.2 22.4H18.8L19.3 28H12.7L13.2 22.4Z" fill={fg} />
        </svg>
      );

    case 'snow':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          {/* Upper snowflake */}
          <g stroke={fg} strokeWidth="1.4" strokeLinecap="round">
            <line x1="16" y1="5.5" x2="16" y2="14.5" />
            <line x1="12.1" y1="7.8" x2="19.9" y2="12.2" />
            <line x1="19.9" y1="7.8" x2="12.1" y2="12.2" />
          </g>
          {/* Side mini flakes */}
          <g stroke={accent} strokeWidth="1.2" strokeLinecap="round">
            <line x1="9.2" y1="12.5" x2="9.2" y2="17.5" />
            <line x1="7" y1="13.8" x2="11.4" y2="16.2" />
            <line x1="11.4" y1="13.8" x2="7" y2="16.2" />
            <line x1="22.8" y1="12.5" x2="22.8" y2="17.5" />
            <line x1="20.6" y1="13.8" x2="25" y2="16.2" />
            <line x1="25" y1="13.8" x2="20.6" y2="16.2" />
          </g>
          {/* Pen tip */}
          <path d="M16 16.4L13.5 21.5H18.5L16 16.4Z" fill={fg} />
          <path d="M13.2 22.4H18.8L19.3 28H12.7L13.2 22.4Z" fill={fg} />
        </svg>
      );

    case 'rainbow':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path
            d="M7.5 18.5C7.5 12.2 11.3 8 16 8C20.7 8 24.5 12.2 24.5 18.5"
            stroke={selected ? '#ec4899' : '#f472b6'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M10.4 18.5C10.4 14 12.9 11 16 11C19.1 11 21.6 14 21.6 18.5"
            stroke={selected ? '#f59e0b' : '#fde047'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M13.2 18.5C13.2 15.8 14.5 14 16 14C17.5 14 18.8 15.8 18.8 18.5"
            stroke={selected ? '#06b6d4' : '#38bdf8'}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M16 16.8L13.6 21.8H18.4L16 16.8Z" fill={fg} />
          <path d="M13.4 22.6H18.6L19.1 28H12.9L13.4 22.6Z" fill={fg} />
        </svg>
      );
  }
};
