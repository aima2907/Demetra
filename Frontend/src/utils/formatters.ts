import { APP_META } from '../config';

/**
 * Utilitas pemformatan waktu (WIB / Asia/Jakarta), angka, dan ekspor CSV.
 */

export function formatTimeWIB(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const time = d.toLocaleTimeString('id-ID', {
    timeZone: APP_META.TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return `${time} ${APP_META.TIMEZONE_LABEL}`;
}

export function formatShortTimeWIB(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', {
    timeZone: APP_META.TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateWIB(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    timeZone: APP_META.TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeWIB(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return `${formatDateWIB(d)}, ${formatTimeWIB(d)}`;
}

// Alias kompatibilitas untuk komponen yang sudah ada
export const formatTime = formatTimeWIB;
export const formatDate = formatDateWIB;
export const formatDateTime = formatDateTimeWIB;

export function formatNumber(num: number | null | undefined, decimals = 1): string {
  if (num === null || num === undefined || Number.isNaN(Number(num))) return '-';
  return Number(num).toFixed(decimals);
}

/**
 * Memformat nilai level air dengan tanda minus eksplisit saat negatif.
 */
export function formatSignedLevelCm(levelCm: number | null | undefined, decimals = 1): string {
  if (levelCm === null || levelCm === undefined || Number.isNaN(Number(levelCm))) return '-';
  const fixed = Number(levelCm).toFixed(decimals);
  return fixed;
}

export function getMinutesAgo(timestamp: string | null | undefined): number {
  if (!timestamp) return 0;
  const diff = Date.now() - new Date(timestamp).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
