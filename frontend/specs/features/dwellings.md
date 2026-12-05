# `dwellings` — gestión de viviendas

_Date: 2026-12-05_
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

Desde cada vivienda, «Estancias» abre `/dwellings/:dwellingId/rooms`. La ruta se carga
de forma diferida, requiere sesión y se conserva durante el retorno de Google. La
pantalla permite listar, añadir, renombrar y borrar con confirmación las estancias
de la planta principal. El nombre es obligatorio y se guarda recortado. No se
muestran controles de plantas.

La creación de una vivienda añade una «Planta principal» en la misma transacción.
Para una vivienda existente, abrir Estancias reutiliza su única planta y, si no
tiene ninguna, la inicializa bajo un bloqueo de la vivienda. Las llamadas repetidas
o simultáneas reutilizan esa misma fila. Si hay varias plantas y ninguna principal
identificada, la pantalla informa de la situación y deja todas las filas intactas.
La política para elegir una principal cuando se gestione más de una se decide con
esa función. Si ya existen espacios enlazados directamente a la vivienda fuera de
la jerarquía prevista, se informa del problema y se preservan sin intentar moverlos.

La base conserva la jerarquía vivienda → planta → estancia para nuevas escrituras.
Las consultas se ejecutan con RLS del propietario y se acotan a la planta resuelta.
En el borrado se conserva la cascada existente. La política general para espacios con
documentos, gastos u otros datos asociados sigue abierta.

Se comprueban el alta atómica, la inicialización idempotente, el rechazo de
jerarquías inválidas y de acceso cruzado, y desde móvil el acceso, la persistencia
de altas y cambios, y la cancelación y confirmación del borrado.

## Open questions

- ¿Qué debe ocurrir al borrar una vivienda cuando tenga estancias, documentos, contratos
  o gastos asociados? El CRUD conserva las reglas de cascada del esquema.
