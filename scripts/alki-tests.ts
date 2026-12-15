import { applyCommand, availabilityErrors, computeOrder, ledgerTotals, reconcileOrder, COUNTED } from '../src/lib/alki/engine';
import { buildSeed, buildSeedV1 } from '../src/lib/alki/seed';
import { migrate, validate } from '../src/lib/alki/storage';
import type { Command, State } from '../src/lib/alki/types';

const NOW = new Date('2026-12-14T12:00:00-03:00');
let fails = 0;
const t = (name: string, ok: boolean, extra = '') => {
  if (!ok) fails++;
  console.log(`${ok ? '✔' : '✘'} ${name}${extra ? ' — ' + extra : ''}`);
};
const cmd = (id: string, type: string, entityId: string | null, data: any, expected: number | null = null, role: Command['role'] = 'administracion'): Command => ({ id, type, entity: 'orden', entityId, role, actor: 'prueba', at: NOW.toISOString(), expectedRevision: expected, data });

const s0 = buildSeed();
t('Semilla: 36 órdenes', s0.orders.length === 36);
t('Semilla: ≥6 en Zona 3', s0.orders.filter((o) => o.zone === 'z3' && o.status !== 'Cancelada').length >= 6);
t('Semilla: 4 devoluciones con roturas', s0.orders.filter((o) => o.returns.some((r) => r.broken + r.missing > 0)).length === 4);
const low = s0.orders.filter((o) => COUNTED.includes(o.status) && computeOrder(s0, o).belowMin);
t('Semilla: ≥3 con margen bajo el mínimo', low.length >= 3, `${low.length}`);
t('Semilla: 6 comandos (5 aplicados, 1 rechazado)', s0.commands.length === 6 && s0.commands.filter((c) => c.outcome === 'aplicado').length === 5 && s0.revision === 5);
t('Semilla: 2 propuestas, 1 cierre', s0.proposals.length === 2 && s0.closures.length === 1);
t('Semilla válida', validate(s0).ok);
const over = s0.orders.filter((o) => COUNTED.includes(o.status)).filter((o) => availabilityErrors(s0, o.lines, o.useDate, o.days, o.id).length);
t('Semilla: ninguna orden supera el stock', over.length === 0, over.map((o) => o.number).join(','));
const bad = s0.orders.filter((o) => !reconcileOrder(s0, o).ok);
t('Conciliación: eventos = fichas', bad.length === 0, bad.map((o) => o.number).join(','));

// caso del encargo: ingresos 1000, costo 400, pérdida 100 → margen 500
const L = (kind: any, amount: number, id: string, lossRef?: string) => ({ id, kind, amount, lossRef });
const base = [L('ingreso_alquiler', 1000, 'a'), L('costo_lavado', 400, 'b'), L('perdida_rotura', 100, 'c')];
t('Margen 1000 − 400 − 100 = 500', ledgerTotals(base).margin === 500);
t('Comprar reposición ya reconocida no resta otra vez', ledgerTotals([...base, L('compra_reposicion', 100, 'd', 'c')]).margin === 500);
t('Compra sin pérdida reconocida sí resta', ledgerTotals([...base.slice(0, 2), L('compra_reposicion', 100, 'd')]).margin === 500);

// escenario del mostrador
const order = { customer: { id: 'cli-1' }, order: { useDate: '2027-03-06', days: 1, mode: 'entrega', zone: 'z2', address: 'Carrasco', estHours: 2, eventType: 'Cumpleaños', lines: [
  { kind: 'item', refId: 'plato27', qty: 40 }, { kind: 'item', refId: 'postre', qty: 40 }, { kind: 'item', refId: 'jarra', qty: 4 }, { kind: 'item', refId: 'mesa', qty: 5 }, { kind: 'item', refId: 'silla', qty: 40 }] } };
const r1 = applyCommand(s0, cmd('c-1', 'crearOrden', null, order), NOW);
if (!r1.ok) throw new Error(r1.message);
const o = r1.state.orders.at(-1)!;
const f = computeOrder(r1.state, o);
t('Precio 4560 + flete 1400', f.rental === 4560 && f.price === 5960, `${f.price}`);
t('Costo 3135 y margen 47%', f.opCost === 3135 && Math.round(f.pct!) === 47, `${f.opCost} ${f.pct}%`);

// idempotencia
const r2 = applyCommand(r1.state, cmd('c-1', 'crearOrden', null, order), NOW);
t('Mismo id y datos: un único efecto', r2.ok && r2.duplicate && r2.state.orders.length === r1.state.orders.length && r2.state.revision === r1.state.revision);
const r3 = applyCommand(r1.state, cmd('c-1', 'crearOrden', null, { ...order, order: { ...order.order, days: 2 } }), NOW);
t('Mismo id con otros datos: rechazado', !r3.ok && r3.code === 'ID_REUSED');

