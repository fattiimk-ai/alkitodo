import { DEFAULT_CONFIG, ITEMS, PACKS } from './catalog';
import { addDays, computeOrder, confirmLedger, expand, freeze, lineKey, r2 } from './engine';
import type { Closure, CommandRecord, Customer, DomainEvent, LedgerEntry, LedgerKind, Line, Order, Proposal, State, Status, ZoneId } from './types';

const TODAY = '2026-12-14';
const NAMES = [
  'Lucía Pereira', 'Martín Rodríguez', 'Camila Techera', 'Joaquín Sosa', 'Valentina Báez', 'Federico Cabrera', 'Florencia Ramos',
  'Nicolás Acosta', 'Agustina Silva', 'Santiago Fernández', 'Micaela Gómez', 'Bruno Olivera', 'Sofía Martínez', 'Mateo Cardozo',
  'Julieta Núñez', 'Emiliano Vera', 'Paula Machado', 'Diego Ferreira', 'Romina Castro', 'Gonzalo Pintos',
];
const CUSTOMERS: Customer[] = NAMES.map((name, i) => ({
  id: `cli-${i + 1}`,
  name,
  email: `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ /g, '.')}@example.com`,
  phone: `099 ${String(100 + i * 7).padStart(3, '0')} ${String(200 + i * 13).padStart(3, '0')}`,
}));
const STREETS = ['Av. Arocena 1580', 'Rambla Rep. de México 6200', 'Bulevar Artigas 1120', 'Av. Italia 3420', 'Camino Carrasco 1900', 'Gral. Flores 2850', 'Av. Millán 4100', 'Av. Giannattasio km 18'];

const L = (refId: string, qty: number, kind: Line['kind'] = 'item'): Line => ({ kind, refId, qty });
function lines(tpl: string, n: number): Line[] {
  const tables = Math.ceil(n / 8);
  switch (tpl) {
    case 'cumple': return [L('plato27', n), L('postre', n), L('cubiertos', n), L('copa', n), L('jarra', Math.ceil(n / 10)), L('silla', n), L('mesa', tables)];
    case 'cena': return [L('plato27', n), L('plato30', n), L('cubiertos', n), L('copa', n), L('vaso', n), L('mantel', tables), L('servilleta', n), L('silla', n), L('mesa', tables)];
    case 'paq': return [L(n <= 20 ? 'paq20' : 'paq40', 1, 'pack'), L('silla', n), L('mesa', tables), L('hielera', 1)];
    case 'empresa': return [L('bandeja', 6), L('copa', n), L('vaso', n), L('mantel', Math.ceil(n / 10)), L('sendero', 2), L('tablon', Math.ceil(n / 20)), L('silla', n)];
    default: return [L('plato30', n), L('cubiertos', n), L('vaso', n), L('brasero', 1), L('hielera', 2), L('tablon', Math.ceil(n / 10)), L('silla', n), L('panera', Math.ceil(n / 10))];
  }
}

