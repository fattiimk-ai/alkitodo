'use client';

import Link from 'next/link';
import { use, useState } from 'react';

import { Card } from '@/components/ui';
import { Kpi, MarginTag, Notice, Screen, StatusBadge, btn, field } from '@/components/alki/ui';
import { computeOrder, expand, isCounted, lineKey, lineName, orderLedger, reconcileOrder } from '@/lib/alki/engine';
import { fmtDate, fmtDateTime, money, pct } from '@/lib/alki/format';
import { zoneName } from '@/lib/alki/metrics';
import { useApp, type Result } from '@/lib/alki/store';
import type { Order, State } from '@/lib/alki/types';

function shareText(s: State, o: Order) {
  const f = computeOrder(s, o);
  const c = s.customers.find((x) => x.id === o.customerId);
  const where = o.mode === 'entrega' ? `Entrega en ${zoneName(s, o)} (${o.address})` : 'Retiro en el local';
  return [
    `*Alkitodo · Orden #${o.number}*`,
    `Cliente: ${c?.name ?? ''}`,
    `Fecha de uso: ${fmtDate(o.useDate)}${o.days > 1 ? ` (${o.days} días)` : ''}`,
    where,
    '',
    'Artículos:',
    ...o.lines.map((l) => `• ${l.qty} × ${lineName(s, l)}`),
    '',
    `Alquiler: ${money(f.rental)}`,
    o.mode === 'entrega' ? `Flete: ${money(f.freightPrice)}` : 'Flete: sin cargo (retiro)',
    ...(f.repoCharge > 0 ? [`Reposición por roturas o faltantes: ${money(f.repoCharge)}`] : []),
    `*Total: ${money(f.price + f.repoCharge)}*`,
    `Estado: ${o.status}`,
    'Atención de lunes a viernes de 9 a 17.',
  ].join('\n');
}

