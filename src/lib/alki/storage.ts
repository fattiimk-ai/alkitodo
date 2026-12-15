import { buildSeed } from './seed';
import type { State } from './types';

export const STORAGE_KEY = 'alkitodo.demo.estado';
export const ROLE_KEY = 'alkitodo.demo.perfil';

export interface Adapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}
export const localAdapter: Adapter = {
  get: (k) => window.localStorage.getItem(k),
  set: (k, v) => window.localStorage.setItem(k, v),
  remove: (k) => window.localStorage.removeItem(k),
};
let adapter: Adapter = localAdapter;
export const setAdapter = (a: Adapter) => (adapter = a);
export const getAdapter = () => adapter;

const COLLECTIONS = ['items', 'packs', 'customers', 'orders'] as const;

/** Migra v1 → v2 (revision 1, eventos y comandos vacíos) sin tocar ids ni cantidades. Devuelve un objeto nuevo. */
export function migrate(raw: unknown): { ok: true; state: State } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'La copia no tiene el formato esperado.' };
  const r = raw as any;
  if (r.schemaVersion === 1) {
    const v2 = { ...structuredClone(r), schemaVersion: 2, revision: 1, events: [], commands: [], proposals: r.proposals ?? [], closures: r.closures ?? [] };
    return validate(v2);
  }
  if (r.schemaVersion === 2) return validate(structuredClone(r));
  return { ok: false, error: `Versión de copia desconocida (${String(r.schemaVersion)}).` };
}

export function validate(x: any): { ok: true; state: State } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (!x || typeof x !== 'object' || x.schemaVersion !== 2) return bad('Formato desconocido.');
  if (!Number.isInteger(x.revision) || x.revision < 0) return bad('Falta la revisión de la copia.');
  if (!x.config || !Array.isArray(x.config.zones)) return bad('Falta la configuración de costos (copia truncada).');
  for (const k of [...COLLECTIONS, 'events', 'commands', 'proposals', 'closures']) if (!Array.isArray(x[k])) return bad(`Falta la lista «${k}» (copia truncada o dañada).`);
  for (const k of [...COLLECTIONS, 'events', 'commands', 'proposals', 'closures']) {
    const ids = x[k].map((e: any) => e?.id);
    if (ids.some((i: unknown) => typeof i !== 'string' || !i)) return bad(`Hay registros sin id en «${k}».`);
    if (new Set(ids).size !== ids.length) return bad(`Hay ids repetidos en «${k}».`);
  }
  const has = (k: string, id: string) => x[k].some((e: any) => e.id === id);
  for (const o of x.orders) {
    if (!has('customers', o.customerId)) return bad(`La orden ${o.number} apunta a un cliente que no existe.`);
    if (!Array.isArray(o.lines) || !Array.isArray(o.returns) || typeof o.status !== 'string') return bad(`La orden ${o.number} está incompleta.`);
    for (const l of o.lines) if (!has(l.kind === 'item' ? 'items' : 'packs', l.refId)) return bad(`La orden ${o.number} usa un artículo que no existe.`);
    for (const r of o.returns) if (!has('items', r.itemId)) return bad(`La devolución de la orden ${o.number} usa un artículo que no existe.`);
  }
  for (const p of x.packs) for (const q of p.parts ?? []) if (!has('items', q.itemId)) return bad(`El paquete ${p.name} usa un artículo que no existe.`);
  for (const e of x.events) {
    if (e.orderId && !has('orders', e.orderId)) return bad('Hay un evento que apunta a una orden que no existe.');
    if (e.commandId && !has('commands', e.commandId)) return bad('Hay un evento que apunta a un comando que no existe.');
  }
  for (const p of x.proposals) if (p.orderId && !has('orders', p.orderId)) return bad('Hay una propuesta que apunta a una orden que no existe.');
  for (const c of x.closures) for (const d of c.detail ?? []) if (!has('orders', d.orderId)) return bad('Un cierre apunta a una orden que no existe.');
  return { ok: true, state: x as State };
}

export type LoadResult = { kind: 'ok'; state: State; seeded: boolean; saveError?: string } | { kind: 'invalid'; error: string };

export function loadState(): LoadResult {
  let text: string | null = null;
  try {
    text = adapter.get(STORAGE_KEY);
  } catch {
    return { kind: 'ok', state: buildSeed(), seeded: true, saveError: 'Este navegador no deja guardar datos.' };
  }
  if (text === null) {
    const state = buildSeed();
    try {
      adapter.set(STORAGE_KEY, JSON.stringify(state));
      return { kind: 'ok', state, seeded: true };
    } catch {
      return { kind: 'ok', state, seeded: true, saveError: 'No pudimos guardar los datos de ejemplo en este navegador.' };
    }
  }
  try {
    const m = migrate(JSON.parse(text));
    if (!m.ok) return { kind: 'invalid', error: m.error };
    return { kind: 'ok', state: m.state, seeded: false };
  } catch {
    return { kind: 'invalid', error: 'La copia guardada está truncada o no se puede leer.' };
  }
}
export const saveState = (s: State) => adapter.set(STORAGE_KEY, JSON.stringify(s));
export const storedRevision = (): number | null => {
  try {
    const t = adapter.get(STORAGE_KEY);
    return t ? (JSON.parse(t).revision ?? null) : null;
  } catch {
    return null;
  }
};