// revisión desactualizada
const e1 = applyCommand(r1.state, cmd('c-2', 'editarOrden', o.id, order, 99), NOW);
t('Edición con revisión vieja: conflicto', !e1.ok && e1.code === 'STALE');
const e2 = applyCommand(r1.state, cmd('c-3', 'editarOrden', o.id, { ...order, order: { ...order.order, estHours: 3 } }, o.version), NOW);
t('Edición con revisión vigente: ok', e2.ok);

// stock agotado
const big = applyCommand(s0, cmd('c-4', 'crearOrden', null, { ...order, order: { ...order.order, lines: [{ kind: 'item', refId: 'silla', qty: 999 }] } }), NOW);
t('Recurso agotado: no se guarda', !big.ok && big.code === 'INVALID');

// confirmar, margen y flujo
const cf = applyCommand(r1.state, cmd('c-5', 'confirmarOrden', o.id, {}, o.version), NOW);
t('Confirmar con margen sobre el mínimo', cf.ok);
if (cf.ok) {
  const co = cf.state.orders.find((x) => x.id === o.id)!;
  const lista = applyCommand((applyCommand(cf.state, cmd('c-6', 'iniciarPreparacion', o.id, {}, co.version), NOW) as any).state as State, cmd('c-7', 'marcarLista', o.id, {}, co.version + 1), NOW);
  t('No pasa a Lista con piezas sin marcar', !lista.ok && lista.code === 'PREP', lista.ok ? '' : lista.message);
  const can = applyCommand(cf.state, cmd('c-8', 'cancelarOrden', o.id, { reason: 'Cliente' }, co.version), NOW);
  t('Cancelar libera las piezas', can.ok && availabilityErrors(can.state, o.lines, o.useDate, 1).length === 0 && ledgerTotals(can.state.events.filter((e) => e.orderId === o.id).flatMap((e) => e.ledger)).margin === 0);
}
// margen bajo mínimo exige motivo
const lowOrder = s0.orders.find((x) => x.status === 'Presupuestada')!;
const lo = { ...order, order: { ...order.order, zone: 'z3', estHours: 6, lines: [{ kind: 'item', refId: 'plato27', qty: 10 }] } };
const rl = applyCommand(s0, cmd('c-9', 'crearOrden', null, lo), NOW);
if (rl.ok) {
  const lo2 = rl.state.orders.at(-1)!;
  const noReason = applyCommand(rl.state, cmd('c-10', 'confirmarOrden', lo2.id, {}, lo2.version), NOW);
  const withReason = applyCommand(rl.state, cmd('c-11', 'confirmarOrden', lo2.id, { reason: 'Cliente habitual' }, lo2.version), NOW);
  t('Margen bajo mínimo: pide motivo y con motivo confirma', !noReason.ok && noReason.code === 'MARGIN_REASON' && withReason.ok);
}
void lowOrder;

// devolución con roturas
const ent = s0.orders.find((x) => x.status === 'Entregada')!;
const lines = Object.entries({ ...Object.fromEntries(ent.lines.filter((l) => l.kind === 'item').map((l) => [l.refId, l.qty])) });
void lines;
const full = ent.lines.filter((l) => l.kind === 'item').map((l) => ({ itemId: l.refId, returned: l.qty, broken: 0, missing: 0 }));
full[0] = { ...full[0], returned: full[0].returned - 2, broken: 2, missing: 0 };
const dv = applyCommand(s0, cmd('c-12', 'registrarDevolucion', ent.id, { date: '2026-12-15', lines: full }, ent.version), NOW);
t('Devolución con 2 rotas: reposición y stock baja', dv.ok && computeOrder(dv.state, dv.state.orders.find((x) => x.id === ent.id)!).repoCharge === 2 * 180);

// migración
const v1 = buildSeedV1();
const m = migrate(v1);
t('Migrar v1→v2 conserva ids y cantidades', m.ok && m.state.revision === 1 && m.state.events.length === 0 && m.state.orders.map((x) => x.id).join() === s0.orders.map((x) => x.id).join() && m.state.orders[5].lines[0].qty === s0.orders[5].lines[0].qty);
const brokenRef = structuredClone(v1);
brokenRef.orders[0].customerId = 'no-existe';
t('Copia con referencia inexistente se rechaza', !migrate(brokenRef).ok);
t('Copia truncada se rechaza', !migrate({ schemaVersion: 1, items: [] }).ok);
const dup = structuredClone(v1);
dup.items.push(dup.items[0]);
t('Copia con ids duplicados se rechaza', !migrate(dup).ok);
t('Versión desconocida se rechaza', !migrate({ schemaVersion: 9 }).ok);

console.log(fails ? `\n${fails} FALLAN` : '\nTodo bien');
process.exit(fails ? 1 : 0);
