export const STATUS_LABELS = {
  new: 'New',
  contacted: 'Contacted',
  replied: 'Replied',
  interested: 'Interested',
  won: 'Won',
  lost: 'Lost',
};

export const STATUS_COLORS = {
  new: '#64748b',
  contacted: '#3b82f6',
  replied: '#8b5cf6',
  interested: '#f59e0b',
  won: '#10b981',
  lost: '#ef4444',
};

export const CATEGORY_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
];

export const DEFAULT_CATEGORIES = [
  'Bakery & Cafe',
  'Dental Clinic',
  'Fitness Studio',
  'Auto Repair',
  'Hair Salon',
  'Bookstore',
  'Plumbing & HVAC',
  'Florist',
];

export const DEFAULT_STATUSES = [
  'new',
  'contacted',
  'replied',
  'interested',
  'won',
  'lost',
];

export function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function formatShortDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString.length === 10 ? `${isoString}T00:00:00` : isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatFullDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
