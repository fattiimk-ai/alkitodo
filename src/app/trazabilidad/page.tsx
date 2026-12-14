'use client';

import { useState } from 'react';

import { Card } from '@/components/ui';
import { Empty, Notice, Screen, btn, field } from '@/components/alki/ui';
import { COUNTED, ledgerTotals, orderLedger, reconcileOrder } from '@/lib/alki/engine';
import { fmtDateTime, money } from '@/lib/alki/format';
import { monthOf } from '@/lib/alki/metrics';
import { useApp } from '@/lib/alki/store';

const TABS = ['Comandos', 'Eventos', 'Propuestas', 'Cierres', 'Conciliación', 'Pruebas'] as const;

export default function TrazabilidadPage() {
  const { state: s, run, today, failSave, setFailSave } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Propuestas');
  const [limit, setLimit] = useState(30);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [period, setPeriod] = useState('');
  const num = (id: string) => s.orders.find((o) => o.id === id)?.number;

  const decide = (id: string, decision: 'aprobada' | 'rechazada') => {
    const r = run({ type: 'decidirPropuesta', entity: 'propuesta', entityId: id, data: { decision, note: notes[id] ?? '' } });
    setMsg({ ok: r.ok, text: r.ok ? `Propuesta ${decision}.` : r.message });
  };
  const months = [...new Set(s.orders.filter((o) => COUNTED.includes(o.status)).map((o) => monthOf(o.useDate)))].filter((m) => m < monthOf(today) && !s.closures.some((c) => c.period === m)).sort();
  const cmds = [...s.commands].reverse();
  const evs = [...s.events].sort((a, b) => (a.at < b.at ? 1 : -1));
  const all = ledgerTotals(s.events.flatMap((e) => e.ledger));
  const mism = s.orders.filter((o) => !reconcileOrder(s, o).ok);

  return (
    <Screen title="Trazabilidad" description="Qué se pidió, qué se aplicó y por qué: comandos, eventos, propuestas y cierres." roles={['administracion']}>
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? btn.primary : btn.secondary} onClick={() => { setTab(t); setLimit(30); }}>{t}</button>)}
      </div>
      {msg && <Notice kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Notice>}

      {tab === 'Comandos' && (
        <Card title={`Comandos · ${cmds.length}`}>
          <p className="mb-3 text-sm">Revisión actual del estado: <b>{s.revision}</b>. Un comando repetido con el mismo id no vuelve a aplicarse.</p>
          <ul className="divide-y divide-line text-sm">
            {cmds.slice(0, limit).map((c) => (
              <li key={c.id} className="py-2">
                <p><b>{c.type}</b> · {c.outcome === 'aplicado' ? <span className="font-bold text-ok">✓ aplicado (rev. {c.revision})</span> : <span className="font-bold text-bad">✕ rechazado</span>}</p>
                <p className="text-xs text-ink/70">{c.id} · {c.actor} · {fmtDateTime(c.at)}{c.entityId && ` · ${c.entityId}`}{c.expectedRevision !== null && ` · revisión esperada ${c.expectedRevision}`}</p>
                {c.reason && <p className="text-xs">{c.reason}</p>}
              </li>
            ))}
          </ul>
          {cmds.length > limit && <button className={`${btn.secondary} mt-3`} onClick={() => setLimit(limit + 30)}>Ver más</button>}
        </Card>
      )}
      {tab === 'Eventos' && (
        <Card title={`Eventos · ${evs.length}`}>
          <ul className="divide-y divide-line text-sm">
            {evs.slice(0, limit).map((e) => (
              <li key={e.id} className="py-2">
                <p><b>{e.type.replace(/_/g, ' ')}</b>{e.orderId && ` · orden #${num(e.orderId)}`}{e.from && e.to && e.from !== e.to && ` · ${e.from} → ${e.to}`}</p>
                <p>{e.effect}{e.reason && ` Motivo: ${e.reason}.`}</p>
                <p className="text-xs text-ink/70">{fmtDateTime(e.at)} · {e.actor} · {e.commandId ?? 'antecedente de la semilla'}{e.ledger.length > 0 && ` · asientos: ${e.ledger.map((l) => `${l.kind.replace(/_/g, ' ')} ${money(l.amount)}`).join(', ')}`}</p>
              </li>
            ))}
          </ul>
          {evs.length > limit && <button className={`${btn.secondary} mt-3`} onClick={() => setLimit(limit + 30)}>Ver más</button>}
        </Card>
      )}
      {tab === 'Propuestas' && (
        s.proposals.length === 0 ? <Empty title="No hay propuestas">Se crean desde la ficha de una orden confirmada.</Empty> : (
          <div className="grid gap-4">
            {[...s.proposals].reverse().map((p) => (
              <Card key={p.id} title={`${p.kind === 'ajuste' ? `Ajuste ${money(p.changes.amount ?? 0)}` : 'Cambio'} · ${p.recordType} ${p.orderId ? `#${num(p.orderId)}` : p.recordId}`} action={<span className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${p.decision === 'pendiente' ? 'border-accent bg-accent/30' : p.decision === 'aprobada' ? 'border-ok bg-ok/15' : 'border-bad bg-bad/10 text-bad'}`}>{p.decision === 'pendiente' ? '◐' : p.decision === 'aprobada' ? '✓' : '✕'} {p.decision}</span>}>
                <p className="text-sm"><b>Pide:</b> {p.changes.note}</p>
                <p className="text-sm"><b>Motivo:</b> {p.reason}</p>
                <p className="mt-1 text-xs text-ink/70">Versión de partida {p.baseVersion} · creada por {p.createdBy} · {fmtDateTime(p.createdAt)}{p.decidedBy && ` · decidida por ${p.decidedBy}${p.decisionNote ? `: ${p.decisionNote}` : ''}`}</p>
                {p.decision === 'pendiente' && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                    <input aria-label="Nota de la decisión" className={`${field} !mt-0`} placeholder="Nota (opcional)" value={notes[p.id] ?? ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
                    <button className={btn.primary} onClick={() => decide(p.id, 'aprobada')}>Aprobar</button>
                    <button className={btn.danger} onClick={() => decide(p.id, 'rechazada')}>Rechazar</button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      )}
      {tab === 'Cierres' && (
        <div className="grid gap-4">
          <Card title="Cerrar un mes">
            {months.length === 0 ? <p className="text-sm">No hay meses terminados para cerrar.</p> : (
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-sm font-semibold">Mes<select className={field} value={period} onChange={(e) => setPeriod(e.target.value)}><option value="">Elegí…</option>{months.map((m) => <option key={m}>{m}</option>)}</select></label>
                <button className={btn.primary} onClick={() => { const r = run({ type: 'cerrarMes', entity: 'cierre', data: { period } }); setMsg({ ok: r.ok, text: r.ok ? 'Mes cerrado con su detalle.' : r.message }); }}>Cerrar mes</button>
              </div>
            )}
          </Card>
          {s.closures.length === 0 && <Empty title="Todavía no hay cierres" />}
          {s.closures.map((c) => {
            const adj = c.adjustments.reduce((n, a) => n + a.amount, 0);
            return (
              <Card key={c.id} title={`Cierre ${c.period}`}>
                <p className="text-sm">{c.totals.orders} órdenes · ingresos {money(c.totals.income)} · costo {money(c.totals.opCost)} · pérdidas {money(c.totals.loss)} · <b>margen {money(c.totals.margin)}</b></p>
                <p className="text-sm">Ajustes posteriores: {c.adjustments.length === 0 ? 'ninguno' : c.adjustments.map((a) => `#${num(a.orderId)} ${money(a.amount)} (${a.reason})`).join('; ')}. <b>Margen con ajustes: {money(c.totals.margin + adj)}</b></p>
                <ul className="mt-2 text-xs text-ink/70">{c.detail.map((d) => <li key={d.orderId}>#{d.number}: margen {money(d.margin)}</li>)}</ul>
              </Card>
            );
          })}
        </div>
      )}
      {tab === 'Conciliación' && (
        <Card title="Totales reconstruidos desde los eventos">
          <table className="w-full text-sm"><tbody className="divide-y divide-line">
            <tr><td className="py-1.5">Ingresos</td><td className="text-right">{money(all.income)}</td></tr>
            <tr><td className="py-1.5">Costo operativo</td><td className="text-right">{money(all.opCost)}</td></tr>
            <tr><td className="py-1.5">Pérdidas por roturas</td><td className="text-right">{money(all.loss)}</td></tr>
            <tr><td className="py-1.5">Ajustes</td><td className="text-right">{money(all.adjust)}</td></tr>
            <tr><td className="py-1.5 font-bold">Margen</td><td className="text-right font-bold">{money(all.margin)}</td></tr>
          </tbody></table>
          <div className="mt-3"><Notice kind={mism.length ? 'bad' : 'ok'} title={mism.length ? `${mism.length} órdenes no coinciden con su ficha` : 'Las 36 fichas coinciden con sus eventos'.replace('36', String(s.orders.length))}>{mism.map((o) => `#${o.number}`).join(', ')}</Notice></div>
          <p className="mt-2 text-xs text-ink/70">Una compra de reposición ya reconocida como pérdida no resta otra vez. Las diferencias, si existieran, se muestran tal cual y no se tapan con ceros.</p>
          <p className="text-xs text-ink/70">Asientos revisados: {s.orders.reduce((n, o) => n + orderLedger(s, o.id).length, 0)}.</p>
        </Card>
      )}
      {tab === 'Pruebas' && (
        <Card title="Probar un fallo de guardado">
          <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" className="h-6 w-6" checked={failSave} onChange={(e) => setFailSave(e.target.checked)} /> Simular que el navegador no puede guardar</label>
          <p className="mt-2 text-sm">Con esto activado, cualquier cambio falla al guardar: el estado anterior y lo que escribiste quedan intactos. Al desactivarlo y reintentar se guarda una sola vez, con el mismo id de comando.</p>
        </Card>
      )}
    </Screen>
  );
}
