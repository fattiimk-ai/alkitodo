import type { Config, Item, Pack } from './types';

const it = (
  id: string,
  name: string,
  category: Item['category'],
  washClass: Item['washClass'],
  pricePerDay: number,
  stock: number,
  replacement: number,
): Item => ({ id, name, category, washClass, pricePerDay, stock, replacement });

export const ITEMS: Item[] = [
  it('plato27', 'Plato Saturno 27 cm', 'Básicos', 'basic', 12, 400, 180),
  it('plato30', 'Plato Saturno 30 cm', 'Básicos', 'basic', 33, 200, 180),
  it('postre', 'Plato cuadrado de postre', 'Básicos', 'basic', 12, 300, 180),
  it('jarra', 'Jarra de acero Diamond', 'Básicos', 'basic', 50, 40, 900),
  it('copa', 'Copa de vino', 'Básicos', 'basic', 10, 300, 140),
  it('vaso', 'Vaso trago largo', 'Básicos', 'basic', 8, 400, 90),
  it('cubiertos', 'Juego de cubiertos de mesa', 'Básicos', 'basic', 9, 400, 60),
  it('panera', 'Panera', 'Básicos', 'basic', 20, 60, 250),
  it('mesa', 'Mesa de PVC rectangular 0,90', 'Mobiliario', 'none', 200, 30, 5500),
  it('silla', 'Silla de madera plegable', 'Mobiliario', 'none', 60, 200, 2200),
  it('tablon', 'Tablón con caballetes', 'Mobiliario', 'none', 260, 20, 6500),
  it('sendero', 'Sendero azul marino', 'Manteles y blanco', 'linen', 190, 25, 1400),
  it('mantel', 'Mantel blanco 3 x 1,5 m', 'Manteles y blanco', 'linen', 170, 60, 1400),
  it('servilleta', 'Servilleta de tela', 'Manteles y blanco', 'napkin', 11, 400, 120),
  it('hielera', 'Hielera', 'Equipamiento', 'equip', 40, 20, 900),
  it('brasero', 'Brasero ovalado', 'Equipamiento', 'equip', 70, 15, 2600),
  it('bandeja', 'Bandeja de mozo', 'Equipamiento', 'equip', 40, 30, 700),
];

const four = (n: number) => [
  { itemId: 'plato27', qty: n },
  { itemId: 'postre', qty: n },
  { itemId: 'cubiertos', qty: n },
  { itemId: 'copa', qty: n },
];
export const PACKS: Pack[] = [
  { id: 'paq20', name: 'Paquete 20 personas', price: 780, parts: four(20) },
  { id: 'paq40', name: 'Paquete 40 personas', price: 1500, parts: four(40) },
];

export const DEFAULT_CONFIG: Config = {
  version: 1,
  washBasic: 2.5,
  washLinen: 35,
  washNapkin: 3,
  washFurniture: 0,
  washEquip: 5,
  amortPct: 1,
  depotHour: 320,
  minMargin: 25,
  zones: [
    { id: 'z1', name: 'Zona 1 cercana', cost: 600, price: 900 },
    { id: 'z2', name: 'Zona 2', cost: 950, price: 1400 },
    { id: 'z3', name: 'Zona 3 lejana', cost: 1500, price: 2000 },
  ],
};

export const CATEGORIES: Item['category'][] = ['Básicos', 'Mobiliario', 'Manteles y blanco', 'Equipamiento'];
export const EVENT_TYPES = ['Cumpleaños', 'Casamiento', 'Reunión familiar', 'Evento de empresa', 'Bautismo o comunión'];
export const TZ = 'America/Montevideo';
