'use client';

import { OrderForm } from '@/components/alki/order-form';
import { Screen } from '@/components/alki/ui';

export default function NuevaOrdenPage() {
  return (
    <Screen title="Nueva orden" description="Armá el presupuesto: queda Presupuestada hasta que la confirmes." roles={['mostrador', 'administracion']}>
      <OrderForm />
    </Screen>
  );
}
