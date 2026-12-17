# Alkitodo — demo de alquiler de vajilla, mantelería y mobiliario

Demo 100 % en el navegador (sin servidor ni base de datos). El mostrador carga pedidos y la app calcula precio, costo real (lavado, flete, horas de depósito, desgaste) y margen.

## Cómo correrla

Requiere Node 22 y npm.

1. `npm ci`
2. `npm run dev` y abrir <http://localhost:3100>
3. Pruebas del motor: `npx tsx scripts/alki-tests.ts`
4. Verificación completa: `npm run check`

## Acceso por perfil (sin identidad verificada)

En el inicio se elige uno de tres perfiles: **Mostrador**, **Depósito** o **Administración**. **No hay contraseñas ni "clave del panel"**: es un acceso local sin verificación de identidad, y la pantalla lo dice. Cualquiera que abra la app puede elegir cualquier perfil. El perfil se guarda en `alkitodo.demo.perfil`; los permisos de cada uno están en `PERMISSIONS` (`src/lib/alki/engine.ts`). Si se quisiera una clave, habría que sumar un servidor: esta demo no lo tiene.

## Datos de ejemplo

- Se cargan **solo si no existe** la clave `alkitodo.demo.estado` en el `localStorage` del navegador. Todo el estado es una única foto versionada (`schemaVersion: 2`).
- Se arman en `src/lib/alki/seed.ts` (fecha de referencia 14/12/2026): 36 órdenes sintéticas (≥6 en Zona 3, 4 devoluciones con roturas, ≥3 por debajo del margen mínimo), 6 comandos (5 aplicados con revisiones consecutivas y 1 rechazado), 2 propuestas (una pendiente y una rechazada, de actores distintos), 1 cierre mensual y 1 propuesta de ajuste sin aplicar. Los correos usan `example.com`.
- Se pueden editar o borrar desde la propia app; **"Reiniciar datos de ejemplo"** (Configuración) vuelve al estado inicial.
- Hay copia de respaldo exportable/importable, con validación y migración v1 → v2.

## Qué está simulado

- No hay servidor, cobros, WhatsApp ni correos reales: el texto para WhatsApp se genera y se copia con "Copiar texto".
- El guardado es `localStorage`; el fallo de guardado se simula con un interruptor para probar la recuperación.
- Los clientes y precios son inventados.

## Decisiones tomadas

- El costo de lavado de equipos (`washEquip`) no estaba en el encargo: se fijó en $5 y se puede cambiar en Configuración.
- Las horas de depósito se sugieren según la cantidad de piezas y se pueden corregir.
- Reservan stock las órdenes de Confirmada a Cerrada, entre la fecha de uso y la devolución real (Devuelta/Cerrada) o la fecha prevista.
- Los precios se congelan al confirmar (`order.snapshot`); cambiar la configuración no altera órdenes ya confirmadas.
- Margen = ingreso − costo operativo − pérdida + ajustes. Una compra de reposición ligada a una pérdida de rotura no se descuenta dos veces.
- Los comandos son idempotentes (id + huella) y las ediciones validan la versión de la orden: si quedó vieja, se rechaza con conflicto.
- Zona horaria de las fechas: America/Montevideo.

## Recorrido de demostración por etapas

Para probar la app de punta a punta (se puede volver al inicio con "Reiniciar datos de ejemplo" en Configuración):

1. **Perfil Mostrador** (inicio): elegir "Mostrador".
2. **Crear la orden** (`/ordenes/nueva`): cliente, fecha de uso, días, retiro o entrega con zona, y las líneas (un paquete o artículos sueltos). La app valida el stock disponible y muestra precio, costo y margen. Guardar deja la orden en borrador.
3. **Confirmar** (detalle de la orden → "Confirmar orden"): congela precios y costos y reserva las piezas. Si el margen queda por debajo del mínimo (25 % por defecto), pide un motivo de al menos 5 letras.
4. **Perfil Depósito** (`/deposito`): "Iniciar preparación", cargar las horas reales de armado y "Marcar lista para entregar".
5. **Entrega**: "Registrar entrega" (o "Registrar retiro" si lo retira el cliente); queda "Entregada".
6. **Devolución**: "Registrar devolución" con la fecha y, por cada artículo, cuántos vuelven rotos o faltantes. Si vuelve todo sano, la orden pasa directo a "Cerrada". Si hay roturas o faltantes, pasa a "Devuelta" con la reposición a cobrar.
7. **Cobro de la reposición**: ver más abajo.
8. **Perfil Administración**: revisar `/metricas`, aprobar o rechazar propuestas y consultar `/trazabilidad` (cada paso deja un evento con su asiento contable).

## Conciliación manual de un caso completo

Cada orden tiene una tarjeta "Conciliación con los eventos" que compara la ficha de la orden con la suma de los asientos de sus eventos. Se puede repetir a mano así. Caso de ejemplo (valores supuestos, con la configuración por defecto: lavado básico $2,50, horas de depósito $320, amortización 1 %):

- 2 × Paquete 40 personas a $1.500, 1 día → alquiler **$3.000**
- Entrega en Zona 1: precio de flete **$900**, costo de flete **$600**
- 320 piezas básicas lavadas × $2,50 → **$800**
- 3 horas de depósito × $320 → **$960**
- Amortización: 1 % de $40.000 de valor de reposición de las piezas → **$400**
- Devolución con 3 piezas rotas o faltantes, reposición $150 cada una → **$450** a cobrar

Al confirmar se asientan: ingreso alquiler 3.000, ingreso flete 900, costo lavado 800, costo flete 600, costo horas 960, costo amortización 400. Al devolver con roturas se suman: ingreso reposición 450 y pérdida por rotura 450.

| Concepto | Ficha de la orden | Suma de eventos |
|---|---|---|
| Ingresos (3.000 + 900 + 450) | $ 4.350 | $ 4.350 |
| Costo operativo (800 + 600 + 960 + 400) | $ 2.760 | $ 2.760 |
| Pérdidas por roturas | $ 450 | $ 450 |
| Margen (4.350 − 2.760 − 450) | $ 1.140 | $ 1.140 |

El margen sobre el ingreso es 1.140 / 4.350 ≈ 26 %. Si alguna fila no coincide, la tarjeta lo marca; las correcciones se hacen con una propuesta de ajuste que aprueba Administración, nunca reescribiendo la orden.

## Cómo se registra y cobra una reposición

1. Al registrar la devolución con piezas rotas o faltantes, la app calcula `reposición = (rotas + faltantes) × valor de reposición del artículo` (valor congelado al confirmar). La orden pasa a **Devuelta** y se asientan dos movimientos: *ingreso por reposición* y *pérdida por rotura*, ambos por el mismo importe. Las piezas rotas bajan el stock total.
2. **Cobro**: en el detalle de la orden Devuelta, el botón "Marcar reposición cobrada" (Mostrador o Administración) cierra la orden. Solo se puede cobrar en estado Devuelta. En esta demo no se cobra de verdad: el cobro se registra a mano.
3. **Compra de reposición** (solo Administración): "Registrar compra de reposición" anota lo gastado en reponer las piezas, una sola vez por orden. Queda vinculada a la pérdida de rotura, por eso **no resta otra vez** del margen: en el caso de arriba el margen sigue en $1.140 (si no estuviera vinculada, bajaría a $690).
