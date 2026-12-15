import { TZ } from './catalog';
import type {
  Command,
  CommandRecord,
  Config,
  DomainEvent,
  LedgerEntry,
  LedgerKind,
  Line,
  Order,
  OrderSnapshot,
  Role,
  State,
  Status,
} from './types';

// ---------- fechas y redondeo ----------
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const todayIn = (now: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime());
export const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// ---------- estados ----------
export const TRANSITIONS: Record<Status, Status[]> = {
  Presupuestada: ['Confirmada', 'Cancelada'],
  Confirmada: ['En preparación', 'Cancelada'],
  'En preparación': ['Lista para entregar', 'Cancelada'],
  'Lista para entregar': ['Entregada', 'Cancelada'],
  Entregada: ['Devuelta', 'Cerrada'],
  Devuelta: ['Cerrada'],
  Cerrada: [],
  Cancelada: [],
};
export const STATUSES = Object.keys(TRANSITIONS) as Status[];
export const COUNTED: Status[] = ['Confirmada', 'En preparación', 'Lista para entregar', 'Entregada', 'Devuelta', 'Cerrada'];
export const isCounted = (o: Order) => COUNTED.includes(o.status);

export const PERMISSIONS: Record<Role, string[]> = {
  mostrador: ['crearOrden', 'editarOrden', 'confirmarOrden', 'cancelarOrden', 'archivarOrden', 'cobrarReposicion', 'crearPropuesta'],
  deposito: ['iniciarPreparacion', 'marcarPreparado', 'cargarHoras', 'marcarLista', 'entregar', 'registrarDevolucion', 'crearPropuesta'],
  administracion: [
    'crearOrden', 'editarOrden', 'confirmarOrden', 'cancelarOrden', 'archivarOrden', 'cobrarReposicion', 'crearPropuesta',
    'iniciarPreparacion', 'marcarPreparado', 'cargarHoras', 'marcarLista', 'entregar', 'registrarDevolucion',
    'guardarConfig', 'editarArticulo', 'decidirPropuesta', 'cerrarMes', 'comprarReposicion',
  ],
};
export const can = (role: Role | null, type: string) => !!role && PERMISSIONS[role].includes(type);

// ---------- contexto de precios (vigente o congelado) ----------
export interface Ctx {
  config: Config;
  price: (l: Line) => number;
  repl: (itemId: string) => number;
}
export function ctxFor(s: State, o?: { snapshot?: OrderSnapshot }): Ctx {
  const snap = o?.snapshot;
  const live = (l: Line) =>
    l.kind === 'item'
      ? (s.items.find((i) => i.id === l.refId)?.pricePerDay ?? 0)
      : (s.packs.find((p) => p.id === l.refId)?.price ?? 0);
  return {
    config: snap?.config ?? s.config,
    price: (l) => (snap ? (snap.prices[`${l.kind}:${l.refId}`] ?? live(l)) : live(l)),
    repl: (id) => (snap ? (snap.repl[id] ?? 0) : (s.items.find((i) => i.id === id)?.replacement ?? 0)),
  };
}
export const lineKey = (l: Line) => `${l.kind}:${l.refId}`;
export function freeze(s: State, lines: Line[], at: string): OrderSnapshot {
  const prices: Record<string, number> = {};
  for (const l of lines) prices[lineKey(l)] = ctxFor(s).price(l);
  const repl: Record<string, number> = {};
  for (const it of s.items) repl[it.id] = it.replacement;
  return { config: structuredClone(s.config), prices, repl, at };
}

/** Piezas físicas de cada artículo (los paquetes se abren en sus componentes). */
export function expand(s: State, lines: Line[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of lines) {
    if (l.kind === 'item') out[l.refId] = (out[l.refId] ?? 0) + l.qty;
    else for (const p of s.packs.find((x) => x.id === l.refId)?.parts ?? []) out[p.itemId] = (out[p.itemId] ?? 0) + p.qty * l.qty;
  }
  return out;
}
export const lineName = (s: State, l: Line) =>
  (l.kind === 'item' ? s.items.find((i) => i.id === l.refId)?.name : s.packs.find((p) => p.id === l.refId)?.name) ?? l.refId;

function washRate(cls: string, c: Config) {
  return cls === 'basic' ? c.washBasic : cls === 'linen' ? c.washLinen : cls === 'napkin' ? c.washNapkin : cls === 'equip' ? c.washEquip : c.washFurniture;
}

