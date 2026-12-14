'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { Card } from '@/components/ui';
import { Field, MarginTag, Notice, btn, field } from '@/components/alki/ui';
import { EVENT_TYPES } from '@/lib/alki/catalog';
import { addDays, availableQty, computeOrder, ctxFor, expand, lineKey } from '@/lib/alki/engine';
import { fmtDate, money, pct } from '@/lib/alki/format';
import { useApp } from '@/lib/alki/store';
import type { Line, Order } from '@/lib/alki/types';

export function OrderForm({ order }: { order?: Order }) {
  const { state: s, run, today } = useApp();
  const router = useRouter();
  const [custMode, setCustMode] = useState<'existing' | 'new'>('existing');
  const [custId, setCustId] = useState(order?.customerId ?? '');
  const [nc, setNc] = useState({ name: '', email: '', phone: '' });
  const [f, setF] = useState({
    eventType: order?.eventType ?? EVENT_TYPES[0],
    useDate: order?.useDate ?? '',
    days: String(order?.days ?? 1),
    mode: (order?.mode ?? 'retiro') as 'retiro' | 'entrega',
    zone: order?.zone ?? '',
    address: order?.address ?? '',
    estHours: String(order?.estHours ?? 2),
    notes: order?.notes ?? '',
  });
  const [lines, setLines] = useState<Line[]>(order?.lines ?? []);
  const [pick, setPick] = useState('item:plato27');
  const [pickQty, setPickQty] = useState('1');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [top, setTop] = useState<{ kind: 'bad' | 'warn'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const days = Number(f.days);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(f.useDate) && Number.isInteger(days) && days >= 1;
  const end = validDate ? addDays(f.useDate, days - 1) : '';
  const need = useMemo(() => expand(s, lines), [s, lines]);
  const remaining = (id: string) => (validDate ? availableQty(s, id, f.useDate, end, order?.id) - (need[id] ?? 0) : null);

  const draft: Order = {
    id: order?.id ?? 'borrador', number: order?.number ?? 0, customerId: custId, eventType: f.eventType, useDate: f.useDate, days: validDate ? days : 1,
    mode: f.mode, zone: f.mode === 'entrega' && f.zone ? (f.zone as Order['zone']) : null, address: f.address, lines, estHours: Number(f.estHours) || 0, realHours: null,
    status: 'Presupuestada', version: order?.version ?? 1, createdAt: '', prep: {}, returns: [], replacementPaid: false,
  };
  const fin = computeOrder(s, draft);
  const pieces = Object.values(need).reduce((a, b) => a + b, 0);
  const suggested = Math.max(1, Math.round(pieces / 80));
  const ctx = ctxFor(s);

  const addLine = () => {
    const [kind, refId] = pick.split(':') as [Line['kind'], string];
    const qty = Number(pickQty);
    if (!Number.isInteger(qty) || qty < 1) return setErrs((e) => ({ ...e, lines: 'La cantidad tiene que ser un número entero mayor que 0.' }));
    setErrs((e) => ({ ...e, lines: '' }));
    setLines((ls) => {
      const k = `${kind}:${refId}`;
      return ls.some((l) => lineKey(l) === k) ? ls.map((l) => (lineKey(l) === k ? { ...l, qty: l.qty + qty } : l)) : [...ls, { kind, refId, qty }];
    });
  };

  const submit = () => {
    setBusy(true);
    setTop(null);
    const customer = custMode === 'new' ? nc : custId ? { id: custId } : null;
    const data = { customer: order && custMode === 'existing' ? { id: custId } : customer ?? {}, order: { useDate: f.useDate, days, mode: f.mode, zone: f.mode === 'entrega' ? f.zone : null, address: f.address, lines, estHours: Number(f.estHours), eventType: f.eventType, notes: f.notes } };
    const r = order ? run({ type: 'editarOrden', entityId: order.id, expectedRevision: order.version, data }) : run({ type: 'crearOrden', data });
    setBusy(false);
    if (r.ok) return router.push(`/ordenes/${r.result.orderId}`);
    const m: Record<string, string> = {};
    for (const e of r.errors ?? []) m[e.field] = m[e.field] ? `${m[e.field]} ${e.msg}` : e.msg;
    if (!custId && custMode === 'existing') m.customer = 'Elegí un cliente o cargá uno nuevo.';
    setErrs(m);
    setTop({ kind: r.code === 'SAVE_FAILED' || r.code === 'STALE' ? 'warn' : 'bad', msg: r.message });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="grid gap-6">
        <Card title="Cliente">
          <div className="mb-3 flex gap-2">
            <button type="button" className={custMode === 'existing' ? btn.primary : btn.secondary} onClick={() => setCustMode('existing')}>Cliente existente</button>
            {!order && <button type="button" className={custMode === 'new' ? btn.primary : btn.secondary} onClick={() => setCustMode('new')}>Cliente nuevo</button>}
          </div>
          {custMode === 'existing' ? (
            <Field label="Cliente" error={errs.customer}>
              <select className={field} value={custId} onChange={(e) => setCustId(e.target.value)}>
                <option value="">Elegí un cliente…</option>
                {s.customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
              </select>
            </Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Nombre" error={errs.customerName}><input className={field} value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} /></Field>
              <Field label="Correo" error={errs.customerEmail} hint="Ej.: nombre@example.com"><input className={field} type="email" value={nc.email} onChange={(e) => setNc({ ...nc, email: e.target.value })} /></Field>
              <Field label="Teléfono" error={errs.customerPhone}><input className={field} type="tel" value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} /></Field>
            </div>
          )}
        </Card>

        <Card title="Fecha y entrega">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Fecha de uso" error={errs.useDate}><input className={field} type="date" min={order ? undefined : today} value={f.useDate} onChange={(e) => set('useDate', e.target.value)} /></Field>
            <Field label="Días de alquiler" error={errs.days}><input className={field} inputMode="numeric" value={f.days} onChange={(e) => set('days', e.target.value)} /></Field>
            <Field label="Tipo de evento"><select className={field} value={f.eventType} onChange={(e) => set('eventType', e.target.value)}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          </div>
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">Modalidad</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {(['retiro', 'entrega'] as const).map((m) => (
                <label key={m} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 px-4 text-sm font-bold ${f.mode === m ? 'border-brand bg-brand/10' : 'border-line bg-white'}`}>
                  <input type="radio" name="mode" checked={f.mode === m} onChange={() => set('mode', m)} />
                  {m === 'retiro' ? 'Retiro en el local (sin flete)' : 'Entrega a domicilio'}
                </label>
              ))}
            </div>
          </fieldset>
          {f.mode === 'entrega' && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Zona" error={errs.zone}>
                <select className={field} value={f.zone} onChange={(e) => set('zone', e.target.value)}>
                  <option value="">Elegí la zona…</option>
                  {s.config.zones.map((z) => <option key={z.id} value={z.id}>{z.name} · flete {money(z.price)}</option>)}
                </select>
              </Field>
              <Field label="Dirección de entrega" error={errs.address}><input className={field} value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Horas de armado estimadas" error={errs.estHours} hint={pieces ? `Sugerencia: ${suggested} h para ${pieces} piezas.` : undefined}><input className={field} inputMode="decimal" value={f.estHours} onChange={(e) => set('estHours', e.target.value.replace(',', '.'))} /></Field>
            <Field label="Notas (opcional)"><input className={field} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="Artículos">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-sm font-semibold">Artículo o paquete
              <select className={field} value={pick} onChange={(e) => setPick(e.target.value)}>
                <optgroup label="Paquetes">{s.packs.map((p) => <option key={p.id} value={`pack:${p.id}`}>{p.name} · {money(p.price)}/día</option>)}</optgroup>
                {['Básicos', 'Mobiliario', 'Manteles y blanco', 'Equipamiento'].map((c) => (
                  <optgroup key={c} label={c}>{s.items.filter((i) => i.category === c).map((i) => <option key={i.id} value={`item:${i.id}`}>{i.name} · {money(i.pricePerDay)}/día</option>)}</optgroup>
                ))}
              </select>
            </label>
            <label className="w-24 text-sm font-semibold">Cantidad<input className={field} inputMode="numeric" value={pickQty} onChange={(e) => setPickQty(e.target.value)} /></label>
            <button type="button" className={btn.accent} onClick={addLine}>Agregar</button>
          </div>
          {errs.lines && <p role="alert" className="mt-2 text-sm font-semibold text-bad">⚠ {errs.lines}</p>}
          {lines.length === 0 ? (
            <p className="mt-4 rounded-lg border-2 border-dashed border-line p-4 text-center text-sm text-ink/70">Todavía no hay artículos. Elegí uno y tocá Agregar.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {lines.map((l) => {
                const name = l.kind === 'item' ? s.items.find((i) => i.id === l.refId)?.name : s.packs.find((p) => p.id === l.refId)?.name;
                const rem = l.kind === 'item' ? remaining(l.refId) : null;
                const packRem = l.kind === 'pack' ? Math.min(...(s.packs.find((p) => p.id === l.refId)?.parts ?? []).map((p) => remaining(p.itemId) ?? 0)) : null;
                const r = rem ?? packRem;
                return (
                  <li key={lineKey(l)} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-ink">{name}</p>
                      <p className="text-xs text-ink/70">{money(ctx.price(l))} por día · {money(ctx.price(l) * l.qty * (validDate ? days : 1))}</p>
                      {r !== null && <p className={`text-sm font-semibold ${r < 0 ? 'text-bad' : 'text-ok'}`}>{r < 0 ? `⚠ Faltan ${-r} para esa fecha` : `Quedan ${r} para esa fecha`}</p>}
                    </div>
                    <input aria-label={`Cantidad de ${name}`} className={`${field} !mt-0 w-24`} inputMode="numeric" value={l.qty} onChange={(e) => { const n = Number(e.target.value); setLines((ls) => ls.map((x) => (x === l ? { ...x, qty: Number.isFinite(n) ? n : x.qty } : x))); }} />
                    <button type="button" className={btn.danger} onClick={() => setLines((ls) => ls.filter((x) => x !== l))}>Quitar</button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <Card title="Resumen">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>Alquiler</dt><dd className="font-semibold">{money(fin.rental)}</dd></div>
            <div className="flex justify-between"><dt>Flete al cliente</dt><dd className="font-semibold">{money(fin.freightPrice)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-bold">Precio al cliente</dt><dd className="font-display text-2xl font-extrabold">{money(fin.price)}</dd></div>
            <div className="flex justify-between"><dt>Costo (lavado, flete, horas, desgaste)</dt><dd className="font-semibold">{money(fin.opCost)}</dd></div>
            <div className="flex items-center justify-between"><dt className="font-bold">Margen</dt><dd className="text-right"><MarginTag value={fin.pct} below={fin.belowMin} /><span className="ml-2 font-semibold">{money(fin.margin)}</span></dd></div>
          </dl>
          {fin.belowMin && <div className="mt-3"><Notice kind="warn" title={`Esta entrega deja ${pct(fin.pct)} de margen`}>El mínimo es {s.config.minMargin}%. Se puede guardar; para confirmarla hace falta un motivo.</Notice></div>}
          {validDate && <p className="mt-3 text-xs text-ink/70">Reserva piezas del {fmtDate(f.useDate)}{days > 1 ? ` al ${fmtDate(end)}` : ''} al confirmarse.</p>}
          {top && <div className="mt-3"><Notice kind={top.kind} title="No se guardó">{top.msg} Lo que escribiste sigue acá.</Notice></div>}
          <button type="button" className={`${btn.primary} mt-4 w-full`} disabled={busy} onClick={submit}>{order ? 'Guardar cambios' : 'Guardar presupuesto'}</button>
        </Card>
      </aside>
    </div>
  );
}
