import type { Status } from './types';

const nf = new Intl.NumberFormat('es-UY', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const money = (n: number) => `$ ${nf.format(n)}`;
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? 'Sin datos' : `${Math.round(n)}%`);
export const pct1 = (n: number | null | undefined) => (n === null || n === undefined ? 'Sin datos' : `${nf.format(Math.round(n * 10) / 10)}%`);
export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat('es-UY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
export const fmtDay = (iso: string) => new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
export const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Montevideo' }).format(new Date(iso));

export const STATUS_STYLE: Record<Status, { cls: string; icon: string }> = {
  Presupuestada: { cls: 'border-line bg-white text-ink', icon: '○' },
  Confirmada: { cls: 'border-brand bg-brand/10 text-brand', icon: '◆' },
  'En preparación': { cls: 'border-accent bg-accent/25 text-ink', icon: '◐' },
  'Lista para entregar': { cls: 'border-accent bg-accent text-ink', icon: '●' },
  Entregada: { cls: 'border-ok bg-ok/15 text-ink', icon: '▶' },
  Devuelta: { cls: 'border-bad bg-bad/10 text-bad', icon: '↺' },
  Cerrada: { cls: 'border-ok bg-ok text-white', icon: '✓' },
  Cancelada: { cls: 'border-bad bg-bad text-white', icon: '✕' },
};
