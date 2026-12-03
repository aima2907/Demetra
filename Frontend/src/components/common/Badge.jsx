import React from 'react';

const VARIANT_STYLES = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  primary: 'bg-emerald-700 text-white border-transparent'
};

export default function Badge({
  children,
  variant = 'neutral',
  size = 'md',
  dot = false,
  className = ''
}) {
  const sizeStyles = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5'
  }[size] || 'text-xs px-2.5 py-1';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${VARIANT_STYLES[variant] || VARIANT_STYLES.neutral} ${sizeStyles} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            variant === 'success' ? 'bg-emerald-500 animate-pulse' :
            variant === 'danger' ? 'bg-rose-500 animate-ping' :
            variant === 'warning' ? 'bg-amber-500' :
            variant === 'info' ? 'bg-sky-500' : 'bg-slate-400'
          }`}
        />
      )}
      {children}
    </span>
  );
}