type Row = [Status, string, number, string, 'R' | ZoneId, number, string?, ({ itemId: string; broken: number; missing: number }[])?, ('paid' | 'cx-conf' | 'cx-presu')?];
const B = (itemId: string, broken: number, missing = 0) => ({ itemId, broken, missing });
const ROWS: Row[] = [
  ['Cerrada', '2026-07-04', 40, 'cumple', 'R', 2, 'Cumpleaños'],
  ['Cerrada', '2026-07-11', 30, 'cena', 'z1', 2, 'Reunión familiar'],
  ['Cerrada', '2026-07-25', 60, 'asado', 'z2', 3, 'Reunión familiar'],
  ['Cerrada', '2026-08-01', 40, 'paq', 'z3', 2, 'Cumpleaños'],
  ['Cerrada', '2026-08-15', 20, 'paq', 'R', 1, 'Bautismo o comunión'],
  ['Cerrada', '2026-08-29', 50, 'cumple', 'z2', 3, 'Cumpleaños', [B('plato27', 2)], 'paid'],
  ['Cerrada', '2026-09-05', 20, 'cena', 'z3', 6, 'Reunión familiar'],
  ['Cerrada', '2026-09-19', 80, 'asado', 'R', 4, 'Evento de empresa'],
  ['Cerrada', '2026-09-26', 40, 'cumple', 'z1', 2, 'Cumpleaños'],
  ['Cerrada', '2026-10-03', 30, 'empresa', 'R', 2, 'Evento de empresa'],
  ['Cerrada', '2026-10-17', 40, 'cumple', 'z2', 2, 'Cumpleaños'],
  ['Cerrada', '2026-10-24', 15, 'cumple', 'z3', 4, 'Cumpleaños'],
  ['Cerrada', '2026-11-07', 100, 'cena', 'z2', 5, 'Casamiento'],
  ['Cerrada', '2026-11-14', 40, 'paq', 'R', 2, 'Cumpleaños'],
  ['Cerrada', '2026-11-28', 60, 'asado', 'z3', 4, 'Reunión familiar'],
  ['Cerrada', '2026-12-05', 18, 'cumple', 'z3', 3, 'Cumpleaños', [B('copa', 2, 0), B('cubiertos', 0, 1)], 'paid'],
  ['Cerrada', '2026-12-12', 30, 'empresa', 'z1', 2, 'Evento de empresa'],
  ['Devuelta', '2026-12-05', 40, 'cumple', 'z2', 2, 'Cumpleaños', [B('postre', 4)]],
  ['Devuelta', '2026-12-08', 50, 'cumple', 'z3', 3, 'Cumpleaños', [B('jarra', 1), B('plato27', 2)]],
  ['Entregada', '2026-12-13', 40, 'cena', 'z2', 2, 'Casamiento'],
  ['Entregada', '2026-12-14', 30, 'paq', 'z1', 2, 'Bautismo o comunión'],
  ['En preparación', '2026-12-18', 50, 'asado', 'z2', 3, 'Evento de empresa'],
  ['En preparación', '2026-12-19', 20, 'paq', 'R', 1, 'Reunión familiar'],
  ['Lista para entregar', '2026-12-19', 40, 'cumple', 'z1', 2, 'Cumpleaños'],
  ['Confirmada', '2026-12-19', 30, 'empresa', 'z2', 2, 'Evento de empresa'],
  ['Confirmada', '2026-12-20', 40, 'paq', 'z3', 2, 'Cumpleaños'],
  ['Confirmada', '2026-12-26', 60, 'cena', 'z2', 4, 'Reunión familiar'],
  ['Confirmada', '2027-01-02', 40, 'cumple', 'R', 2, 'Cumpleaños'],
  ['Confirmada', '2027-01-09', 80, 'asado', 'z3', 4, 'Casamiento'],
  ['Presupuestada', '2026-12-27', 40, 'cumple', 'z2', 2, 'Cumpleaños'],
  ['Presupuestada', '2027-01-16', 20, 'paq', 'z1', 1, 'Bautismo o comunión'],
  ['Presupuestada', '2027-01-23', 100, 'cena', 'z3', 5, 'Casamiento'],
  ['Presupuestada', '2027-02-06', 50, 'asado', 'z2', 3, 'Reunión familiar'],
  ['Cancelada', '2026-11-21', 40, 'cumple', 'z2', 2, 'Cumpleaños', undefined, 'cx-conf'],
  ['Cancelada', '2026-12-20', 30, 'cena', 'z1', 2, 'Reunión familiar', undefined, 'cx-conf'],
  ['Cancelada', '2026-12-27', 25, 'paq', 'R', 1, 'Cumpleaños', undefined, 'cx-presu'],
];

const at = (date: string, time = '10:00') => new Date(`${date > TODAY ? TODAY : date}T${time}:00-03:00`).toISOString();