// ---------- cálculo de una orden ----------
export interface Fin {
  counted: boolean;
  rental: number;
  freightPrice: number;
  price: number;
  wash: number;
  washPieces: number;
  freightCost: number;
  hours: number;
  amort: number;
  opCost: number;
  repoCharge: number;
  loss: number;
  income: number;
  margin: number;
  pct: number | null;
  belowMin: boolean;
  /** margen por categoría (alquiler menos lavado y amortización) */
  byCategory: Record<string, { revenue: number; cost: number }>;
}
export function computeOrder(s: State, o: Order): Fin {
  const ctx = ctxFor(s, o);
  const c = ctx.config;
  const pieces = expand(s, o.lines);
  let rental = 0;
  const byCategory: Fin['byCategory'] = {};
  const bump = (cat: string, rev: number, cost: number) => {
    byCategory[cat] ??= { revenue: 0, cost: 0 };
    byCategory[cat].revenue += rev;
    byCategory[cat].cost += cost;
  };
  for (const l of o.lines) {
    const v = l.qty * ctx.price(l) * o.days;
    rental += v;
    if (l.kind === 'item') bump(s.items.find((i) => i.id === l.refId)?.category ?? 'Otros', v, 0);
    else bump('Paquetes', v, 0);
  }
  let wash = 0;
  let washPieces = 0;
  let amort = 0;
  const packIds = new Set(o.lines.filter((l) => l.kind === 'pack').map((l) => l.refId));
  for (const [id, q] of Object.entries(pieces)) {
    const it = s.items.find((i) => i.id === id);
    if (!it) continue;
    const rate = washRate(it.washClass, c);
    const w = q * rate;
    const a = (q * ctx.repl(id) * c.amortPct) / 100;
    wash += w;
    if (rate > 0) washPieces += q;
    amort += a;
    // costo directo: los componentes de paquetes van a "Paquetes"
    const viaPack = packIds.size
      ? o.lines.filter((l) => l.kind === 'pack').reduce((acc, l) => acc + (s.packs.find((p) => p.id === l.refId)?.parts.filter((p) => p.itemId === id).reduce((x, p) => x + p.qty * l.qty, 0) ?? 0), 0)
      : 0;
    const direct = q - viaPack;
    const unit = w / (q || 1) + a / (q || 1);
    if (direct > 0) bump(it.category, 0, unit * direct);
    if (viaPack > 0) bump('Paquetes', 0, unit * viaPack);
  }
  const zone = o.mode === 'entrega' ? c.zones.find((z) => z.id === o.zone) : undefined;
  const freightPrice = zone?.price ?? 0;
  const freightCost = zone?.cost ?? 0;
  const hours = (o.realHours ?? o.estHours) * c.depotHour;
  const repoUnits = o.returns.reduce((n, r) => n + r.broken + r.missing, 0);
  const repoCharge = o.returns.reduce((n, r) => n + (r.broken + r.missing) * ctx.repl(r.itemId), 0);
  const counted = isCounted(o);
  const price = rental + freightPrice;
  const opCost = wash + freightCost + hours + amort;
  const income = price + repoCharge;
  const margin = income - opCost - repoCharge;
  const pct = income > 0 ? (margin / income) * 100 : null;
  void repoUnits;
  const fin: Fin = {
    counted,
    rental: r2(rental),
    freightPrice,
    price: r2(price),
    wash: r2(wash),
    washPieces,
    freightCost,
    hours: r2(hours),
    amort: r2(amort),
    opCost: r2(opCost),
    repoCharge: r2(repoCharge),
    loss: r2(repoCharge),
    income: r2(income),
    margin: r2(margin),
    pct: pct === null ? null : r2(pct),
    belowMin: pct !== null && r2(pct) < c.minMargin,
    byCategory,
  };
  return fin;
}

// ---------- asientos (ledger) y reconciliación ----------
export function confirmLedger(f: Fin, evId: string, estHours: number, rate: number): LedgerEntry[] {
  const raw: [LedgerKind, number][] = [
    ['ingreso_alquiler', f.rental],
    ['ingreso_flete', f.freightPrice],
    ['costo_lavado', f.wash],
    ['costo_flete', f.freightCost],
    ['costo_horas', r2(estHours * rate)],
    ['costo_amortizacion', f.amort],
  ];
  return raw.filter(([, a]) => a !== 0).map(([kind, amount], i) => ({ id: `${evId}-l${i + 1}`, kind, amount }));
}
export interface LedgerTotals {
  income: number;
  opCost: number;
  loss: number;
  adjust: number;
  purchases: number;
  margin: number;
}
/** Ingresos − costo operativo − pérdidas. Una compra de reposición ya reconocida como pérdida no vuelve a restar. */
export function ledgerTotals(entries: LedgerEntry[]): LedgerTotals {
  const ids = new Set(entries.map((e) => e.id));
  let income = 0, opCost = 0, loss = 0, adjust = 0, purchases = 0, unlinked = 0;
  for (const e of entries) {
    if (e.kind.startsWith('ingreso_')) income += e.amount;
    else if (e.kind.startsWith('costo_')) opCost += e.amount;
    else if (e.kind === 'perdida_rotura') loss += e.amount;
    else if (e.kind === 'ajuste') adjust += e.amount;
    else if (e.kind === 'compra_reposicion') {
      purchases += e.amount;
      if (!(e.lossRef && ids.has(e.lossRef))) unlinked += e.amount;
    }
  }
  loss += unlinked;
  return { income: r2(income), opCost: r2(opCost), loss: r2(loss), adjust: r2(adjust), purchases: r2(purchases), margin: r2(income - opCost - loss + adjust) };
}
export const orderLedger = (s: State, orderId: string) => s.events.filter((e) => e.orderId === orderId).flatMap((e) => e.ledger);
export function reconcileOrder(s: State, o: Order) {
  const f = computeOrder(s, o);
  const t = ledgerTotals(orderLedger(s, o.id));
  const adj = t.adjust;
  const exp = f.counted ? { income: f.income, opCost: f.opCost, loss: f.loss, margin: f.margin } : { income: 0, opCost: 0, loss: 0, margin: 0 };
  const rows = [
    { label: 'Ingresos', ficha: exp.income, eventos: t.income },
    { label: 'Costo operativo', ficha: exp.opCost, eventos: t.opCost },
    { label: 'Pérdidas por roturas', ficha: exp.loss, eventos: t.loss },
    { label: 'Margen', ficha: r2(exp.margin + adj), eventos: t.margin },
  ];
  return { rows, ok: rows.every((r) => Math.abs(r.ficha - r.eventos) < 0.01) };
}

