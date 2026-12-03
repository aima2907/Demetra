import React from 'react';

export default function Card({ children, className = '', highlight = false }) {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 transition-all duration-200 hover:shadow-md ${
        highlight ? 'ring-2 ring-emerald-500/30 border-emerald-400' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