export function buildSeed(): State {
  const base: State = {
    schemaVersion: 2, revision: 0, config: structuredClone(DEFAULT_CONFIG), items: structuredClone(ITEMS), packs: structuredClone(PACKS),
    customers: structuredClone(CUSTOMERS), orders: [], events: [], commands: [], proposals: [], closures: [],
  };
  const oldCfg = { ...structuredClone(DEFAULT_CONFIG), version: 0, depotHour: 300, washBasic: 2.3 };
  let n = 0;
  const evId = () => `ev-seed-${++n}`;
  const push = (o: Order, type: string, from: string | null, to: string | null, effect: string, date: string, ledger: Omit<LedgerEntry, 'id'>[] = [], reason?: string): DomainEvent => {
    const id = evId();
    const e: DomainEvent = { id, commandId: null, entity: 'orden', entityId: o.id, orderId: o.id, type, from, to, effect, reason, at: at(date), actor: 'Mostrador (demo)', ledger: ledger.map((l, i) => ({ ...l, id: `${id}-l${i + 1}` })) };
    base.events.push(e);
    return e;
  };
  const byRow = new Map<number, Order>();

  ROWS.forEach((row, idx) => {
    const [status, useDate, guests, tpl, loc, estHours, eventType = 'Reunión familiar', broken, flag] = row;
    const ls = lines(tpl, guests);
    const o: Order = {
      id: `ord-${1001 + idx}`, number: 1001 + idx, customerId: CUSTOMERS[(idx * 7) % 20].id, eventType, useDate, days: tpl === 'asado' && guests >= 80 ? 2 : 1,
      mode: loc === 'R' ? 'retiro' : 'entrega', zone: loc === 'R' ? null : loc, address: loc === 'R' ? '' : `${STREETS[idx % STREETS.length]}, Montevideo`,
      lines: ls, estHours, realHours: null, status: 'Presupuestada', version: 1, createdAt: at(addDays(useDate, -12)), prep: {}, returns: [], replacementPaid: false,
    };
    byRow.set(idx + 1, o);
    const created = at(addDays(useDate, -12));
    base.orders.push(o);
    push(o, 'orden_creada', null, 'Presupuestada', `Presupuesto #${o.number} creado. No reserva piezas hasta confirmarse.`, addDays(useDate, -12));
    o.createdAt = created;
    const wasConfirmed = status !== 'Presupuestada' && flag !== 'cx-presu';
    if (!wasConfirmed) {
      if (status === 'Cancelada') {
        o.status = 'Cancelada';
        push(o, 'orden_cancelada', 'Presupuestada', 'Cancelada', 'Presupuesto cancelado.', addDays(useDate, -9), [], 'El cliente eligió otra fecha.');
      }
      return;
    }
    // confirmación con precios congelados
    const confDate = addDays(useDate, -8);
    const tmp = { ...base, config: useDate < '2026-10-01' ? oldCfg : base.config };
    o.snapshot = freeze(tmp, o.lines, at(confDate));
    const f0 = computeOrder(base, { ...o, status: 'Confirmada' });
    o.status = 'Confirmada';
    if (f0.belowMin) o.lowMarginReason = 'Cliente de toda la vida: se mantuvo el precio acordado.';
    const ce = push(o, 'orden_confirmada', 'Presupuestada', 'Confirmada', `Reserva piezas del ${useDate}. Precio $ ${f0.price}, costo $ ${f0.opCost}, margen ${Math.round(f0.pct ?? 0)}%. Precios congelados.`, confDate, [], o.lowMarginReason);
    ce.ledger = confirmLedger(f0, ce.id, o.estHours, o.snapshot.config.depotHour);
    if (status === 'Cancelada') {
      const sums = new Map<LedgerKind, number>();
      for (const l of ce.ledger) sums.set(l.kind, r2((sums.get(l.kind) ?? 0) + l.amount));
      o.status = 'Cancelada';
      const x = push(o, 'orden_cancelada', 'Confirmada', 'Cancelada', 'Se liberaron las piezas para esa fecha y se revirtieron ingresos y costos.', addDays(useDate, -4), [], 'El cliente suspendió el evento.');
      x.ledger = [...sums].map(([kind, a], i) => ({ id: `${x.id}-l${i + 1}`, kind, amount: -a }));
      return;
    }
    const order: Status[] = ['Confirmada', 'En preparación', 'Lista para entregar', 'Entregada', 'Devuelta', 'Cerrada'];
    const reach = order.indexOf(status);
    if (reach >= 1) {
      o.status = 'En preparación';
      push(o, 'preparacion_iniciada', 'Confirmada', 'En preparación', 'El depósito empezó a preparar la orden.', addDays(useDate, -2));
      const all = reach >= 2 || (status === 'En preparación' && estHours === 1);
      o.lines.forEach((l, i) => (o.prep[lineKey(l)] = all || i < Math.floor(o.lines.length / 2)));
    }
    if (reach >= 2) {
      o.realHours = Math.max(1, estHours + (idx % 3 === 0 ? 0.5 : idx % 3 === 1 ? 0 : -0.5));
      const delta = r2((o.realHours - estHours) * o.snapshot.config.depotHour);
      push(o, 'horas_cargadas', 'En preparación', 'En preparación', `Horas reales: ${o.realHours} (estimadas ${estHours}).`, addDays(useDate, -1), delta ? [{ kind: 'costo_horas', amount: delta }] : []);
      o.status = 'Lista para entregar';
      push(o, 'orden_lista', 'En preparación', 'Lista para entregar', 'Todos los artículos están preparados.', addDays(useDate, -1));
    }
    if (reach >= 3) {
      o.status = 'Entregada';
      push(o, 'orden_entregada', 'Lista para entregar', 'Entregada', o.mode === 'entrega' ? 'Se entregó en el domicilio.' : 'El cliente retiró en el local.', useDate);
    }
    if (reach >= 4) {
      const ret = addDays(useDate, o.days + 1) > TODAY ? TODAY : addDays(useDate, o.days + 1);
      o.returnDate = ret;
      const exp = expand(base, o.lines);
      o.returns = Object.entries(exp).map(([itemId, q]) => {
        const b = broken?.find((x) => x.itemId === itemId);
        return { itemId, expected: q, broken: b?.broken ?? 0, missing: b?.missing ?? 0, returned: q - (b?.broken ?? 0) - (b?.missing ?? 0) };
      });
      const f = computeOrder(base, o);
      if (f.repoCharge > 0) {
        o.status = 'Devuelta';
        push(o, 'devolucion_con_roturas', 'Entregada', 'Devuelta', `Devolución con roturas o faltantes. Reposición a cobrar $ ${f.repoCharge}; esas piezas bajan el stock total.`, ret, [
          { kind: 'ingreso_reposicion', amount: f.repoCharge },
          { kind: 'perdida_rotura', amount: f.loss },
        ]);
        if (status === 'Cerrada') {
          o.status = 'Cerrada';
          o.replacementPaid = flag === 'paid';
          push(o, 'reposicion_cobrada', 'Devuelta', 'Cerrada', `Reposición cobrada: $ ${f.repoCharge}. Orden cerrada.`, addDays(ret, 1));
        }
      } else {
        o.status = 'Cerrada';
        push(o, 'devolucion_cerrada', 'Entregada', 'Cerrada', 'Volvió todo sano: la orden se cierra y las piezas vuelven al stock mañana.', ret);
      }
    }
  });

  // comandos aplicados que explican antecedentes (5) + 1 rechazado
  const link = (rowNo: number, type: string, cmdId: string, when: string) => {
    const o = byRow.get(rowNo)!;
    const e = base.events.find((x) => x.orderId === o.id && x.type === type)!;
    e.commandId = cmdId;
    e.at = new Date(when).toISOString();
    return o;
  };
  const cmds: [string, string, number, string, string, string, unknown, string][] = [
    ['cmd-seed-1', 'crearOrden', 33, 'orden_creada', 'Mostrador (demo)', '2026-12-08T10:15:00-03:00', { order: 'presupuesto 50 invitados' }, 'mostrador'],
    ['cmd-seed-2', 'confirmarOrden', 29, 'orden_confirmada', 'Mostrador (demo)', '2026-12-09T11:00:00-03:00', {}, 'mostrador'],
    ['cmd-seed-3', 'registrarDevolucion', 19, 'devolucion_con_roturas', 'Depósito (demo)', '2026-12-10T09:30:00-03:00', { date: '2026-12-10', rotos: '1 jarra, 2 platos' }, 'deposito'],
    ['cmd-seed-4', 'cobrarReposicion', 16, 'reposicion_cobrada', 'Mostrador (demo)', '2026-12-11T16:00:00-03:00', {}, 'mostrador'],
    ['cmd-seed-5', 'cancelarOrden', 35, 'orden_cancelada', 'Mostrador (demo)', '2026-12-12T12:20:00-03:00', { reason: 'El cliente suspendió el evento.' }, 'mostrador'],
  ];
  cmds.forEach(([id, type, row, evType, actor, when, data], i) => {
    const o = link(row, evType, id, when);
    base.events.find((x) => x.orderId === o.id && x.type === evType)!.actor = actor;
    base.commands.push({ id, type, entity: 'orden', entityId: o.id, actor, at: new Date(when).toISOString(), expectedRevision: null, data, hash: `seed:${id}`, outcome: 'aplicado', revision: i + 1, result: { orderId: o.id } } as CommandRecord);
  });
  base.revision = 5;
  base.commands.push({ id: 'cmd-seed-6', type: 'confirmarOrden', entity: 'orden', entityId: byRow.get(30)!.id, actor: 'Mostrador (demo)', at: new Date('2026-12-13T10:05:00-03:00').toISOString(), expectedRevision: 1, data: {}, hash: 'seed:cmd-seed-6', outcome: 'rechazado', reason: 'Revisión desactualizada: la orden había cambiado mientras se editaba. No se escribió nada.' });

  base.orders.forEach((o) => (o.version = Math.max(1, base.events.filter((e) => e.orderId === o.id).length)));

  // cierre de octubre + ajuste propuesto todavía sin aplicar
  const oct = base.orders.filter((o) => ['Cerrada'].includes(o.status) && o.useDate.startsWith('2026-10'));
  const detail = oct.map((o) => { const f = computeOrder(base, o); return { orderId: o.id, number: o.number, income: f.income, opCost: f.opCost, loss: f.loss, margin: f.margin }; });
  const sum = (k: 'income' | 'opCost' | 'loss' | 'margin') => r2(detail.reduce((a, x) => a + x[k], 0));
  const closure: Closure = { id: 'cierre-2026-10', period: '2026-10', closedAt: new Date('2026-11-03T18:00:00-03:00').toISOString(), closedBy: 'Administración (demo)', totals: { orders: detail.length, income: sum('income'), opCost: sum('opCost'), loss: sum('loss'), margin: sum('margin') }, detail, adjustments: [] };
  base.closures.push(closure);
  const o11 = byRow.get(11)!;
  const p1: Proposal = { id: 'prop-seed-1', recordType: 'cierre', recordId: closure.id, orderId: o11.id, baseVersion: 1, kind: 'ajuste', changes: { amount: -180, note: 'Dos platos que el cliente avisó rotos después del cierre.' }, reason: 'El cliente avisó tarde. Se repone al costo de reposición.', createdBy: 'Depósito (demo)', createdAt: new Date('2026-12-02T10:00:00-03:00').toISOString(), decision: 'pendiente' };
  const o31 = byRow.get(31)!;
  const p2: Proposal = { id: 'prop-seed-2', recordType: 'orden', recordId: o31.id, orderId: o31.id, baseVersion: o31.version, kind: 'cambio', changes: { note: 'Pasar la entrega a Zona 3 sin recargo.' }, reason: 'El cliente pidió un precio especial.', createdBy: 'Mostrador (demo)', createdAt: new Date('2026-12-05T15:00:00-03:00').toISOString(), decision: 'rechazada', decidedBy: 'Administración (demo)', decidedAt: new Date('2026-12-05T17:00:00-03:00').toISOString(), decisionNote: 'La Zona 3 siempre lleva su flete completo.' };
  base.proposals.push(p1, p2);
  return base;
}

/** Formato v1 de la prueba: mismas entidades, sin revisión, eventos ni comandos. */
export function buildSeedV1(): any {
  const s = buildSeed();
  return { schemaVersion: 1, config: s.config, items: s.items, packs: s.packs, customers: s.customers, orders: s.orders, proposals: s.proposals, closures: s.closures };
}
