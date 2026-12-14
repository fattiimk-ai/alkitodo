'use client';

import { useState } from 'react';

import { Card } from '@/components/ui';
import { Screen, field } from '@/components/alki/ui';
import { CATEGORIES } from '@/lib/alki/catalog';
import { addDays, brokenTotal, reservedQty, totalStock, weekday } from '@/lib/alki/engine';
import { fmtDate, money } from '@/lib/alki/format';
import { useApp } from '@/lib/alki/store';

export default function StockPage() {
  const { state: s, today } = useApp();
  let sat = today;
  while (weekday(sat) !== 6) sat = addDays(sat, 1);
  const [date, setDate] = useState(sat);
  const [days, setDays] = useState('1');
  const n = Math.max(1, Math.min(30, Math.floor(Number(days)) || 1));
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const end = ok ? addDays(date, n - 1) : date;

  return (
    <Screen title="Stock" description="Cuántas piezas quedan libres para cada fecha. Las reservas son las órdenes Confirmadas, en preparación, listas, entregadas o recién devueltas.">
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold">Fecha de uso<input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="text-sm font-semibold">Días<input className={field} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></label>
          <p className="self-end pb-2 text-sm font-bold">{ok ? `${fmtDate(date)}${n > 1 ? ` al ${fmtDate(end)}` : ''}` : 'Elegí una fecha'}</p>
        </div>
      </Card>
      {CATEGORIES.map((c) => (
        <Card key={c} title={c}>
          <div className="-m-4 overflow-x-auto sm:-m-6">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-xs uppercase tracking-wide text-ink/70">
                <tr><th className="px-4 py-2">Artículo</th><th className="px-4 py-2 text-right">Disponible</th><th className="hidden px-4 py-2 text-right sm:table-cell">Reservado</th><th className="hidden px-4 py-2 text-right sm:table-cell">Stock total</th><th className="hidden px-4 py-2 text-right md:table-cell">Por día</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {s.items.filter((i) => i.category === c).map((i) => {
                  const total = totalStock(s, i.id);
                  const res = ok ? reservedQty(s, i.id, date, end) : 0;
                  const left = total - res;
                  const low = left <= total * 0.1;
                  const lost = brokenTotal(s, i.id);
                  return (
                    <tr key={i.id}>
                      <td className="px-4 py-2.5"><b>{i.name}</b><div className="text-xs text-ink/70 sm:hidden">Stock {total} · reservado {res}</div></td>
                      <td className="px-4 py-2.5 text-right"><span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-extrabold ${low ? 'bg-bad text-white' : 'bg-ok/15 text-ink'}`}>{low && <span aria-hidden>⚠</span>}{left}</span></td>
                      <td className="hidden px-4 py-2.5 text-right sm:table-cell">{res}</td>
                      <td className="hidden px-4 py-2.5 text-right sm:table-cell">{total}{lost > 0 && <span className="block text-xs text-bad">{lost} dados de baja por roturas</span>}</td>
                      <td className="hidden px-4 py-2.5 text-right md:table-cell">{money(i.pricePerDay)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
      <Card title="Paquetes">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {s.packs.map((p) => {
            const can = Math.min(...p.parts.map((q) => Math.floor((totalStock(s, q.itemId) - (ok ? reservedQty(s, q.itemId, date, end) : 0)) / q.qty)));
            return <li key={p.id} className="rounded-lg border border-line p-3"><b>{p.name}</b> · {money(p.price)} por día<br />{can > 0 ? `Quedan ${can} para esa fecha` : 'No quedan para esa fecha'}</li>;
          })}
        </ul>
      </Card>
    </Screen>
  );
}