export default function OrdenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state: s, can, run, today } = useApp();
  const o = s.orders.find((x) => x.id === id);
  const [res, setRes] = useState<{ ok: boolean; msg: string } | null>(null);
  const [reason, setReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [hours, setHours] = useState('');
  const [retDate, setRetDate] = useState(today);
  const [ret, setRet] = useState<Record<string, { broken: string; missing: string }>>({});
  const [prop, setProp] = useState({ kind: 'ajuste', amount: '', note: '', reason: '' });
  const [copied, setCopied] = useState(false);

  if (!o)
    return (
      <Screen title="Orden no encontrada">
        <Notice kind="bad" title="No encontramos esa orden"><Link className="underline" href="/ordenes">Volver a las órdenes</Link></Notice>
      </Screen>
    );

  const f = computeOrder(s, o);
  const c = s.customers.find((x) => x.id === o.customerId);
  const exp = expand(s, o.lines);
  const rec = reconcileOrder(s, o);
  const events = s.events.filter((e) => e.orderId === o.id).sort((a, b) => (a.at < b.at ? -1 : 1));
  const proposals = s.proposals.filter((p) => p.orderId === o.id);
  const text = shareText(s, o);
  const show = isCounted(o) || o.status === 'Presupuestada';
  const bought = orderLedger(s, o.id).some((l) => l.kind === 'compra_reposicion');

  const act = (type: string, data: any = {}, ok?: string) => {
    const r: Result = run({ type, entityId: o.id, expectedRevision: o.version, data });
    if (r.ok) {
      setRes({ ok: true, msg: ok ?? 'Listo, quedó guardado.' });
      return true;
    }
    setRes({ ok: false, msg: `${r.message}${r.errors?.length && r.errors.length > 1 ? ' ' + r.errors.map((e) => e.msg).join(' ') : ''}` });
    return false;
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setRes({ ok: false, msg: 'No pudimos copiar. Seleccioná el texto y copialo a mano.' }); }
  };
  const sendReturn = () => {
    const lines = Object.entries(exp).map(([itemId, q]) => {
      const b = Number(ret[itemId]?.broken || 0);
      const m = Number(ret[itemId]?.missing || 0);
      return { itemId, broken: b, missing: m, returned: q - b - m };
    });
    act('registrarDevolucion', { date: retDate, lines }, 'Devolución registrada.');
  };

  return (
    <Screen
      title={<>Orden #{o.number} · {c?.name}</>}
      description={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={o.status} /><span>{fmtDate(o.useDate)}{o.days > 1 && ` · ${o.days} días`} · {o.eventType}</span></span>}
      action={<Link href="/ordenes" className={btn.secondary}>← Órdenes</Link>}
    >
      {res && <Notice kind={res.ok ? 'ok' : 'bad'} title={res.ok ? 'Hecho' : 'No se pudo'}>{res.msg}</Notice>}
      {show && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Precio al cliente" value={money(f.price + f.repoCharge)} sub={f.repoCharge > 0 ? `incluye reposición ${money(f.repoCharge)}` : o.mode === 'entrega' ? `incluye flete ${money(f.freightPrice)}` : 'retiro en el local, sin flete'} />
          <Kpi label="Costo real" value={money(f.opCost + f.loss)} sub={o.realHours === null ? 'con horas estimadas' : 'con horas reales'} />
          <Kpi tone="accent" label="Margen" value={<span className="inline-flex items-center gap-2">{f.belowMin && <span aria-hidden>⚠</span>}{pct(f.pct)}</span>} sub={`${money(f.margin)} · mínimo ${s.config.minMargin}%`} />
        </div>
      )}
      {show && f.belowMin && (
        <Notice kind="warn" title={`Esta entrega deja ${pct(f.pct)} de margen`}>
          Está por debajo del mínimo ({s.config.minMargin}%).{o.lowMarginReason ? ` Se confirmó con este motivo: «${o.lowMarginReason}».` : ' Se puede confirmar con un motivo.'}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Ficha">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="font-bold">Cliente</dt><dd>{c?.name} · {c?.email} · {c?.phone}</dd>
            <dt className="font-bold">Modalidad</dt><dd>{o.mode === 'entrega' ? `Entrega · ${zoneName(s, o)} · ${o.address}` : 'Retiro en el local'}</dd>
            <dt className="font-bold">Horas de armado</dt><dd>{o.estHours} estimadas{o.realHours !== null && ` · ${o.realHours} reales`}</dd>
            {o.returnDate && (<><dt className="font-bold">Devuelta el</dt><dd>{fmtDate(o.returnDate)}</dd></>)}
            {o.notes && (<><dt className="font-bold">Notas</dt><dd>{o.notes}</dd></>)}
            {o.snapshot && (<><dt className="font-bold">Precios</dt><dd>Congelados al confirmar ({fmtDateTime(o.snapshot.at)}, costos v{o.snapshot.config.version}). Los cambios de configuración no los tocan.</dd></>)}
          </dl>
          <h3 className="mt-5 font-display text-base font-bold">Artículos</h3>
          <ul className="mt-2 divide-y divide-line text-sm">
            {o.lines.map((l) => {
              const k = lineKey(l);
              const toggle = o.status === 'En preparación' && can('marcarPreparado');
              return (
                <li key={k} className="flex items-center gap-3 py-2">
                  {o.status === 'En preparación' || o.prep[k] ? (
                    <label className="flex min-h-11 flex-1 items-center gap-3">
                      <input type="checkbox" className="h-6 w-6" checked={!!o.prep[k]} disabled={!toggle} onChange={(e) => act('marcarPreparado', { key: k, done: e.target.checked }, 'Preparación actualizada.')} />
                      <span><b>{l.qty}</b> × {lineName(s, l)}</span>
                    </label>
                  ) : (
                    <span className="flex-1"><b>{l.qty}</b> × {lineName(s, l)}</span>
                  )}
                  {(o.status === 'En preparación' || o.prep[k]) && <span className={`text-xs font-bold ${o.prep[k] ? 'text-ok' : 'text-ink/60'}`}>{o.prep[k] ? '✓ Preparado' : 'Falta preparar'}</span>}
                </li>
              );
            })}
          </ul>
          {o.returns.length > 0 && (
            <>
              <h3 className="mt-5 font-display text-base font-bold">Devolución · {o.returnDate && fmtDate(o.returnDate)}</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Artículo</th><th>Devuelto</th><th>Roto</th><th>Faltante</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {o.returns.map((r) => (
                      <tr key={r.itemId}><td className="py-1.5 pr-2">{s.items.find((i) => i.id === r.itemId)?.name}</td><td>{r.returned}</td><td className={r.broken ? 'font-bold text-bad' : ''}>{r.broken}</td><td className={r.missing ? 'font-bold text-bad' : ''}>{r.missing}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>

        {show && (
          <Card title="De dónde sale el margen">
            <dl className="space-y-1.5 text-sm">
              <Row l="Alquiler" v={money(f.rental)} />
              <Row l="Flete al cliente" v={money(f.freightPrice)} />
              <Row l="Precio al cliente" v={money(f.price)} strong />
              {f.repoCharge > 0 && <Row l="Reposición (cargo aparte)" v={money(f.repoCharge)} />}
              <Row l="Ingresos" v={money(f.income)} strong />
              <Row l={`Lavado (${f.washPieces} piezas)`} v={`− ${money(f.wash)}`} />
              <Row l="Flete (ida y vuelta)" v={`− ${money(f.freightCost)}`} />
              <Row l={`Horas de depósito (${o.realHours ?? o.estHours} h)`} v={`− ${money(f.hours)}`} />
              <Row l="Desgaste de las piezas" v={`− ${money(f.amort)}`} />
              <Row l="Costo operativo" v={`− ${money(f.opCost)}`} strong />
              {f.loss > 0 && <Row l="Pérdida por roturas y faltantes" v={`− ${money(f.loss)}`} strong />}
              <div className="flex items-center justify-between border-t-2 border-ink pt-2 text-base"><dt className="font-extrabold">Margen</dt><dd className="font-display text-2xl font-extrabold">{money(f.margin)} · <MarginTag value={f.pct} below={f.belowMin} /></dd></div>
            </dl>
            {f.loss > 0 && <p className="mt-3 text-xs text-ink/70">La rotura se cuenta una sola vez: como pérdida. Comprar la reposición después no la resta de nuevo.</p>}
          </Card>
        )}
      </div>

      <Card title="Qué se puede hacer ahora">
        <div className="grid gap-4">
          {o.status === 'Presupuestada' && can('editarOrden') && <div><Link href={`/ordenes/${o.id}/editar`} className={btn.secondary}>Editar presupuesto</Link></div>}
          {o.status === 'Presupuestada' && can('confirmarOrden') && (
            <div className="grid gap-2">
              {f.belowMin && (
                <label className="text-sm font-semibold">Motivo para confirmar con margen bajo ({pct(f.pct)})
                  <textarea className={field} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: cliente habitual, se acordó el precio" />
                </label>
              )}
              <div><button className={btn.primary} onClick={() => act('confirmarOrden', { reason }, 'Orden confirmada: ya reserva las piezas.')}>Confirmar orden</button></div>
            </div>
          )}
          {o.status === 'Confirmada' && can('iniciarPreparacion') && <div><button className={btn.primary} onClick={() => act('iniciarPreparacion', {}, 'Preparación iniciada.')}>Iniciar preparación</button></div>}
          {o.status === 'En preparación' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {can('cargarHoras') && (
                <div className="flex items-end gap-2">
                  <label className="flex-1 text-sm font-semibold">Horas reales de armado<input className={field} inputMode="decimal" placeholder={String(o.realHours ?? o.estHours)} value={hours} onChange={(e) => setHours(e.target.value.replace(',', '.'))} /></label>
                  <button className={btn.secondary} onClick={() => act('cargarHoras', { hours: Number(hours) }, 'Horas cargadas: el costo se actualizó.')}>Cargar</button>
                </div>
              )}
              {can('marcarLista') && <div className="flex items-end"><button className={btn.primary} onClick={() => act('marcarLista', {}, 'La orden está lista para entregar.')}>Marcar lista para entregar</button></div>}
            </div>
          )}
          {o.status === 'Lista para entregar' && can('entregar') && <div><button className={btn.primary} onClick={() => act('entregar', {}, 'Orden entregada.')}>{o.mode === 'entrega' ? 'Registrar entrega' : 'Registrar retiro'}</button></div>}
          {o.status === 'Entregada' && can('registrarDevolucion') && (
            <div className="grid gap-3">
              <p className="text-sm">Todo vuelve sin lavar, en sus envases. Anotá solo lo roto o faltante; el resto se cuenta como devuelto.</p>
              <label className="max-w-xs text-sm font-semibold">Fecha de devolución<input type="date" className={field} value={retDate} onChange={(e) => setRetDate(e.target.value)} /></label>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Artículo</th><th>Salió</th><th>Rotos</th><th>Faltan</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {Object.entries(exp).map(([itemId, q]) => (
                      <tr key={itemId}>
                        <td className="py-1.5 pr-2">{s.items.find((i) => i.id === itemId)?.name}</td><td className="pr-2 font-bold">{q}</td>
                        <td className="pr-2"><input aria-label="Rotos" className={`${field} !mt-0 w-20`} inputMode="numeric" placeholder="0" value={ret[itemId]?.broken ?? ''} onChange={(e) => setRet({ ...ret, [itemId]: { broken: e.target.value, missing: ret[itemId]?.missing ?? '' } })} /></td>
                        <td><input aria-label="Faltantes" className={`${field} !mt-0 w-20`} inputMode="numeric" placeholder="0" value={ret[itemId]?.missing ?? ''} onChange={(e) => setRet({ ...ret, [itemId]: { missing: e.target.value, broken: ret[itemId]?.broken ?? '' } })} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div><button className={btn.primary} onClick={sendReturn}>Registrar devolución</button></div>
            </div>
          )}
          {o.status === 'Devuelta' && can('cobrarReposicion') && (
            <div><p className="mb-2 text-sm">Hay {money(f.repoCharge)} de reposición para cobrar. Al cobrarla, la orden se cierra.</p><button className={btn.primary} onClick={() => act('cobrarReposicion', {}, 'Reposición cobrada. Orden cerrada.')}>Marcar reposición cobrada</button></div>
          )}
          {f.loss > 0 && !bought && can('comprarReposicion') && (
            <div><button className={btn.secondary} onClick={() => act('comprarReposicion', {}, 'Compra registrada: no resta otra vez porque la pérdida ya estaba reconocida.')}>Registrar compra de reposición ({money(f.loss)})</button></div>
          )}
          {['Presupuestada', 'Confirmada', 'En preparación', 'Lista para entregar'].includes(o.status) && can('cancelarOrden') && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-sm font-semibold">Motivo de cancelación<input className={field} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} /></label>
              <button className={btn.danger} onClick={() => window.confirm('¿Cancelar la orden? Se liberan las piezas.') && act('cancelarOrden', { reason: cancelReason }, 'Orden cancelada: las piezas quedaron libres.')}>Cancelar orden</button>
            </div>
          )}
          {(o.status === 'Cerrada' || o.status === 'Cancelada') && !o.archived && can('archivarOrden') && <div><button className={btn.secondary} onClick={() => act('archivarOrden', {}, 'Orden archivada: sale de las listas activas.')}>Archivar</button></div>}
          {o.archived && <p className="text-sm font-semibold">Esta orden está archivada: se ve con «Ver archivadas».</p>}
          {!(['Cerrada', 'Cancelada'].includes(o.status) && o.archived) && (
            <p className="text-sm text-ink/70">Tu perfil solo ve las acciones que le corresponden. Los pasos siguen el orden: Presupuestada → Confirmada → En preparación → Lista para entregar → Entregada → Devuelta → Cerrada.</p>
          )}
        </div>
      </Card>

      <Card title="Resumen para el cliente">
        <textarea readOnly rows={Math.min(14, text.split('\n').length + 1)} className={`${field} font-mono text-xs`} value={text} aria-label="Texto del resumen" />
        <div className="mt-3 flex flex-wrap gap-2">
          <a className={btn.primary} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Compartir por WhatsApp</a>
          <button className={btn.secondary} onClick={copy}>{copied ? '✓ Copiado' : 'Copiar texto'}</button>
        </div>
        <p className="mt-2 text-xs text-ink/70">Se abre WhatsApp con el texto escrito; vos elegís a quién enviarlo. No se manda nada solo.</p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Historial">
          {events.length === 0 ? <p className="text-sm">Sin movimientos.</p> : (
            <ol className="space-y-3 border-l-2 border-line pl-4 text-sm">
              {events.map((e) => (
                <li key={e.id}>
                  <p className="font-bold">{e.from && e.to && e.from !== e.to ? `${e.from} → ${e.to}` : e.type.replace(/_/g, ' ')}</p>
                  <p>{e.effect}</p>
                  {e.reason && <p className="italic">Motivo: {e.reason}</p>}
                  <p className="text-xs text-ink/60">{fmtDateTime(e.at)} · {e.actor}{e.commandId ? ` · ${e.commandId}` : ' · antecedente de la semilla'}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="Conciliación con los eventos">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Concepto</th><th className="text-right">Ficha</th><th className="text-right">Eventos</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rec.rows.map((r) => (<tr key={r.label}><td className="py-1.5">{r.label}</td><td className="text-right">{money(r.ficha)}</td><td className="text-right">{money(r.eventos)}</td></tr>))}
            </tbody>
          </table>
          <p className={`mt-3 text-sm font-bold ${rec.ok ? 'text-ok' : 'text-bad'}`}>{rec.ok ? '✓ Los totales de la ficha coinciden con los eventos.' : '⚠ Hay una diferencia entre la ficha y los eventos (se muestra tal cual).'}</p>
          {!isCounted(o) && <p className="mt-1 text-xs text-ink/70">Una orden sin confirmar o cancelada no cuenta en los totales.</p>}
        </Card>
      </div>

      {o.status !== 'Presupuestada' && can('crearPropuesta') && (
        <Card title="Pedir una corrección">
          <p className="mb-3 text-sm">Una orden confirmada no se reescribe: la corrección queda como propuesta y, si Administración la aprueba, como ajuste vinculado.</p>
          {proposals.length > 0 && (
            <ul className="mb-4 space-y-1 text-sm">
              {proposals.map((p) => <li key={p.id}><b>{p.kind === 'ajuste' ? `Ajuste ${money(p.changes.amount ?? 0)}` : 'Cambio'}</b>: {p.changes.note} — <i>{p.decision}</i></li>)}
            </ul>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Tipo
              <select className={field} value={prop.kind} onChange={(e) => setProp({ ...prop, kind: e.target.value })}><option value="ajuste">Ajuste de importe</option><option value="cambio">Cambio de datos</option></select>
            </label>
            {prop.kind === 'ajuste' && <label className="text-sm font-semibold">Importe (negativo si resta)<input className={field} inputMode="decimal" value={prop.amount} onChange={(e) => setProp({ ...prop, amount: e.target.value.replace(',', '.') })} /></label>}
            <label className="text-sm font-semibold sm:col-span-2">Qué cambiaría<input className={field} value={prop.note} onChange={(e) => setProp({ ...prop, note: e.target.value })} /></label>
            <label className="text-sm font-semibold sm:col-span-2">Motivo<input className={field} value={prop.reason} onChange={(e) => setProp({ ...prop, reason: e.target.value })} /></label>
          </div>
          <div className="mt-3"><button className={btn.secondary} onClick={() => act('crearPropuesta', { recordType: 'orden', recordId: o.id, kind: prop.kind, amount: prop.kind === 'ajuste' ? Number(prop.amount) : undefined, note: prop.note, reason: prop.reason }, 'Propuesta enviada a Administración.') && setProp({ kind: 'ajuste', amount: '', note: '', reason: '' })}>Enviar propuesta</button></div>
        </Card>
      )}
    </Screen>
  );
}

function Row({ l, v, strong }: { l: string; v: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'border-t border-line pt-1.5 font-bold' : ''}`}>
      <dt>{l}</dt>
      <dd className="whitespace-nowrap">{v}</dd>
    </div>
  );
}
