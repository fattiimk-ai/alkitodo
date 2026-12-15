export type Role = 'mostrador' | 'deposito' | 'administracion';
export type Category = 'Básicos' | 'Mobiliario' | 'Manteles y blanco' | 'Equipamiento';
export type WashClass = 'basic' | 'linen' | 'napkin' | 'none' | 'equip';
export type Status =
  | 'Presupuestada'
  | 'Confirmada'
  | 'En preparación'
  | 'Lista para entregar'
  | 'Entregada'
  | 'Devuelta'
  | 'Cerrada'
  | 'Cancelada';
export type ZoneId = 'z1' | 'z2' | 'z3';

export interface Item {
  id: string;
  name: string;
  category: Category;
  washClass: WashClass;
  pricePerDay: number;
  stock: number;
  replacement: number;
}
export interface Pack {
  id: string;
  name: string;
  price: number;
  parts: { itemId: string; qty: number }[];
}
export interface ZoneCfg {
  id: ZoneId;
  name: string;
  cost: number;
  price: number;
}
export interface Config {
  version: number;
  washBasic: number;
  washLinen: number;
  washNapkin: number;
  washFurniture: number;
  washEquip: number;
  amortPct: number;
  depotHour: number;
  minMargin: number;
  zones: ZoneCfg[];
}
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
}
export interface Line {
  kind: 'item' | 'pack';
  refId: string;
  qty: number;
}
export interface OrderSnapshot {
  config: Config;
  prices: Record<string, number>;
  repl: Record<string, number>;
  at: string;
}
export interface ReturnLine {
  itemId: string;
  expected: number;
  returned: number;
  broken: number;
  missing: number;
}
export interface Order {
  id: string;
  number: number;
  customerId: string;
  eventType: string;
  useDate: string;
  days: number;
  mode: 'retiro' | 'entrega';
  zone: ZoneId | null;
  address: string;
  lines: Line[];
  estHours: number;
  realHours: number | null;
  status: Status;
  version: number;
  createdAt: string;
  lowMarginReason?: string;
  snapshot?: OrderSnapshot;
  prep: Record<string, boolean>;
  returns: ReturnLine[];
  returnDate?: string;
  replacementPaid: boolean;
  archived?: boolean;
  notes?: string;
}

export type LedgerKind =
  | 'ingreso_alquiler'
  | 'ingreso_flete'
  | 'ingreso_reposicion'
  | 'costo_lavado'
  | 'costo_flete'
  | 'costo_horas'
  | 'costo_amortizacion'
  | 'perdida_rotura'
  | 'compra_reposicion'
  | 'ajuste';
export interface LedgerEntry {
  id: string;
  kind: LedgerKind;
  amount: number;
  lossRef?: string;
}
export interface DomainEvent {
  id: string;
  commandId: string | null;
  entity: 'orden' | 'config' | 'articulo' | 'cierre' | 'propuesta';
  entityId: string;
  orderId: string | null;
  type: string;
  from: string | null;
  to: string | null;
  effect: string;
  reason?: string;
  at: string;
  actor: string;
  ledger: LedgerEntry[];
}
export interface CommandRecord {
  id: string;
  type: string;
  entity: string;
  entityId: string | null;
  actor: string;
  at: string;
  expectedRevision: number | null;
  data: unknown;
  hash: string;
  outcome: 'aplicado' | 'rechazado';
  revision?: number;
  reason?: string;
  result?: unknown;
}
export interface Proposal {
  id: string;
  recordType: 'orden' | 'cierre';
  recordId: string;
  orderId: string | null;
  baseVersion: number;
  kind: 'ajuste' | 'cambio';
  changes: { amount?: number; note: string };
  reason: string;
  createdBy: string;
  createdAt: string;
  decision: 'pendiente' | 'aprobada' | 'rechazada';
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}
export interface Closure {
  id: string;
  period: string;
  closedAt: string;
  closedBy: string;
  totals: { orders: number; income: number; opCost: number; loss: number; margin: number };
  detail: { orderId: string; number: number; income: number; opCost: number; loss: number; margin: number }[];
  adjustments: { id: string; proposalId: string; orderId: string; amount: number; reason: string; at: string }[];
}
export interface State {
  schemaVersion: 2;
  revision: number;
  config: Config;
  items: Item[];
  packs: Pack[];
  customers: Customer[];
  orders: Order[];
  events: DomainEvent[];
  commands: CommandRecord[];
  proposals: Proposal[];
  closures: Closure[];
}
export interface Command {
  id: string;
  type: string;
  entity: string;
  entityId: string | null;
  role: Role;
  actor: string;
  at: string;
  expectedRevision: number | null;
  data: any;
}
