'use client';

import { useState } from 'react';

import { Card } from '@/components/ui';
import { Empty, Kpi, MarginTag, Notice, Screen, StatusBadge, btn } from '@/components/alki/ui';
import { STATUSES, computeOrder, r2 } from '@/lib/alki/engine';
import { fmtDay, money, pct } from '@/lib/alki/format';
import { categoryMargins, countedOrders, groupMargins, monthLabel, monthOf, monthTotals, ordersCsv, replacementsPaid, sixMonths, totalsOf, weekendOccupancy, zoneName } from '@/lib/alki/metrics';
import { useApp } from '@/lib/alki/store';

export default function MetricasPage() {
  const { state: s, today } = useApp();
  const [all, setAll] = useState(false);
  const month = monthOf(today);
  const mt = monthTotals(s, month);
  const tot = totalsOf(s, s.orders);
  const six = sixMonths(s, today);
  const max = Math.max(1, ...six.flatMap((m) => [m.billed, m.cost]));
  const cat = categoryMargins(s);
  const zones = groupMargins(s, (o) => zoneName(s, o));
  const types = groupMargins(s, (o) => o.eventType);
  const occ = weekendOccupancy(s, today);
  const rep = replacementsPaid(s);
  const perOrder = countedOrders(s).map((o) => ({ o, f: computeOrder(s, o) })).sort((a, b) => (a.f.pct ?? 999) - (b.f.pct ?? 999));
  const low = perOrder.filter((x) => x.f.belowMin).length;
  const counts = STATUSES.map((st) => ({ st, n: s.orders.filter((o) => o.status === st).length }));

  // conciliación: el panel contra las filas de la exportación del listado
  const rows = ordersCsv(s, s.orders).split('\n').slice(1).map((l) => l.split(';').map((c) => c.replace(/^"|"$/g, '')));
  const csvIncome = r2(rows.reduce((n, r) => n + Number(r[7]) + Number(r[8]), 0));
  const csvMargin = r2(rows.reduce((n, r) => n + Number(r[10]), 0));
  const csvCount = rows.length;
  const coincide = Math.abs(csvIncome - tot.income) < 0.01 && Math.abs(csvMargin - tot.margin) < 0.01 && csvCount === s.orders.length;

  return (
    <Screen title="Métricas" description="Cuánto deja cada orden de verdad: facturación, margen y qué conviene más." roles={['administracion']}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Facturación del mes" value={mt.n ? money(mt.income) : 'Sin datos'} sub={mt.n ? `${mt.n} órdenes con uso este mes` : 'No hay órdenes confirmadas este mes'} />
        <Kpi tone="accent" label="Margen total" value={tot.pct === null ? 'Sin datos' : pct(tot.pct)} sub={tot.n ? `${money(tot.margin)} en ${tot.n} órdenes` : undefined} />
        <Kpi label="Órdenes bajo el mínimo" value={String(low)} sub={`mínimo ${s.config.minMargin}% de margen`} />
        <Kpi label="Reposiciones cobradas" value={rep.n ? money(rep.amount) : 'Sin datos'} sub={rep.n ? `${rep.n} órdenes` : 'Todavía no se cobró ninguna'} />
      </div>

      <Card title="Facturado contra costo · últimos 6 meses">
        {six.every((m) => m.n === 0) ? <Empty title="Sin datos">No hay órdenes confirmadas en estos meses.</Empty> : (
          <>
            <svg viewBox="0 0 600 240" role="img" aria-label="Gráfico de barras de facturado y costo por mes" className="w-full">
              {six.map((m, i) => {
                const x = 20 + i * 96;
                const h1 = (m.billed / max) * 170;
                const h2 = (m.cost / max) * 170;
                return (
                  <g key={m.month}>
                    <rect x={x} y={190 - h1} width="38" height={h1} className="fill-brand" />
                    <rect x={x + 42} y={190 - h2} width="38" height={h2} className="fill-accent" />
                    <text x={x + 40} y="210" textAnchor="middle" className="fill-ink text-[13px] font-bold">{monthLabel(m.month)}</text>
                    <text x={x + 19} y={184 - h1} textAnchor="middle" className="fill-ink text-[10px]">{m.billed ? Math.round(m.billed / 1000) + ' mil' : ''}</text>
                    <text x={x + 61} y={184 - h2} textAnchor="middle" className="fill-ink text-[10px]">{m.cost ? Math.round(m.cost / 1000) + ' mil' : ''}</text>
                  </g>
                );
              })}
              <line x1="10" y1="190" x2="590" y2="190" className="stroke-line" />
            </svg>
            <p className="flex flex-wrap gap-4 text-sm font-semibold"><span><span className="mr-1 inline-block h-3 w-3 bg-brand" />Facturado</span><span><span className="mr-1 inline-block h-3 w-3 bg-accent" />Costo (operativo + roturas)</span></p>
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Mes</th><th className="text-right">Facturado</th><th className="text-right">Costo</th></tr></thead>
              <tbody className="divide-y divide-line">{six.map((m) => <tr key={m.month}><td className="py-1">{monthLabel(m.month)}</td><td className="text-right">{m.n ? money(m.billed) : 'Sin datos'}</td><td className="text-right">{m.n ? money(m.cost) : 'Sin datos'}</td></tr>)}</tbody>
            </table>
          </>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <MarginTable title="Margen por zona o retiro" rows={zones.map((z) => ({ key: z.key, n: z.n, pct: z.pct, margin: z.margin }))} />
        <MarginTable title="Margen por tipo de evento" rows={types.map((z) => ({ key: z.key, n: z.n, pct: z.pct, margin: z.margin }))} />
        <Card title="Margen por categoría">
          {cat.length === 0 ? <Empty title="Sin datos" /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Categoría</th><th className="text-right">Margen</th><th className="text-right">Directo $</th></tr></thead>
              <tbody className="divide-y divide-line">{cat.map((c) => <tr key={c.key}><td className="py-1.5">{c.key}</td><td className="text-right"><MarginTag value={c.pct} /></td><td className="text-right">{money(c.margin)}</td></tr>)}</tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-ink/70">Margen directo: alquiler menos lavado y desgaste de cada categoría. El flete y las horas no se reparten.</p>
        </Card>
        <Card title="Ocupación por fin de semana">
          <ul className="divide-y divide-line text-sm">
            {occ.map((w) => (
              <li key={w.date} className="flex items-center justify-between gap-3 py-2">
                <span className="font-bold">Sáb {fmtDay(w.date)}</span>
                {w.best ? <span>{pct(w.best.pct)} de {w.best.name.toLowerCase()}</span> : <span className="text-ink/70">Sin datos (sin órdenes)</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink/70">Se muestra el artículo más ocupado de cada sábado.</p>
        </Card>
      </div>

      <Card title="Margen por orden" action={<button className={btn.secondary} onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver las ${perOrder.length}`}</button>}>
        {perOrder.length === 0 ? <Empty title="Sin datos">Todavía no hay órdenes confirmadas.</Empty> : (
          <div className="-m-4 overflow-x-auto sm:-m-6">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-xs uppercase text-ink/70"><tr><th className="px-4 py-2">Orden</th><th className="hidden px-4 py-2 text-right sm:table-cell">Precio</th><th className="hidden px-4 py-2 text-right sm:table-cell">Costo</th><th className="px-4 py-2 text-right">Margen</th></tr></thead>
              <tbody className="divide-y divide-line">
                {(all ? perOrder : perOrder.slice(0, 8)).map(({ o, f }) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2"><a className="font-bold text-brand underline" href={`/ordenes/${o.id}`}>#{o.number}</a> · {s.customers.find((c) => c.id === o.customerId)?.name}<div><StatusBadge status={o.status} /></div></td>
                    <td className="hidden px-4 py-2 text-right sm:table-cell">{money(f.income)}</td>
                    <td className="hidden px-4 py-2 text-right sm:table-cell">{money(f.opCost + f.loss)}</td>
                    <td className="px-4 py-2 text-right"><MarginTag value={f.pct} below={f.belowMin} /><div className="text-xs">{money(f.margin)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!all && perOrder.length > 8 && <p className="mt-3 text-xs text-ink/70">Se muestran primero las de menor margen.</p>}
      </Card>

      <Card title="El panel coincide con el listado">
        <div className="flex flex-wrap gap-2">{counts.map(({ st, n }) => <span key={st} className="rounded-full border border-line bg-white px-3 py-1 text-sm"><b>{n}</b> {st}</span>)}</div>
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Dato</th><th className="text-right">Panel</th><th className="text-right">Listado (exportación)</th></tr></thead>
          <tbody className="divide-y divide-line">
            <tr><td className="py-1.5">Facturación (órdenes confirmadas o más)</td><td className="text-right">{money(tot.income)}</td><td className="text-right">{money(csvIncome)}</td></tr>
            <tr><td className="py-1.5">Margen total</td><td className="text-right">{money(tot.margin)}</td><td className="text-right">{money(csvMargin)}</td></tr>
            <tr><td className="py-1.5">Órdenes</td><td className="text-right">{s.orders.length}</td><td className="text-right">{csvCount}</td></tr>
          </tbody>
        </table>
        <div className="mt-3"><Notice kind={coincide ? 'ok' : 'bad'} title={coincide ? 'Coinciden' : 'Hay una diferencia: revisá los registros de origen'} /></div>
      </Card>
    </Screen>
  );
}

function MarginTable({ title, rows }: { title: string; rows: { key: string; n: number; pct: number | null; margin: number }[] }) {
  return (
    <Card title={title}>
      {rows.length === 0 ? <Empty title="Sin datos" /> : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs uppercase text-ink/70"><th className="py-1">Grupo</th><th className="text-right">Órdenes</th><th className="text-right">Margen</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r) => <tr key={r.key}><td className="py-1.5">{r.key}</td><td className="text-right">{r.n}</td><td className="text-right"><MarginTag value={r.pct} /><div className="text-xs">{money(r.margin)}</div></td></tr>)}</tbody>
        </table>
      )}
    </Card>
  );
}
