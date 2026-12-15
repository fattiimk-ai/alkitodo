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
