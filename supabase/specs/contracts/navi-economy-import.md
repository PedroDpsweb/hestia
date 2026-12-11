# Importación de Economía para Casa de Navi

_Date: 2026-12-11_
_Status: requires author review_

La prueba importa dos gastos seleccionados para **Casa de Navi** mediante la API
de Hestia. El permiso de Economía se provisiona por los IDs exactos de la
vivienda de ejemplo, el grupo y el propietario aprobado. La misma cuenta de
Pedro puede conservar otras viviendas y ver Casa de Navi en su Economía normal. La lectura de Gmail queda para la prueba
posterior. Economía usa `expense_groups` e `invoices`.
[El piloto anterior](navi-expenses.md) escribe en `public.expenses` y mantiene su contrato.

| Evidencia | Resultado |
| --- | --- |
| Aviso verificado del proveedor con importe y período | Alta en Economía con estado **Confirmado por correo**, aunque falte PDF. El importe se imputa al mes de inicio del período. El registro no acredita el cobro ni el pago. |
| PDF original añadido después | El original se vincula al mismo ID. El estado pasa a **Con PDF** y el importe conserva su mes y se cuenta una sola vez. |
| Cargo bancario sin verificar, o aviso sin importe o período | Revisión manual. La API devuelve `422` y no crea ninguna fila de Economía. |

El formato de prueba usa importes enteros en céntimos de EUR y exige inicio y fin
del período. La verificación del remitente y la revisión del contenido ocurren
antes de enviar el candidato. La API valida los campos y la clasificación declarada
por la ejecución autorizada. Una etiqueta de la API por sí sola no verifica un correo.
El futuro caso de Pepephone representa 3800 céntimos en noviembre de 2026 y sin
adeudo confirmado. Las pruebas de implementación usan datos sintéticos.

## Contrato y almacenamiento

`POST /functions/v1/navi-economy-import` admite las operaciones `request`,
`notice`, `attach` y `get`, y las operaciones de panel `dashboard`, `switch`,
`approve`, `reject`, `revoke` y `download`. Navi no envía identificadores de
vivienda ni de propietario. El identificador de origen es una huella SHA-256 estable
por cuenta, mensaje e ítem. Una clave reutilizada con los mismos campos devuelve
la misma fila. Un contenido distinto con la misma clave recibe `409`.

La procedencia explícita se guarda en la factura de Economía. Un aviso tiene nombre
de archivo nulo y carece de enlace de descarga. Para este piloto acotado, la API
conserva el original en un registro privado de PostgreSQL con RLS, con un límite de
512 KiB. El vínculo y los bytes se guardan en una sola transacción. El registro
normal de facturas sigue usando el bucket privado `documents`. Esta decisión
evita aprovisionar una segunda identidad de Storage y sincronizar dos escrituras
para la prueba. Una ampliación de volumen o tamaño requiere revisar ese límite y
el uso del bucket. No se reemplaza un PDF ya confirmado. Un reintento exacto
devuelve el resultado previo.

La pantalla del piloto muestra el estado de la evidencia y el coste importado por
mes. En Economía, las importaciones cuentan por su período. Las facturas ordinarias
conservan la fecha de emisión para el cálculo. La ausencia de un enlace refleja la
ausencia de archivo.

## Aprobación y aislamiento

Navi genera y conserva en memoria una clave aleatoria y la envía como bearer
directamente por HTTPS a Hestia. El servidor guarda su digest y devuelve un
identificador público. Pedro coteja ese identificador en Hestia desde el móvil,
con su Google habitual. Puede abrir el interruptor, aprobar la solicitud,
rechazarla y revocar el permiso. La solicitud vence en 15 minutos y la aprobación
concede otros 15 minutos de acceso, con dos altas como máximo.

Una cuenta de base de datos dedicada, sujeta a RLS, opera solo sobre Casa de Navi
y su grupo fijado. El ámbito de Economía es independiente del piloto anterior.
En el transporte dedicado, la configuración de la función fija aparte los IDs de
vivienda y grupo. Una discrepancia con el ámbito inmutable bloquea incluso el
panel. El ensayo alojado obtiene los IDs de la fila única e inmutable después
de cambiar al rol dedicado. El operador coteja los tres UUID con Economía
antes de provisionar la fila. Pedro comprueba el destino y aprueba la solicitud
para ese grupo. Cada solicitud conserva el ID
del ámbito que la creó. Las filas importadas llevan esa misma procedencia.
El rol omite las facturas ordinarias y las de otros orígenes o ámbitos, incluso
en el grupo aprobado. El permiso se comprueba antes de acceder a Economía. El contador compartido admite hasta 100 operaciones autorizadas por
día UTC, incluidos reintentos, entre todas las ventanas. El interruptor empieza
apagado. La API serializa cupos, reintentos y revocaciones en PostgreSQL. Ni la
clave de base de datos ni `service_role` se entregan a Navi. El aprovisionamiento
inicial del backend se realiza una vez desde el entorno de administración de
Supabase, sin usar el Mac en cada aprobación.

## Aceptación

- Un aviso sintético sin PDF suma al mes. Adjuntar un PDF sintético conserva
  los bytes y el ID y deja el mismo total. Otra carga con bytes diferentes
  se rechaza. La transacción evita publicar un enlace sin archivo.
- Los reintentos simultáneos producen un alta. Dos altas agotan el permiso y
  el tope diario persiste entre autorizaciones.
- Se bloquean la retirada, el rechazo, la caducidad, la cuenta ajena y otra
  vivienda. La API preexistente y otros grupos conservan su comportamiento.

[Preparación y prueba aislada](../recipes/demo-navi-economy-import.md).
