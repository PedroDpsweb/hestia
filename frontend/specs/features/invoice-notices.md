# Avisos de factura en Economía

_Date: 2026-12-11_
_Status: requires author review_

El dueño autenticado puede registrar un **Aviso de factura** sin PDF desde
el grupo de gasto habitual. Indica proveedor, importe y fechas del período.
La fila se muestra como **Confirmado por correo** y suma desde el mes de
inicio del período. El estado describe la evidencia, sin acreditar pago.
No se solicitan identificadores, direcciones ni contenidos del correo.
Cada gasto o aviso con PDF pendiente muestra **Sin adjuntar factura**.
El resumen muestra **Faltan facturas** si queda algún PDF pendiente entre
los registros del período que se está viendo. Al vincular el último PDF
de esa vista desaparece la marca del resumen y se conserva el importe.

En un grupo, proveedor normalizado y período identifican el aviso. Repetir
los mismos datos devuelve la misma fila. Si cambia el importe, se comunica
un conflicto y se conserva la fila anterior. Otros proveedores, grupos y
períodos se contabilizan por separado. Este criterio es para avisos
periódicos; dos facturas del mismo proveedor con fechas idénticas requieren
revisión antes de registrarlas como avisos independientes.

El dueño puede añadir el PDF una vez al mismo aviso. El original se sube al
bucket privado `documents`. Solo se publica el nombre de descarga si ya
existe el objeto correspondiente al mismo dueño y aviso. Se usa la huella
del archivo en su ruta para que se pueda reintentar la vinculación tras un
fallo; la API de Storage del usuario no puede sustituir ni borrar estos
originales. Una subida interrumpida puede dejar un objeto privado pendiente
de vincular, sin efecto en el importe ni en la descarga.

Prueba aislada: dos dueños y dos viviendas, once avisos sintéticos, un
reintento idéntico, un importe en conflicto, totales por período, PDF
ausente y posterior vinculación a la misma fila. Las facturas normales
conservan su fecha de emisión, y las importaciones anteriores conservan su
fuente y descarga.

Para publicar tras aprobación, el operador aplica primero
[la migración 20261211190000](../../../db/migrations/20261211190000_owner_invoice_notices.sql)
y verifica carga y guardado antes de publicar el frontend. La pantalla usa
las columnas y relación nuevas. En un entorno autorizado, comprobar la
subida y descarga del bucket privado antes de introducir avisos reales.
El operador puede revertir el frontend sin borrar los avisos registrados.
