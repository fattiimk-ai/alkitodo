import { addDays, computeOrder, isCounted, reservedQty, totalStock, weekday, r2 } from './engine';
import type { Order, State } from './types';

export const activeOrders = (s: State) => s.orders.filter((o) => !o.archived);
export const countedOrders = (s: State) => s.orders.filter(isCounted);
export const monthOf = (d: string) => d.slice(0, 7);

export interface Totals { n: number; income: number; opCost: number; loss: number; margin: number; pct: number | null }
export function totalsOf(s: State, orders: Order[]): Totals {
  let income = 0, opCost = 0, loss = 0, margin = 0, n = 0;
  for (const o of orders) {
    if (!isCounted(o)) continue;
    const f = computeOrder(s, o);
    income += f.income; opCost += f.opCost; loss += f.loss; margin += f.margin; n++;
  }
  return { n, income: r2(income), opCost: r2(opCost), loss: r2(loss), margin: r2(margin), pct: income > 0 ? r2((margin / income) * 100) : null };
}
export const monthTotals = (s: State, month: string) => totalsOf(s, s.orders.filter((o) => monthOf(o.useDate) === month));

export function groupMargins(s: State, keyOf: (o: Order) => string) {
  const g = new Map<string, Order[]>();
  for (const o of countedOrders(s)) g.set(keyOf(o), [...(g.get(keyOf(o)) ?? []), o]);
  return [...g].map(([key, os]) => ({ key, ...totalsOf(s, os) })).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
}
export const zoneName = (s: State, o: Order) => (o.mode === 'retiro' ? 'Retiro en el local' : (s.config.zones.find((z) => z.id === o.zone)?.name ?? 'Entrega'));

export function categoryMargins(s: State) {
  const acc = new Map<string, { revenue: number; cost: number }>();
  for (const o of countedOrders(s)) {
    for (const [k, v] of Object.entries(computeOrder(s, o).byCategory)) {
      const a = acc.get(k) ?? { revenue: 0, cost: 0 };
      acc.set(k, { revenue: a.revenue + v.revenue, cost: a.cost + v.cost });
    }
  }
  return [...acc].map(([key, v]) => ({ key, revenue: r2(v.revenue), cost: r2(v.cost), margin: r2(v.revenue - v.cost), pct: v.revenue > 0 ? r2(((v.revenue - v.cost) / v.revenue) * 100) : null }));
}

export function lastMonths(today: string, n = 6) {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}
export const monthLabel = (m: string) => new Intl.DateTimeFormat('es-UY', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));

export function sixMonths(s: State, today: string) {
  return lastMonths(today).map((m) => {
    const t = monthTotals(s, m);
    return { month: m, billed: t.income, cost: r2(t.opCost + t.loss), n: t.n };
  });
}

export function weekendOccupancy(s: State, today: string) {
  let sat = today;
  while (weekday(sat) !== 6) sat = addDays(sat, 1);
  const first = addDays(sat, -14);
  return Array.from({ length: 8 }, (_, i) => {
    const date = addDays(first, i * 7);
    let best: { name: string; pct: number } | null = null;
    let any = false;
    for (const it of s.items) {
      const res = reservedQty(s, it.id, date, date);
      if (res > 0) any = true;
      const tot = totalStock(s, it.id);
      const pct = tot > 0 ? (res / tot) * 100 : 0;
      if (res > 0 && (!best || pct > best.pct)) best = { name: it.name, pct };
    }
    return { date, any, best };
  });
}

export const replacementsPaid = (s: State) => {
  const paid = s.orders.filter((o) => o.replacementPaid);
  return { n: paid.length, amount: r2(paid.reduce((n, o) => n + computeOrder(s, o).repoCharge, 0)) };
};

export function ordersCsv(s: State, orders: Order[]) {
  const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['Número', 'Cliente', 'Fecha de uso', 'Días', 'Modalidad', 'Zona', 'Estado', 'Precio', 'Reposición', 'Costo', 'Margen $', 'Margen %']];
  for (const o of orders) {
    const f = computeOrder(s, o);
    const c = isCounted(o);
    rows.push([String(o.number), s.customers.find((x) => x.id === o.customerId)?.name ?? '', o.useDate, String(o.days), o.mode, zoneName(s, o), o.status, String(c ? f.price : 0), String(c ? f.repoCharge : 0), String(c ? f.opCost : 0), String(c ? f.margin : 0), c && f.pct !== null ? String(f.pct) : 'Sin datos']);
  }
  return rows.map((r) => r.map(q).join(';')).join('\n');
}
