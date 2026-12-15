'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { Card } from '@/components/ui';
import { Empty, MarginTag, Screen, StatusBadge, btn, field } from '@/components/alki/ui';
import { computeOrder, isCounted, STATUSES } from '@/lib/alki/engine';
import { fmtDay, money } from '@/lib/alki/format';
import { ordersCsv, zoneName } from '@/lib/alki/metrics';
import { useApp } from '@/lib/alki/store';

export default function OrdenesPage() {
  const { state: s, can } = useApp();
  const [status, setStatus] = useState('');
  const [zone, setZone] = useState('');
  const [q, setQ] = useState('');
  const [archived, setArchived] = useState(false);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return s.orders
      .filter((o) => !!o.archived === archived)
      .filter((o) => !status || o.status === status)
      .filter((o) => !zone || zoneName(s, o) === zone)
      .filter((o) => !t || String(o.number).includes(t) || (s.customers.find((c) => c.id === o.customerId)?.name.toLowerCase().includes(t) ?? false))
      .sort((a, b) => (a.useDate < b.useDate ? 1 : -1));
  }, [s, status, zone, q, archived]);
  const zones = ['Retiro en el local', ...s.config.zones.map((z) => z.name)];
  const counts = STATUSES.map((st) => ({ st, n: s.orders.filter((o) => !o.archived && o.status === st).length }));

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + ordersCsv(s, rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ordenes-alkitodo.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Screen
      title="Órdenes"
      description="Cada pedido con su precio, su costo real y el margen que deja."
      action={can('crearOrden') ? <Link href="/ordenes/nueva" className={btn.accent}>+ Nueva orden</Link> : undefined}
    >
      <div className="flex flex-wrap gap-2" aria-label="Órdenes por estado">
        {counts.map(({ st, n }) => (
          <button key={st} onClick={() => setStatus(status === st ? '' : st)} aria-pressed={status === st} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${status === st ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'}`}>
            {st} · {n}
          </button>
        ))}
      </div>
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-sm font-semibold sm:col-span-2">Buscar por número o cliente<input className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej.: 1012 o Lucía" /></label>
          <label className="text-sm font-semibold">Modalidad o zona
            <select className={field} value={zone} onChange={(e) => setZone(e.target.value)}>
              <option value="">Todas</option>
              {zones.map((z) => <option key={z}>{z}</option>)}
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Ver archivadas</label>
        </div>
      </Card>
      {rows.length === 0 ? (
        <Empty title="No hay órdenes con esos filtros">Probá sacar un filtro{can('crearOrden') && ' o crear una orden nueva'}.</Empty>
      ) : (
        <Card className="overflow-hidden" title={`${rows.length} ${rows.length === 1 ? 'orden' : 'órdenes'}`} action={<button className={btn.secondary} onClick={exportCsv}>Exportar CSV</button>}>
          <div className="-m-4 overflow-x-auto sm:-m-6">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-xs uppercase tracking-wide text-ink/70">
                <tr>
                  <th className="px-4 py-3">Orden</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Fecha de uso</th>
                  <th className="hidden px-4 py-3 md:table-cell">Zona</th>
                  <th className="hidden px-4 py-3 text-right sm:table-cell">Precio</th>
                  <th className="px-4 py-3 text-right">Margen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((o) => {
                  const f = computeOrder(s, o);
                  const c = s.customers.find((x) => x.id === o.customerId);
                  return (
                    <tr key={o.id} className="hover:bg-paper/70">
                      <td className="px-4 py-3">
                        <Link href={`/ordenes/${o.id}`} className="font-bold text-brand underline-offset-2 hover:underline">#{o.number} · {c?.name}</Link>
                        <div className="mt-1 flex flex-wrap items-center gap-2"><StatusBadge status={o.status} /><span className="text-xs text-ink/70 sm:hidden">{fmtDay(o.useDate)}</span></div>
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">{fmtDay(o.useDate)}{o.days > 1 && ` · ${o.days} días`}</td>
                      <td className="hidden px-4 py-3 md:table-cell">{zoneName(s, o)}</td>
                      <td className="hidden px-4 py-3 text-right font-semibold sm:table-cell">{isCounted(o) || o.status === 'Presupuestada' ? money(f.price + f.repoCharge) : '—'}</td>
                      <td className="px-4 py-3 text-right">{isCounted(o) || o.status === 'Presupuestada' ? <MarginTag value={f.pct} below={f.belowMin} /> : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </Screen>
  );
}
