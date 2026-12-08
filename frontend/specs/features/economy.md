# Economía

_Date: 2026-12-08_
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
- El resumen suma por mes o año natural, según fecha de emisión, para cada vivienda
  y para todas juntas. Las facturas sin importe o sin fecha se conservan en su
  historial y no se incluyen en el total facturado.
- `expense_groups` representa el gasto con nombre libre. `invoices` conserva la
  identidad de la factura, el importe en céntimos y los datos del PDF. El PDF vive
  en el bucket privado `documents`, en la carpeta de facturas del propietario.
  La vista Documentos sigue mostrando sus adjuntos actuales.
- RLS aísla los registros y el bucket. Las claves compuestas impiden asociar
  facturas o gastos a otro propietario. Una vivienda con facturas no se borra
  en cascada para conservar los originales.
