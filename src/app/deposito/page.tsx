'use client';

import Link from 'next/link';

import { Card } from '@/components/ui';
import { Empty, Screen, StatusBadge } from '@/components/alki/ui';
import { expand } from '@/lib/alki/engine';
import { fmtDay } from '@/lib/alki/format';
import { zoneName } from '@/lib/alki/metrics';
import { useApp } from '@/lib/alki/store';
import type { Status } from '@/lib/alki/types';

const COLS: { status: Status; title: string; hint: string }[] = [
  { status: 'Confirmada', title: 'Para preparar', hint: 'Iniciá la preparación.' },
  { status: 'En preparación', title: 'Preparando', hint: 'Marcá cada artículo y cargá las horas.' },
  { status: 'Lista para entregar', title: 'Listas', hint: 'Esperan entrega o retiro.' },
  { status: 'Entregada', title: 'Para devolver', hint: 'Registrá lo que vuelve, sin lavar.' },
];

export default function DepositoPage() {
  const { state: s } = useApp();
  return (
    <Screen title="Depósito" description="Lo que hay que preparar, entregar y recibir, ordenado por fecha de uso." roles={['deposito', 'administracion']}>
      <div className="grid gap-6 lg:grid-cols-2">
        {COLS.map((c) => {
          const rows = s.orders.filter((o) => o.status === c.status && !o.archived).sort((a, b) => (a.useDate < b.useDate ? -1 : 1));
          return (
            <Card key={c.status} title={`${c.title} · ${rows.length}`}>
              <p className="mb-3 text-sm text-ink/70">{c.hint}</p>
              {rows.length === 0 ? <Empty title="Nada por acá">No hay órdenes en este paso.</Empty> : (
                <ul className="divide-y divide-line">
                  {rows.map((o) => {
                    const pieces = Object.values(expand(s, o.lines)).reduce((a, b) => a + b, 0);
                    const done = o.lines.filter((l) => o.prep[`${l.kind}:${l.refId}`]).length;
                    return (
                      <li key={o.id}>
                        <Link href={`/ordenes/${o.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2 hover:bg-paper">
                          <span><b>#{o.number} · {s.customers.find((x) => x.id === o.customerId)?.name}</b><br /><span className="text-xs text-ink/70">{fmtDay(o.useDate)} · {zoneName(s, o)} · {pieces} piezas{c.status === 'En preparación' && ` · ${done}/${o.lines.length} marcados`}</span></span>
                          <StatusBadge status={o.status} />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </Screen>
  );
}
