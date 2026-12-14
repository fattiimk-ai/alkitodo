'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { applyCommand, can as canDo } from './engine';
import { buildSeed } from './seed';
import { localAdapter, loadState, migrate, ROLE_KEY, saveState, setAdapter, storedRevision, STORAGE_KEY } from './storage';
import type { Command, Role, State } from './types';

export const ROLE_LABEL: Record<Role, string> = { mostrador: 'Mostrador', deposito: 'Depósito', administracion: 'Administración' };
export type Result = { ok: true; result: any; duplicate: boolean } | { ok: false; code: string; message: string; errors?: { field: string; msg: string }[] };
export interface Req { type: string; entityId?: string | null; data?: any; expectedRevision?: number | null; entity?: string }

interface AppCtx {
  phase: 'loading' | 'ready' | 'invalid';
  invalidError: string;
  state: State;
  role: Role | null;
  setRole: (r: Role | null) => void;
  can: (type: string) => boolean;
  run: (r: Req) => Result;
  today: string;
  saveWarning: string;
  failSave: boolean;
  setFailSave: (v: boolean) => void;
  reset: () => string | null;
  restore: (text: string) => string | null;
  exportText: () => string;
}
const C = createContext<AppCtx | null>(null);
export const useApp = () => {
  const v = useContext(C);
  if (!v) throw new Error('useApp fuera del proveedor');
  return v;
};

const rid = () => `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Montevideo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function AppProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<AppCtx['phase']>('loading');
  const [invalidError, setInvalidError] = useState('');
  const [state, setState] = useState<State>(() => (buildSeedEmpty() as unknown as State));
  const [role, setRoleState] = useState<Role | null>(null);
  const [saveWarning, setSaveWarning] = useState('');
  const [failSave, setFailSaveState] = useState(false);
  const ref = useRef<State | null>(null);
  const fail = useRef(false);
  const ids = useRef(new Map<string, string>());

  useEffect(() => {
    setAdapter({ ...localAdapter, set: (k, v) => { if (fail.current) throw new Error('Fallo de guardado simulado'); localAdapter.set(k, v); } });
    const r = loadState();
    if (r.kind === 'invalid') {
      setInvalidError(r.error);
      setPhase('invalid');
    } else {
      ref.current = r.state;
      setState(r.state);
      if (r.saveError) setSaveWarning(r.saveError);
      setPhase('ready');
    }
    try {
      const saved = window.localStorage.getItem(ROLE_KEY);
      if (saved === 'mostrador' || saved === 'deposito' || saved === 'administracion') setRoleState(saved);
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const n = loadState();
      if (n.kind === 'ok') { ref.current = n.state; setState(n.state); }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setRole = useCallback((r: Role | null) => {
    setRoleState(r);
    try { if (r) window.localStorage.setItem(ROLE_KEY, r); else window.localStorage.removeItem(ROLE_KEY); } catch {}
  }, []);

  const run = useCallback((req: Req): Result => {
    const cur = ref.current;
    if (!cur || !role) return { ok: false, code: 'NO_ROLE', message: 'Elegí un perfil en el inicio para continuar.' };
    const stored = storedRevision();
    if (stored !== null && stored !== cur.revision) {
      const n = loadState();
      if (n.kind === 'ok') { ref.current = n.state; setState(n.state); }
      return { ok: false, code: 'STALE_STATE', message: 'Los datos cambiaron en otra pestaña. Los recargamos: revisá y volvé a intentar.' };
    }
    const key = `${req.type}|${req.entityId ?? ''}|${JSON.stringify(req.data ?? {})}|${req.expectedRevision ?? ''}`;
    const id = ids.current.get(key) ?? rid();
    ids.current.set(key, id);
    const cmd: Command = { id, type: req.type, entity: req.entity ?? 'orden', entityId: req.entityId ?? null, role, actor: `${ROLE_LABEL[role]} (prueba)`, at: new Date().toISOString(), expectedRevision: req.expectedRevision ?? null, data: req.data ?? {} };
    const out = applyCommand(cur, cmd, new Date());
    if (!out.ok) { ids.current.delete(key); return out; }
    if (!out.duplicate) {
      try {
        saveState(out.state);
      } catch {
        return { ok: false, code: 'SAVE_FAILED', message: 'No se pudo guardar en este navegador. No se cambió nada: tus datos siguen en pantalla, probá de nuevo.' };
      }
      ref.current = out.state;
      setState(out.state);
    }
    setTimeout(() => ids.current.delete(key), 3000);
    return { ok: true, result: out.result, duplicate: out.duplicate };
  }, [role]);

  const reset = useCallback(() => {
    const s = buildSeed();
    try { saveState(s); } catch { return 'No se pudo guardar en este navegador. No se cambió nada.'; }
    ref.current = s; setState(s); setPhase('ready'); setInvalidError('');
    return null;
  }, []);
  const restore = useCallback((text: string) => {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return 'La copia está truncada o no es un archivo válido. No se cambió nada.'; }
    const m = migrate(raw);
    if (!m.ok) return `${m.error} No se cambió nada.`;
    try { saveState(m.state); } catch { return 'No se pudo guardar en este navegador. No se cambió nada.'; }
    ref.current = m.state; setState(m.state); setPhase('ready'); setInvalidError('');
    return null;
  }, []);

  const value = useMemo<AppCtx>(() => ({
    phase, invalidError, state, role, setRole, can: (t) => canDo(role, t), run, today: todayStr(), saveWarning, failSave,
    setFailSave: (v) => { fail.current = v; setFailSaveState(v); }, reset, restore, exportText: () => JSON.stringify(ref.current ?? state, null, 2),
  }), [phase, invalidError, state, role, setRole, run, saveWarning, failSave, reset, restore]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

function buildSeedEmpty() {
  return { schemaVersion: 2, revision: 0, config: { zones: [] }, items: [], packs: [], customers: [], orders: [], events: [], commands: [], proposals: [], closures: [] };
}
