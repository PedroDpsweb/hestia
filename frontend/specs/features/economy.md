# Economía

_Date: 2026-12-11_
_Status: requires author review_

- El selector activa Economía. Desde una ficha conserva la vivienda, desde Inicio
  abre el resumen y desde Viviendas muestra el mismo listado con enlaces a las
  fichas de Economía. El listado conserva el alta y el orden manual entre modos. Los enlaces directos
  a Economía restauran el modo y conservan el destino tras iniciar sesión.
- La ficha de vivienda en Economía lista sus gastos. El propietario les pone un
  nombre libre y cada gasto reúne las facturas históricas en una única lista. Cuando
  la base confirma el alta, el gasto aparece en la ficha sin recargar la página.
- Las tarjetas de gastos reutilizan el patrón de Viviendas, con asa de arrastre y
  chevrón. El orden se conserva en el navegador por cuenta y vivienda. En la ficha
  se puede renombrar el gasto o confirmar el borrado. Un gasto con facturas se
  conserva. Tras borrar un gasto vacío se vuelve a la lista de la vivienda.
- Se puede archivar un PDF de hasta 10 MiB con los datos opcionales en blanco y
  completar después proveedor, fecha de emisión, período e importe en euros.
  «Cargar archivo» abre el selector de PDF y muestra el nombre elegido. En móvil,
  los campos y las acciones quedan en filas separadas. El PDF original se descarga
  desde el historial con un enlace firmado.
- Las tarjetas y las fichas de gastos y viviendas en Economía muestran su total
  histórico cuando se han cargado los importes. Incluye cada factura o aviso
  confirmado una sola vez, aunque se adjunte su PDF después. Sin importes
  registrados, el total histórico es cero.
- El resumen suma por mes o año natural para cada vivienda y para todas juntas.
  Las facturas ordinarias cuentan por fecha de emisión cuando tienen importe y fecha.
  Los avisos confirmados por correo cuentan por inicio del período, incluso si
  aún falta el PDF. Añadir el original conserva el mismo registro y su imputación.
  Un aviso confirmado por correo no acredita el pago. El resumen muestra
  «Faltan facturas» si en el período hay algún original pendiente; el gasto y el
  aviso afectados muestran «Sin adjuntar factura».
- El titular puede registrar [avisos de factura](invoice-notices.md) desde su
  gasto, con proveedor, importe y período conocidos. Puede añadir su original
  después en el bucket privado. La deduplicación se mantiene al vincular el PDF.
- `expense_groups` representa el gasto con nombre libre. `invoices` conserva la
  identidad de la factura, el importe en céntimos y los datos del PDF. Las facturas
  ordinarias usan la carpeta privada del propietario en `documents`. La
  [importación de Casa de Navi](../../../supabase/specs/contracts/navi-economy-import.md)
  usa un grupo aprobado de la Economía habitual del propietario. Su permiso de
  importación se limita a los registros de ese ámbito, aunque el propietario
  tenga otras viviendas y facturas en la misma cuenta. Sus originales se guardan
  en una tabla privada y la descarga aparece cuando hay PDF. La vista Documentos
  sigue mostrando sus adjuntos actuales.
- RLS aísla los registros y el bucket. Las claves compuestas impiden asociar
  facturas o gastos a otro propietario. Una vivienda con facturas no se borra
  en cascada para conservar los originales.
