import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K4';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const Avatar: React.FC<{
  name: string;
  size?: 'sm' | 'md' | 'lg';
  muted?: boolean;
}> = ({ name, size = 'md', muted = false }) => {
  const sizeClass = size === 'sm' ? 'avatar--sm' : size === 'lg' ? 'avatar--lg' : '';
  return (
    <div className={`avatar ${sizeClass} ${muted ? 'avatar--muted' : ''}`} aria-hidden="true">
      {getInitials(name)}
    </div>
  );
};

export const Alert: React.FC<{
  variant?: 'info' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  className?: string;
}> = ({ variant = 'info', children, className = '' }) => {
  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'warning' || variant === 'danger' ? AlertCircle : Info;
  return (
    <div className={`alert alert--${variant} ${className}`} role="status">
      <Icon size={16} />
      <div>{children}</div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="empty-state">
    <div className="empty-state__title">{title}</div>
    <p className="empty-state__desc">{description}</p>
    {action}
  </div>
);

export const Skeleton: React.FC<{ height?: number; width?: string }> = ({
  height = 20,
  width = '100%',
}) => <div className="skeleton" style={{ height, width }} aria-hidden="true" />;

export const ProgressBar: React.FC<{ value: number; max?: number }> = ({ value, max = 100 }) => {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="progress__bar" style={{ width: `${pct}%` }} />
    </div>
  );
};
