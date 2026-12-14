'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { AppPage } from '@/components/ui';
import { STATUS_STYLE, pct } from '@/lib/alki/format';
import { ROLE_LABEL, useApp } from '@/lib/alki/store';
import type { Role, Status } from '@/lib/alki/types';

export const btn = {
  primary: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50',
  secondary: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-brand bg-white px-4 py-2 text-sm font-bold text-brand transition hover:bg-brand/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50',
  accent: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-ink transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50',
  danger: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-bad bg-white px-4 py-2 text-sm font-bold text-bad transition hover:bg-bad/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bad disabled:opacity-50',
};
export const field = 'mt-1 block min-h-11 w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/25';

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      {children}
      {hint && !error && <span className="mt-1 block text-xs font-normal text-ink/60">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-sm font-semibold text-bad">⚠ {error}</span>}
    </label>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${s.cls}`}>
      <span aria-hidden>{s.icon}</span>
      {status}
    </span>
  );
}

export function MarginTag({ value, below }: { value: number | null; below?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-extrabold ${below ? 'bg-bad text-white' : value === null ? 'bg-line/50 text-ink' : 'bg-accent text-ink'}`}>
      {below && <span aria-hidden>⚠</span>}
      {pct(value)}
    </span>
  );
}

export function Notice({ kind = 'info', title, children }: { kind?: 'info' | 'warn' | 'bad' | 'ok'; title?: string; children?: ReactNode }) {
  const cls = { info: 'border-brand bg-brand/5', warn: 'border-accent bg-accent/20', bad: 'border-bad bg-bad/10', ok: 'border-ok bg-ok/10' }[kind];
  const icon = { info: 'ℹ', warn: '⚠', bad: '✕', ok: '✓' }[kind];
  return (
    <div role={kind === 'bad' || kind === 'warn' ? 'alert' : 'status'} className={`rounded-lg border-2 px-4 py-3 text-sm text-ink ${cls}`}>
      {title && <p className="font-bold"><span aria-hidden>{icon} </span>{title}</p>}
      {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
    </div>
  );
}

export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'accent' | 'brand' }) {
  const t = tone === 'accent' ? 'bg-accent text-ink' : tone === 'brand' ? 'bg-brand text-white' : 'bg-white text-ink border border-line';
  return (
    <div className={`rounded-xl p-4 ${t}`}>
      <p className="text-xs font-bold uppercase tracking-wide opacity-80">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold leading-tight sm:text-4xl">{value}</p>
      {sub && <p className="mt-1 text-sm opacity-90">{sub}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-line bg-white p-8 text-center">
      <p className="font-display text-lg font-bold text-ink">{title}</p>
      {children && <div className="mt-2 text-sm text-ink/70">{children}</div>}
    </div>
  );
}

const NAV: Record<Role, { href: string; label: string }[]> = {
  mostrador: [{ href: '/ordenes', label: 'Órdenes' }, { href: '/ordenes/nueva', label: 'Nueva orden' }, { href: '/stock', label: 'Stock' }],
  deposito: [{ href: '/deposito', label: 'Depósito' }, { href: '/ordenes', label: 'Órdenes' }, { href: '/stock', label: 'Stock' }],
  administracion: [
    { href: '/ordenes', label: 'Órdenes' }, { href: '/ordenes/nueva', label: 'Nueva orden' }, { href: '/deposito', label: 'Depósito' }, { href: '/stock', label: 'Stock' },
    { href: '/metricas', label: 'Métricas' }, { href: '/configuracion', label: 'Costos' }, { href: '/trazabilidad', label: 'Trazabilidad' },
  ],
};

function AppNav({ role }: { role: Role }) {
  const path = usePathname();
  return (
    <nav aria-label="Secciones" className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 sm:px-6">
        <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-2">
          {NAV[role].map((l) => {
            const on = path === l.href || (l.href !== '/ordenes' && l.href !== '/ordenes/nueva' && path.startsWith(l.href)) || (l.href === '/ordenes' && path.startsWith('/ordenes') && path !== '/ordenes/nueva');
            return (
              <li key={l.href}>
                <Link href={l.href} aria-current={on ? 'page' : undefined} className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-bold ${on ? 'bg-brand text-white' : 'text-brand hover:bg-brand/10'}`}>
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <Link href="/" className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:bg-paper" title="Cambiar de perfil">
          {ROLE_LABEL[role]} · cambiar
        </Link>
      </div>
    </nav>
  );
}

export function Recover() {
  const { invalidError, reset, restore } = useApp();
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
      <Notice kind="bad" title="Los datos guardados en este navegador no se pueden usar">
        {invalidError} No cargamos datos de ejemplo por nuestra cuenta para no pisar nada.
      </Notice>
      <label className="block text-sm font-semibold">
        Pegá una copia de seguridad para restaurarla
        <textarea className={`${field} h-32 font-mono text-xs`} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {msg && <Notice kind="bad">{msg}</Notice>}
      <div className="flex flex-wrap gap-3">
        <button className={btn.primary} onClick={() => window.confirm('Se reemplazan los datos de esta app en este navegador por la copia pegada. ¿Seguimos?') && setMsg(restore(text) ?? '')}>Restaurar copia</button>
        <button className={btn.danger} onClick={() => window.confirm('Se borran los datos guardados y vuelven los de ejemplo. ¿Seguimos?') && setMsg(reset() ?? '')}>Reiniciar datos de ejemplo</button>
      </div>
    </div>
  );
}

export function Screen({ title, description, action, roles, children }: { title: ReactNode; description?: ReactNode; action?: ReactNode; roles?: Role[]; children: ReactNode }) {
  const { phase, role, saveWarning } = useApp();
  if (phase === 'loading') return <AppPage title={title}><p className="text-ink/70" aria-live="polite">Cargando datos…</p></AppPage>;
  if (phase === 'invalid') return <Recover />;
  if (!role)
    return (
      <AppPage title="Elegí un perfil">
        <Notice kind="info" title="Entrá desde el inicio">Para usar esta pantalla, elegí primero un perfil. <Link className="font-bold underline" href="/">Ir al inicio</Link></Notice>
      </AppPage>
    );
  if (roles && !roles.includes(role))
    return (
      <>
        <AppNav role={role} />
        <AppPage title={title}>
          <Notice kind="warn" title="Esta pantalla no es de tu perfil">Es para {roles.map((r) => ROLE_LABEL[r]).join(' o ')}. Cambiá de perfil en el <Link className="font-bold underline" href="/">inicio</Link>.</Notice>
        </AppPage>
      </>
    );
  return (
    <>
      <AppNav role={role} />
      <AppPage title={title} description={description} action={action}>
        {saveWarning && <Notice kind="warn" title="Guardado no disponible">{saveWarning} Podés usar la app, pero los cambios se pierden al recargar.</Notice>}
        {children}
      </AppPage>
    </>
  );
}