// ---------- disponibilidad ----------
export function orderRange(o: Order) {
  const start = o.useDate;
  let end = addDays(o.useDate, o.days - 1);
  if ((o.status === 'Devuelta' || o.status === 'Cerrada') && o.returnDate) end = o.returnDate;
  return { start, end: end < start ? start : end };
}
export const reserves = (o: Order) => COUNTED.includes(o.status);
export const brokenTotal = (s: State, itemId: string) =>
  s.orders.reduce((n, o) => n + o.returns.filter((r) => r.itemId === itemId).reduce((m, r) => m + r.broken + r.missing, 0), 0);
export const totalStock = (s: State, itemId: string) => (s.items.find((i) => i.id === itemId)?.stock ?? 0) - brokenTotal(s, itemId);
export function reservedQty(s: State, itemId: string, start: string, end: string, excludeId?: string) {
  let n = 0;
  for (const o of s.orders) {
    if (o.id === excludeId || !reserves(o)) continue;
    const r = orderRange(o);
    if (r.start <= end && start <= r.end) n += expand(s, o.lines)[itemId] ?? 0;
  }
  return n;
}
export const availableQty = (s: State, itemId: string, start: string, end: string, excludeId?: string) =>
  totalStock(s, itemId) - reservedQty(s, itemId, start, end, excludeId);

export function availabilityErrors(s: State, lines: Line[], useDate: string, days: number, excludeId?: string) {
  const errs: { field: string; msg: string }[] = [];
  const end = addDays(useDate, days - 1);
  for (const [id, q] of Object.entries(expand(s, lines))) {
    const av = availableQty(s, id, useDate, end, excludeId);
    if (q > av) {
      const name = s.items.find((i) => i.id === id)?.name ?? id;
      errs.push({ field: 'lines', msg: `${name}: pedís ${q} y para esas fechas quedan ${Math.max(av, 0)}.` });
    }
  }
  return errs;
}

// ---------- utilidades de comandos ----------
export class Reject extends Error {
  constructor(public code: string, message: string, public errors?: { field: string; msg: string }[]) {
    super(message);
  }
}
export type Outcome =
  | { ok: true; state: State; duplicate: boolean; result: any }
  | { ok: false; code: string; message: string; errors?: { field: string; msg: string }[] };

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const hashOf = (c: Pick<Command, 'type' | 'entityId' | 'data'>) => stable({ t: c.type, e: c.entityId, d: c.data });

interface H {
  d: State;
  cmd: Command;
  now: Date;
  today: string;
  ev: (e: Omit<DomainEvent, 'id' | 'commandId' | 'at' | 'actor' | 'ledger'> & { ledger?: Omit<LedgerEntry, 'id'>[] }) => DomainEvent;
}
type Handler = (h: H) => any;

const find = (d: State, id: string | null) => {
  const o = d.orders.find((x) => x.id === id);
  if (!o) throw new Reject('NOT_FOUND', 'No encontramos esa orden.');
  return o;
};
function goto(o: Order, to: Status) {
  if (!TRANSITIONS[o.status].includes(to)) throw new Reject('TRANSITION', `Una orden ${o.status.toLowerCase()} no puede pasar a ${to.toLowerCase()}.`);
  o.status = to;
}
function checkVersion(cmd: Command, o: Order) {
  if (cmd.expectedRevision !== o.version)
    throw new Reject('STALE', `La orden cambió mientras la editabas (versión ${o.version}, vos tenías la ${cmd.expectedRevision ?? 'ninguna'}). Actualizá los datos y revisá antes de confirmar.`);
}
const money = (n: number) => `$ ${n.toLocaleString('es-UY', { maximumFractionDigits: 2 })}`;

