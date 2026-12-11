# Probar la importación de Economía de Navi

_Date: 2026-12-11_
_Status: requires author review_

[Contrato del piloto](../contracts/navi-economy-import.md).

## Prueba local

Desde la raíz, con Python 3, Docker y Deno 2.6:

```sh
python3 scripts/demo_navi_economy_import.py
```

La prueba usa Postgres 17 desechable y la función de Supabase ejecutada en Deno
en loopback. El servicio de Auth se simula con dos identidades sintéticas. Las
operaciones del piloto se ejecutan por HTTP. Comprueba el estado de Economía
antes y después de adjuntar un original, reintentos concurrentes, dos altas,
cuota diaria, notificaciones sin evidencia suficiente, rechazo, revocación,
caducidad y el aislamiento de otras viviendas. Los fixtures SQL se reservan
a la preparación y a las comprobaciones del entorno de prueba.

El proyecto mantiene también las pruebas de [la API anterior](demo-navi-expenses.md)
y las pruebas de Angular mediante `pnpm test` desde `frontend/`.

## Preparación de un entorno autorizado

Un administrador aplica la migración del piloto en un entorno autorizado donde
ya existe el espacio sintético de Navi, separado de las viviendas personales,
y su lector aprobado en `navi_pilot.scope`. Se vincula un solo grupo de
`public.expense_groups` de esa vivienda mediante `navi_economy.scope.group_id`.
El rol comprueba que el grupo pertenece a la vivienda y al propietario de
ese ámbito, aunque un operador configure por error un ID ajeno.

El operador habilita el login de base de datos dedicado `hestia_navi_economy`
y guarda su URI en `NAVI_ECONOMY_DATABASE_URL`, como secreto de la función.
La conexión externa exige TLS. También configura `NAVI_ECONOMY_WEB_ORIGIN` con
el origen exacto del entorno y conserva las variables de Auth de Supabase.
El rol comienza con `NOLOGIN`; la migración no guarda credenciales. El
operador prepara el backend una vez mediante las herramientas de administración
de Supabase. La sesión de aprobación de Pedro no requiere acceso al Mac.

Pedro abre `/demo/navi-economy` con el login habitual, abre el interruptor y
aprueba el identificador que comunica la ejecución de Navi. Cuando termine,
puede revocar una aprobación concreta o cerrar el acceso para retirar las
solicitudes abiertas. El panel muestra solo los importes importados de esa Casa,
por mes de período, y permite descargar un PDF únicamente si existe.

La ejecución de Navi genera 32 bytes aleatorios, los codifica Base64URL y guarda
la clave solo en memoria privada. Envía el bearer directamente por HTTPS al
endpoint de Hestia con `{"action":"request"}`. Presenta a Pedro únicamente el
ID devuelto. Una vez aprobada esa solicitud puede enviar un aviso:

```json
{
  "action": "notice",
  "kind": "verified_supplier_notice",
  "source": "9999999999999999999999999999999999999999999999999999999999999999",
  "provider": "Proveedor sintético",
  "amount_cents": 2345,
  "period_start": "2026-11-01",
  "period_end": "2026-11-30"
}
```

En la prueba posterior, la ejecución autorizada obtiene la huella estable de
cada mensaje e ítem. Para añadir el original usa `attach` con el ID de la
respuesta, `filename` y los bytes del PDF en `pdf` codificados en Base64.
Con `get` puede consultar un ID del grupo autorizado. La clave no aparece en
las muestras, los argumentos de la terminal ni las trazas. La conexión de
Gmail, la verificación de su evidencia y un canal privado para ejecutar Navi
con memoria y HTTPS forman parte de la prueba posterior.
