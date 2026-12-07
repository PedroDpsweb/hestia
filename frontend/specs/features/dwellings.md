# `dwellings` — gestión de viviendas

_Date: 2026-12-07_
_Status: requires author review_

El contrato propuesto permite que el propietario autenticado gestione varias viviendas.
Cada vivienda conserva su propio árbol de espacios. Abarca la lista, el alta, la
edición y el borrado confirmado. Quedan fuera los planos, la gestión de plantas y la integración con Catastro.

## State

`DwellingsStore` conserva la lista y el estado de carga y error. Las escrituras actualizan
la lista únicamente cuando la base confirma que se creó, editó o borró la fila.

## Routes

La barra superior enlaza a `/dwellings`. En `/`, «Añadir vivienda» aparece cuando la consulta
termina correctamente y no devuelve viviendas, y abre el formulario en `/dwellings`.
La portada es independiente. Solo `/dwellings` carga el slice de viviendas y muestra el
CRUD. El shell no importa el slice.

## Acceptance criteria

- Tras cargar, se distinguen lista vacía, lista con viviendas y error con opción de reintentar.
- La lista se desplaza dentro del panel de Viviendas cuando no cabe, manteniendo visible
  el encabezado. En ventanas muy bajas, se permite desplazar la página entera.
- «Añadir vivienda» usa un botón de contorno con una casa y un signo + decorativos.
  La etiqueta sigue visible y abre el mismo formulario de alta.
- Se rechaza un nombre vacío o compuesto solo por espacios. Un alta sin referencia usa un UUID
  generado por la base, guarda el nombre recortado y reaparece al recargar.
- La edición conserva el UUID, permite añadir, cambiar o quitar la referencia y persiste al
  recargar. Una referencia vacía se guarda como `null`.
- Cancelar el diálogo de borrado conserva la vivienda. Confirmar quita la fila solo si la
  base confirma el borrado. Un error de escritura conserva la lista y permite reintentar.
- Un usuario sin sesión vuelve a `/dwellings` tras iniciar sesión con Google si solicitó
  esa ruta. Con sesión solo se listan o modifican viviendas
  raíz del propietario, incluso si se intenta escribir con el UUID de otro propietario.
- En una pantalla estrecha se puede navegar y usar cada acción. Se puede cancelar con el
  teclado y el diálogo de borrado enfoca primero la acción segura.

## Architecture decisions

- Se usa `spaces` con `kind = 'dwelling'` y `parent_id IS NULL`. La base asigna el UUID y
  `user_id`. El aislamiento depende de las políticas existentes de
  [RLS](../../../db/schema.sql). La referencia es un dato opcional editable.

## Documentos

El alta de una vivienda permite adjuntar una nota simple en PDF de hasta 10 MiB.
Documentos lista los archivos del propietario y los descarga con una URL firmada
de corta duración. La navegación inferior en móvil y lateral en escritorio
enlaza a Viviendas y Documentos, y el título devuelve a Inicio.

## Estancias de la vivienda

Desde cada vivienda, «Estancias» abre `/dwellings/:dwellingId/rooms`. La ruta requiere
sesión y se conserva durante el retorno de Google. Una vivienda nueva nace con una planta
principal en la misma transacción. Si una vivienda antigua no tiene planta y su jerarquía
es válida, se inicializa una sola vez.

Con una planta se muestran sus estancias directamente, sin selector, y «Añadir planta»
está disponible. Con varias se pide seleccionar una explícitamente, también para datos
antiguos con varias plantas. No se deduce cuál era la principal. Al añadir una planta
se selecciona la que se acaba de crear. Se pueden crear, renombrar y borrar plantas y
gestionar las estancias de la planta seleccionada. Los nombres se guardan recortados.

La última planta no se puede borrar mientras exista la vivienda. Para borrar otra, la
confirmación identifica la planta y el número de estancias que se borrarán juntas.
Cancelar conserva todo. La base comprueba el nombre y los identificadores de las
estancias confirmadas antes de borrar y exige una nueva confirmación si cambiaron.
Si la planta o sus estancias tienen documentos, contratos, gastos, elementos o planos,
o contienen una jerarquía antigua incompatible, se bloquea el borrado completo.
Las operaciones respetan la propiedad y la jerarquía de la vivienda.

## Open questions

- ¿Qué debe ocurrir al borrar una vivienda cuando tenga estancias, documentos, contratos
  o gastos asociados? El CRUD conserva las reglas de cascada del esquema.
- ¿Cómo se gestionarán los datos vinculados si se quiere borrar una planta?
- Archivar una vivienda para retirarla de la lista activa sin perder su historial, con opción de restaurarla.

La presentación de Viviendas y Estancias sigue los [criterios de Hogar](../design-system.md#hogar-en-viviendas-y-estancias).
En Estancias, la [viñeta y el selector de planta](../design-system.md#ilustración-de-estancias-y-selector-de-planta)
siguen el modo activo.
