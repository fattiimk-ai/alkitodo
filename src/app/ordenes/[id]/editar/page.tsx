'use client';

import Link from 'next/link';
import { use } from 'react';

import { OrderForm } from '@/components/alki/order-form';
import { Notice, Screen } from '@/components/alki/ui';
import { useApp } from '@/lib/alki/store';

export default function EditarOrdenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state } = useApp();
  const o = state.orders.find((x) => x.id === id);
  return (
    <Screen title={o ? `Editar orden #${o.number}` : 'Orden no encontrada'} roles={['mostrador', 'administracion']}>
      {!o ? (
        <Notice kind="bad" title="No encontramos esa orden"><Link className="underline" href="/ordenes">Volver a las órdenes</Link></Notice>
      ) : o.status !== 'Presupuestada' ? (
        <Notice kind="warn" title="Solo se edita una orden Presupuestada">Esta está {o.status.toLowerCase()}. Para corregirla, proponé un cambio desde su ficha. <Link className="underline" href={`/ordenes/${o.id}`}>Ver ficha</Link></Notice>
      ) : (
        <OrderForm key={o.version} order={o} />
      )}
    </Screen>
  );
}
