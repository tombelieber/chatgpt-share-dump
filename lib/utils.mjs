import fs from 'node:fs';
import path from 'node:path';

export function ensureAbsolute(value, label) {
  if (!value) return value;
  if (!path.isAbsolute(value)) throw new Error(`${label} must be an absolute path: ${value}`);
  return value;
}

export function sanitizeSegment(value) {
  return String(value ?? '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function shareIdFromUrl(url) {
  const match = String(url).match(/\/share\/([^/?#]+)/);
  return match ? match[1] : null;
}

export function timestamp(offsetMinutes = 480) {
  const date = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (value) => String(value).padStart(2, '0');
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = pad(Math.floor(abs / 60));
  const mm = pad(abs % 60);
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    'T',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    sign,
    hh,
    mm,
  ].join('');
}

export function isoWithOffset(timestampSeconds, offsetMinutes = 480) {
  if (typeof timestampSeconds !== 'number' || !Number.isFinite(timestampSeconds)) return null;
  const date = new Date(timestampSeconds * 1000 + offsetMinutes * 60_000);
  const pad = (value) => String(value).padStart(2, '0');
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = pad(Math.floor(abs / 60));
  const mm = pad(abs % 60);
  return [
    date.getUTCFullYear(),
    '-',
    pad(date.getUTCMonth() + 1),
    '-',
    pad(date.getUTCDate()),
    'T',
    pad(date.getUTCHours()),
    ':',
    pad(date.getUTCMinutes()),
    ':',
    pad(date.getUTCSeconds()),
    sign,
    hh,
    ':',
    mm,
  ].join('');
}

export function preview(text, length = 900) {
  const normalized = String(text ?? '').replace(/\s+/g, ' ').trim();
  return normalized.length > length ? `${normalized.slice(0, length)}...` : normalized;
}

export function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}