export interface OrderDraft {
  useDate: string;
  days: number;
  mode: 'retiro' | 'entrega';
  zone: string | null;
  address: string;
  lines: Line[];
  estHours: number;
  eventType: string;
  notes?: string;
}
function normalizeDraft(d: State, raw: OrderDraft, today: string, excludeId?: string): OrderDraft {
  const errs: { field: string; msg: string }[] = [];
  const e = (field: string, msg: string) => errs.push({ field, msg });
  if (!isDate(raw?.useDate)) e('useDate', 'Falta la fecha de uso.');
  else if (raw.useDate < today && !excludeId) e('useDate', 'La fecha de uso no puede ser anterior a hoy.');
  if (!Number.isInteger(raw?.days) || raw.days < 1 || raw.days > 30) e('days', 'Los días tienen que ser un número entero entre 1 y 30.');
  if (raw?.mode !== 'retiro' && raw?.mode !== 'entrega') e('mode', 'Elegí retiro en el local o entrega.');
  if (raw?.mode === 'entrega') {
    if (!d.config.zones.some((z) => z.id === raw.zone)) e('zone', 'Elegí la zona de entrega.');
    if (!raw.address?.trim()) e('address', 'Falta la dirección de entrega.');
  }
  const merged = new Map<string, Line>();
  for (const l of raw?.lines ?? []) {
    if (!Number.isInteger(l.qty) || l.qty < 1) {
      e('lines', 'Cada cantidad tiene que ser un número entero mayor que 0.');
      continue;
    }
    const exists = l.kind === 'item' ? d.items.some((i) => i.id === l.refId) : d.packs.some((p) => p.id === l.refId);
    if (!exists) {
      e('lines', 'Hay un artículo que no existe en el catálogo.');
      continue;
    }
    const k = lineKey(l);
    const prev = merged.get(k);
    merged.set(k, prev ? { ...prev, qty: prev.qty + l.qty } : { ...l });
  }
  if (!merged.size) e('lines', 'Agregá al menos un artículo.');
  if (typeof raw?.estHours !== 'number' || !(raw.estHours >= 0) || raw.estHours > 48) e('estHours', 'Las horas de armado estimadas van de 0 a 48.');
  if (!errs.length) errs.push(...availabilityErrors(d, [...merged.values()], raw.useDate, raw.days, excludeId));
  if (errs.length) throw new Reject('INVALID', errs.length === 1 ? errs[0].msg : 'Revisá los datos marcados antes de guardar.', errs);
  return {
    useDate: raw.useDate,
    days: raw.days,
    mode: raw.mode,
    zone: raw.mode === 'entrega' ? raw.zone : null,
    address: raw.mode === 'entrega' ? raw.address.trim() : '',
    lines: [...merged.values()],
    estHours: raw.estHours,
    eventType: raw.eventType || 'Reunión familiar',
    notes: raw.notes?.trim() || '',
  };
}
function resolveCustomer(d: State, c: any, current?: string): string {
  if (c?.id) {
    if (!d.customers.some((x) => x.id === c.id)) throw new Reject('INVALID', 'El cliente elegido no existe.', [{ field: 'customer', msg: 'El cliente elegido no existe.' }]);
    return c.id;
  }
  if (current && !c) return current;
  const errs: { field: string; msg: string }[] = [];
  if (!c?.name?.trim()) errs.push({ field: 'customerName', msg: 'Falta el nombre del cliente.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c?.email ?? '')) errs.push({ field: 'customerEmail', msg: 'El correo no parece válido.' });
  if (!c?.phone?.trim()) errs.push({ field: 'customerPhone', msg: 'Falta el teléfono.' });
  if (!errs.length && d.customers.some((x) => x.email.toLowerCase() === c.email.trim().toLowerCase()))
    errs.push({ field: 'customerEmail', msg: 'Ya hay un cliente con ese correo: elegilo de la lista.' });
  if (errs.length) throw new Reject('INVALID', errs[0].msg, errs);
  const id = `cli-${d.customers.length + 1}-${d.revision + 1}`;
  d.customers.push({ id, name: c.name.trim(), email: c.email.trim().toLowerCase(), phone: c.phone.trim() });
  return id;
}

const HANDLERS: Record<string, Handler> = {
  crearOrden: ({ d, cmd, today, now, ev }) => {
    const customerId = resolveCustomer(d, cmd.data.customer);
    const draft = normalizeDraft(d, cmd.data.order, today);
    const number = Math.max(1000, ...d.orders.map((o) => o.number)) + 1;
    const o: Order = { id: `ord-${number}`, number, customerId, ...draft, notes: draft.notes, zone: draft.zone as Order['zone'], realHours: null, status: 'Presupuestada', version: 1, createdAt: now.toISOString(), prep: {}, returns: [], replacementPaid: false };
    d.orders.push(o);
    cmd.entityId = o.id;
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_creada', from: null, to: 'Presupuestada', effect: `Presupuesto #${number} creado. No reserva piezas hasta confirmarse.` });
    return { orderId: o.id, number };
  },
  editarOrden: ({ d, cmd, today, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    if (o.status !== 'Presupuestada') throw new Reject('TRANSITION', 'Solo se puede editar una orden Presupuestada.');
    const customerId = resolveCustomer(d, cmd.data.customer, o.customerId);
    Object.assign(o, normalizeDraft(d, cmd.data.order, today, o.id), { customerId });
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_editada', from: o.status, to: o.status, effect: 'Se actualizaron cliente, fechas, entrega o artículos.' });
    return { orderId: o.id };
  },
  confirmarOrden: ({ d, cmd, now, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    goto(o, 'Confirmada');
    const errs = availabilityErrors(d, o.lines, o.useDate, o.days, o.id);
    if (errs.length) throw new Reject('STOCK', 'No alcanza el stock para confirmar esa fecha.', errs);
    const f = computeOrder(d, { ...o, status: 'Confirmada' });
    const reason = String(cmd.data?.reason ?? '').trim();
    if (f.belowMin && reason.length < 5) throw new Reject('MARGIN_REASON', `Esta entrega deja ${Math.round(f.pct ?? 0)}% de margen y el mínimo es ${d.config.minMargin}%. Escribí el motivo para poder confirmar.`, [{ field: 'reason', msg: 'Falta el motivo (mínimo 5 letras).' }]);
    o.snapshot = freeze(d, o.lines, now.toISOString());
    const fz = computeOrder(d, o);
    if (f.belowMin) o.lowMarginReason = reason;
    const e = ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_confirmada', from: 'Presupuestada', to: 'Confirmada', reason: f.belowMin ? reason : undefined, effect: `Reserva piezas del ${o.useDate}. Precio ${money(fz.price)}, costo ${money(fz.opCost)}, margen ${Math.round(fz.pct ?? 0)}%. Precios congelados.` });
    e.ledger = confirmLedger(fz, e.id, o.estHours, o.snapshot.config.depotHour);
    return { orderId: o.id, margin: fz.margin, pct: fz.pct };
  },
  iniciarPreparacion: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    goto(o, 'En preparación');
    o.prep = {};
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'preparacion_iniciada', from: 'Confirmada', to: 'En preparación', effect: 'El depósito empezó a preparar la orden.' });
    return { orderId: o.id };
  },
  marcarPreparado: ({ d, cmd }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    if (o.status !== 'En preparación') throw new Reject('TRANSITION', 'Solo se marcan artículos mientras la orden está En preparación.');
    if (!o.lines.some((l) => lineKey(l) === cmd.data.key)) throw new Reject('INVALID', 'Ese artículo no está en la orden.');
    o.prep[cmd.data.key] = !!cmd.data.done;
    return { orderId: o.id };
  },
  cargarHoras: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    if (o.status !== 'En preparación') throw new Reject('TRANSITION', 'Las horas reales se cargan mientras la orden está En preparación.');
    const h = Number(cmd.data.hours);
    if (!Number.isFinite(h) || h < 0 || h > 48) throw new Reject('INVALID', 'Las horas van de 0 a 48.', [{ field: 'hours', msg: 'Las horas van de 0 a 48.' }]);
    const rate = o.snapshot?.config.depotHour ?? d.config.depotHour;
    const delta = r2((h - (o.realHours ?? o.estHours)) * rate);
    o.realHours = h;
    const e = ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'horas_cargadas', from: o.status, to: o.status, effect: `Horas reales: ${h} (estimadas ${o.estHours}). Ajuste de costo ${money(delta)}.` });
    if (delta !== 0) e.ledger = [{ id: `${e.id}-l1`, kind: 'costo_horas', amount: delta }];
    return { orderId: o.id, hours: h };
  },
  marcarLista: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    const missing = o.lines.filter((l) => !o.prep[lineKey(l)]);
    if (o.status === 'En preparación' && missing.length)
      throw new Reject('PREP', `Falta marcar en la preparación: ${missing.map((l) => lineName(d, l)).join(', ')}.`);
    goto(o, 'Lista para entregar');
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_lista', from: 'En preparación', to: 'Lista para entregar', effect: 'Todos los artículos están preparados.' });
    return { orderId: o.id };
  },
  entregar: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    goto(o, 'Entregada');
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_entregada', from: 'Lista para entregar', to: 'Entregada', effect: o.mode === 'entrega' ? 'Se entregó en el domicilio.' : 'El cliente retiró en el local.' });
    return { orderId: o.id };
  },
  registrarDevolucion: ({ d, cmd, ev, today }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    if (o.status !== 'Entregada') throw new Reject('TRANSITION', 'Solo se registra la devolución de una orden Entregada.');
    const date = cmd.data.date;
    if (!isDate(date) || date < o.useDate) throw new Reject('INVALID', 'La fecha de devolución no puede ser anterior a la fecha de uso.', [{ field: 'date', msg: 'Fecha inválida.' }]);
    const exp = expand(d, o.lines);
    const rows: ReturnLine[] = [];
    const errs: { field: string; msg: string }[] = [];
    for (const [id, q] of Object.entries(exp)) {
      const r = (cmd.data.lines ?? []).find((x: any) => x.itemId === id) ?? { returned: 0, broken: 0, missing: 0 };
      const vals = [r.returned, r.broken, r.missing];
      const name = d.items.find((i) => i.id === id)?.name ?? id;
      if (vals.some((v: number) => !Number.isInteger(v) || v < 0)) errs.push({ field: id, msg: `${name}: usá números enteros desde 0.` });
      else if (r.returned + r.broken + r.missing !== q) errs.push({ field: id, msg: `${name}: salieron ${q} y registraste ${r.returned + r.broken + r.missing}.` });
      rows.push({ itemId: id, expected: q, returned: r.returned, broken: r.broken, missing: r.missing });
    }
    if (errs.length) throw new Reject('INVALID', 'Las cantidades devueltas no cierran con lo que salió.', errs);
    o.returns = rows;
    o.returnDate = date;
    void today;
    const f = computeOrder(d, o);
    if (f.repoCharge > 0) {
      goto(o, 'Devuelta');
      const e = ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'devolucion_con_roturas', from: 'Entregada', to: 'Devuelta', effect: `Devolución con roturas o faltantes. Reposición a cobrar ${money(f.repoCharge)}; esas piezas bajan el stock total.` });
      e.ledger = [
        { id: `${e.id}-l1`, kind: 'ingreso_reposicion', amount: f.repoCharge },
        { id: `${e.id}-l2`, kind: 'perdida_rotura', amount: f.loss },
      ];
      return { orderId: o.id, repoCharge: f.repoCharge };
    }
    goto(o, 'Cerrada');
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'devolucion_cerrada', from: 'Entregada', to: 'Cerrada', effect: 'Volvió todo sano: la orden se cierra y las piezas vuelven al stock mañana.' });
    return { orderId: o.id, repoCharge: 0 };
  },
  cobrarReposicion: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    if (o.status !== 'Devuelta') throw new Reject('TRANSITION', 'Solo se cobra la reposición de una orden Devuelta.');
    goto(o, 'Cerrada');
    o.replacementPaid = true;
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'reposicion_cobrada', from: 'Devuelta', to: 'Cerrada', effect: `Reposición cobrada: ${money(computeOrder(d, o).repoCharge)}. Orden cerrada.` });
    return { orderId: o.id };
  },
  comprarReposicion: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    const lossEv = d.events.find((e) => e.orderId === o.id && e.ledger.some((l) => l.kind === 'perdida_rotura'));
    const lossEntry = lossEv?.ledger.find((l) => l.kind === 'perdida_rotura');
    if (!lossEntry) throw new Reject('INVALID', 'Esta orden no tiene pérdidas por roturas.');
    if (d.events.some((e) => e.orderId === o.id && e.ledger.some((l) => l.kind === 'compra_reposicion'))) throw new Reject('INVALID', 'La compra de reposición de esta orden ya está registrada.');
    const e = ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'reposicion_comprada', from: o.status, to: o.status, effect: `Compra de reposición por ${money(lossEntry.amount)}. Ya estaba reconocida como pérdida: no resta otra vez.` });
    e.ledger = [{ id: `${e.id}-l1`, kind: 'compra_reposicion', amount: lossEntry.amount, lossRef: lossEntry.id }];
    return { orderId: o.id };
  },
  cancelarOrden: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    checkVersion(cmd, o);
    const reason = String(cmd.data?.reason ?? '').trim();
    if (reason.length < 3) throw new Reject('INVALID', 'Escribí el motivo de la cancelación.', [{ field: 'reason', msg: 'Falta el motivo.' }]);
    const from = o.status;
    goto(o, 'Cancelada');
    const prev = orderLedger(d, o.id);
    const e = ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_cancelada', from, to: 'Cancelada', reason, effect: from === 'Presupuestada' ? 'Presupuesto cancelado.' : 'Se liberaron las piezas para esa fecha y se revirtieron ingresos y costos.' });
    const sums = new Map<LedgerKind, number>();
    for (const l of prev) sums.set(l.kind, r2((sums.get(l.kind) ?? 0) + l.amount));
    e.ledger = [...sums].filter(([, a]) => a !== 0).map(([kind, a], i) => ({ id: `${e.id}-l${i + 1}`, kind, amount: -a }));
    return { orderId: o.id };
  },
  archivarOrden: ({ d, cmd, ev }) => {
    const o = find(d, cmd.entityId);
    if (o.status !== 'Cerrada' && o.status !== 'Cancelada') throw new Reject('TRANSITION', 'Solo se archivan órdenes Cerradas o Canceladas.');
    o.archived = true;
    ev({ entity: 'orden', entityId: o.id, orderId: o.id, type: 'orden_archivada', from: o.status, to: o.status, effect: 'Se ocultó de las listas activas. Conserva historial y referencias.' });
    return { orderId: o.id };
  },
  guardarConfig: ({ d, cmd, ev }) => {
    if (cmd.expectedRevision !== d.config.version) throw new Reject('STALE', 'La configuración cambió mientras la editabas. Actualizá y revisá.');
    const c = cmd.data.config as Config;
    const nums = [c.washBasic, c.washLinen, c.washNapkin, c.washFurniture, c.washEquip, c.amortPct, c.depotHour, c.minMargin, ...c.zones.flatMap((z) => [z.cost, z.price])];
    if (nums.some((n) => typeof n !== 'number' || !Number.isFinite(n) || n < 0) || c.minMargin > 100) throw new Reject('INVALID', 'Todos los valores tienen que ser números desde 0 (el margen mínimo hasta 100).');
    d.config = { ...c, version: d.config.version + 1 };
    ev({ entity: 'config', entityId: 'config', orderId: null, type: 'config_guardada', from: String(c.version), to: String(d.config.version), effect: 'Costos nuevos para órdenes que se confirmen desde ahora. Las confirmadas conservan sus valores.' });
    return { version: d.config.version };
  },
  editarArticulo: ({ d, cmd, ev }) => {
    const it = d.items.find((i) => i.id === cmd.entityId);
    if (!it) throw new Reject('NOT_FOUND', 'No encontramos ese artículo.');
    const { pricePerDay, replacement } = cmd.data;
    if (![pricePerDay, replacement].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) throw new Reject('INVALID', 'Precio y reposición tienen que ser números desde 0.');
    it.pricePerDay = pricePerDay;
    it.replacement = replacement;
    ev({ entity: 'articulo', entityId: it.id, orderId: null, type: 'articulo_editado', from: null, to: null, effect: `${it.name}: ${money(pricePerDay)} por día, reposición ${money(replacement)}. Solo rige para órdenes nuevas.` });
    return { itemId: it.id };
  },
  crearPropuesta: ({ d, cmd, now, ev }) => {
    const { recordType, recordId, kind, amount, note, reason } = cmd.data;
    let orderId: string | null = null;
    let baseVersion = 0;
    if (recordType === 'orden') {
      const o = find(d, recordId);
      orderId = o.id;
      baseVersion = o.version;
    } else {
      const c = d.closures.find((x) => x.id === recordId);
      if (!c) throw new Reject('NOT_FOUND', 'No encontramos ese cierre.');
      baseVersion = c.adjustments.length + 1;
      if (!c.detail.some((x) => x.orderId === cmd.data.orderId)) throw new Reject('INVALID', 'Elegí una orden incluida en ese cierre.', [{ field: 'orderId', msg: 'Elegí una orden del cierre.' }]);
      orderId = cmd.data.orderId;
    }
    const errs: { field: string; msg: string }[] = [];
    if (String(reason ?? '').trim().length < 5) errs.push({ field: 'reason', msg: 'Contá el motivo (mínimo 5 letras).' });
    if (kind === 'ajuste' && (typeof amount !== 'number' || !Number.isFinite(amount) || amount === 0)) errs.push({ field: 'amount', msg: 'El ajuste necesita un importe distinto de 0.' });
    if (!String(note ?? '').trim()) errs.push({ field: 'note', msg: 'Describí el cambio pedido.' });
    if (errs.length) throw new Reject('INVALID', errs[0].msg, errs);
    const p = { id: `prop-${d.proposals.length + 1}-${d.revision + 1}`, recordType, recordId, orderId, baseVersion, kind, changes: { amount: kind === 'ajuste' ? amount : undefined, note: note.trim() }, reason: reason.trim(), createdBy: cmd.actor, createdAt: now.toISOString(), decision: 'pendiente' as const };
    d.proposals.push(p);
    ev({ entity: 'propuesta', entityId: p.id, orderId, type: 'propuesta_creada', from: null, to: 'pendiente', effect: `Propuesta de ${kind} sobre ${recordType} (versión de partida ${baseVersion}). No toca el estado confirmado hasta que se apruebe.`, reason: p.reason });
    return { proposalId: p.id };
  },
  decidirPropuesta: ({ d, cmd, now, ev }) => {
    const p = d.proposals.find((x) => x.id === cmd.entityId);
    if (!p) throw new Reject('NOT_FOUND', 'No encontramos esa propuesta.');
    if (p.decision !== 'pendiente') throw new Reject('TRANSITION', 'Esa propuesta ya fue decidida.');
    const decision = cmd.data.decision;
    if (decision !== 'aprobada' && decision !== 'rechazada') throw new Reject('INVALID', 'Elegí aprobar o rechazar.');
    if (decision === 'aprobada') {
      if (p.recordType === 'orden' && p.orderId) {
        const o = find(d, p.orderId);
        if (o.version !== p.baseVersion) throw new Reject('STALE', `La orden cambió desde que se hizo la propuesta (versión ${p.baseVersion} → ${o.version}). Rechazala y pedí una nueva.`);
      }
      if (p.recordType === 'cierre') {
        const c = d.closures.find((x) => x.id === p.recordId);
        if (!c || c.adjustments.length + 1 !== p.baseVersion) throw new Reject('STALE', 'El cierre cambió desde que se hizo la propuesta.');
      }
    }
    p.decision = decision;
    p.decidedBy = cmd.actor;
    p.decidedAt = now.toISOString();
    p.decisionNote = String(cmd.data.note ?? '').trim();
    const e = ev({ entity: 'propuesta', entityId: p.id, orderId: p.orderId, type: `propuesta_${decision}`, from: 'pendiente', to: decision, reason: p.decisionNote || undefined, effect: decision === 'aprobada' ? 'Se aplicó como ajuste vinculado; los antecedentes no se reescriben.' : 'Rechazada: no cambió nada.' });
    if (decision === 'aprobada' && p.kind === 'ajuste' && p.changes.amount) {
      e.ledger = [{ id: `${e.id}-l1`, kind: 'ajuste', amount: p.changes.amount }];
      if (p.orderId) find(d, p.orderId).version += 1;
      const c = d.closures.find((x) => x.id === p.recordId);
      if (c && p.orderId) c.adjustments.push({ id: `adj-${e.id}`, proposalId: p.id, orderId: p.orderId, amount: p.changes.amount, reason: p.reason, at: now.toISOString() });
    }
    return { proposalId: p.id, decision };
  },
  cerrarMes: ({ d, cmd, today, now, ev }) => {
    const period = String(cmd.data.period ?? '');
    if (!/^\d{4}-\d{2}$/.test(period)) throw new Reject('INVALID', 'Elegí el mes a cerrar.');
    if (period >= today.slice(0, 7)) throw new Reject('INVALID', 'Solo se cierran meses que ya terminaron.');
    if (d.closures.some((c) => c.period === period)) throw new Reject('INVALID', 'Ese mes ya está cerrado.');
    const open = d.orders.filter((o) => isCounted(o) && o.useDate.startsWith(period) && o.status !== 'Cerrada');
    if (open.length) throw new Reject('INVALID', `Quedan órdenes sin cerrar en ese mes: ${open.map((o) => `#${o.number}`).join(', ')}.`);
    const orders = d.orders.filter((o) => isCounted(o) && o.useDate.startsWith(period));
    if (!orders.length) throw new Reject('INVALID', 'Ese mes no tiene órdenes para cerrar.');
    const detail = orders.map((o) => {
      const f = computeOrder(d, o);
      return { orderId: o.id, number: o.number, income: f.income, opCost: f.opCost, loss: f.loss, margin: f.margin };
    });
    const sum = (k: 'income' | 'opCost' | 'loss' | 'margin') => r2(detail.reduce((n, x) => n + x[k], 0));
    const cl = { id: `cierre-${period}`, period, closedAt: now.toISOString(), closedBy: cmd.actor, totals: { orders: detail.length, income: sum('income'), opCost: sum('opCost'), loss: sum('loss'), margin: sum('margin') }, detail, adjustments: [] };
    d.closures.push(cl);
    ev({ entity: 'cierre', entityId: cl.id, orderId: null, type: 'mes_cerrado', from: null, to: period, effect: `Cierre de ${period}: ${detail.length} órdenes, margen ${money(cl.totals.margin)}. Cambios posteriores se registran como ajuste.` });
    return { closureId: cl.id };
  },
};
export const COMMAND_TYPES = Object.keys(HANDLERS);

