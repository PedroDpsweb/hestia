# `dwellings` — gestión de viviendas

_Date: 2026-12-04_
_Status: requires author review_

El contrato propuesto permite que el propietario autenticado gestione varias viviendas.
Amplía el alcance de una vivienda descrito en el roadmap. Abarca la lista, el alta, la
edición y el borrado confirmado. Quedan fuera los planos, las plantas, las estancias,
los datos asociados, la integración con Catastro y las páginas de detalle.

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

## Open questions

- ¿Qué debe ocurrir al borrar una vivienda cuando tenga estancias, documentos, contratos
  o gastos asociados? El CRUD conserva las reglas de cascada del esquema.