export function applyCommand(s: State, cmd: Command, now: Date): Outcome {
  const prev = s.commands.find((c) => c.id === cmd.id);
  if (prev) {
    if (prev.hash === hashOf(cmd)) return { ok: true, state: s, duplicate: true, result: prev.result };
    return { ok: false, code: 'ID_REUSED', message: 'Ese id de comando ya se usó con otros datos. No se escribió nada.' };
  }
  if (!can(cmd.role, cmd.type)) return { ok: false, code: 'FORBIDDEN', message: 'Tu perfil no puede hacer esto. Cambiá de perfil en el inicio.' };
  const h = HANDLERS[cmd.type];
  if (!h) return { ok: false, code: 'UNKNOWN', message: 'Comando desconocido.' };
  const d = structuredClone(s);
  const c: Command = structuredClone(cmd);
  const evs: DomainEvent[] = [];
  const stamp = now.toISOString();
  try {
    const result = h({
      d,
      cmd: c,
      now,
      today: todayIn(now),
      ev: (e) => {
        const id = `ev-${c.id}-${evs.length + 1}`;
        const full: DomainEvent = { ...e, id, commandId: c.id, at: stamp, actor: c.actor, ledger: (e.ledger ?? []).map((l, i) => ({ ...l, id: `${id}-l${i + 1}` })) };
        evs.push(full);
        return full;
      },
    });
    d.events.push(...evs);
    const touched = c.entityId ? d.orders.find((o) => o.id === c.entityId) : (result?.orderId ? d.orders.find((o) => o.id === result.orderId) : undefined);
    if (touched && !['decidirPropuesta', 'crearOrden', 'crearPropuesta'].includes(cmd.type)) touched.version += 1;
    d.revision = s.revision + 1;
    const rec: CommandRecord = { id: c.id, type: c.type, entity: c.entity, entityId: c.entityId ?? result?.orderId ?? null, actor: c.actor, at: stamp, expectedRevision: c.expectedRevision, data: c.data, hash: hashOf(cmd), outcome: 'aplicado', revision: d.revision, result };
    d.commands.push(rec);
    return { ok: true, state: d, duplicate: false, result };
  } catch (err) {
    if (err instanceof Reject) return { ok: false, code: err.code, message: err.message, errors: err.errors };
    throw err;
  }
}
import type { ReturnLine } from './types';
