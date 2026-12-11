# `dwellings` — gestión de viviendas

_Date: 2026-12-07_
_Status: requires author review_

El contrato propuesto permite que el propietario autenticado gestione varias viviendas.
Cada vivienda conserva su propio árbol de espacios. Abarca la lista, el alta, la
edición y el borrado confirmado. Quedan fuera los planos y la integración con Catastro.

## State

`DwellingsStore` conserva la lista y el estado de carga y error. Las escrituras actualizan
la lista únicamente cuando la base confirma que se creó, editó o borró la fila.

## Routes

La barra superior enlaza a `/dwellings`. En `/`, «Añadir vivienda» aparece cuando la consulta
termina correctamente y no devuelve viviendas, y abre el formulario en `/dwellings`.
La portada es independiente. Solo `/dwellings` carga el slice de viviendas y muestra el
CRUD. El shell no importa el slice.

En Economía, `/economy/dwellings` reutiliza este listado, su alta y el orden
manual por cuenta. El chevrón abre la ficha de gastos de la misma vivienda.

## Acceptance criteria

- Tras cargar, se distinguen lista vacía, lista con viviendas y error con opción de reintentar.
- Las viviendas se muestran en tarjetas; cuando no caben, se desplaza la página entera.
  No hay una tarjeta exterior ni un área de desplazamiento separada.
- «Añadir vivienda» usa un botón de contorno con una casa y un signo + decorativos.
  La etiqueta sigue visible y abre el mismo formulario de alta. En móvil se alinea a la
  derecha para acercarlo al pulgar.
- Se rechaza un nombre vacío o compuesto solo por espacios. Un alta sin referencia usa un UUID
  generado por la base, guarda el nombre recortado y reaparece al recargar.
- La edición conserva el UUID, permite añadir, cambiar o quitar la referencia y persiste al
  recargar. Una referencia vacía se guarda como `null`.
- Las tarjetas de Viviendas y Estancias tienen un único botón sólido de navegación:
  el chevrón a la derecha abre la ficha. El nombre queda como título. Editar y
  Borrar están dentro de la ficha y conservan sus diálogos. En Gestionar plantas
  el lápiz y la papelera siguen en cada tarjeta.
- Cancelar el diálogo de borrado conserva la vivienda. Confirmar quita la fila solo si la
  base confirma el borrado. Tras borrar, se vuelve al listado de viviendas o a la planta
  de la estancia. Un error conserva la ficha y permite reintentar.
- Un usuario sin sesión vuelve a `/dwellings` tras iniciar sesión con Google si solicitó
  esa ruta. Con sesión solo se listan o modifican viviendas
  raíz del propietario, incluso si se intenta escribir con el UUID de otro propietario.
- En una pantalla estrecha se puede navegar y usar cada acción. Se puede cancelar con el
  teclado y el diálogo de borrado enfoca primero la acción segura.

- El orden manual de viviendas y estancias se guarda en el navegador por cuenta y lista
  (por planta para estancias). Al volver, las tarjetas existentes conservan su orden; las
  nuevas se añaden al final. No cambia la base de datos ni se sincroniza entre dispositivos.

## Architecture decisions

- Se usa `spaces` con `kind = 'dwelling'` y `parent_id IS NULL`. La base asigna el UUID y
  `user_id`. El aislamiento depende de las políticas existentes de
  [RLS](../../../db/schema.sql). La referencia es un dato opcional editable.
- En v1, «Plantas» son los niveles interiores de una vivienda y agrupan sus
  estancias. Se conserva `spaces.kind = 'floor'` bajo la vivienda, sin exigir un
  edificio registrado. No son las plantas físicas del edificio; véase el
  [glosario de espacios](../../../specs/domain/glossary.md#places).

## Documentos

El alta de una vivienda permite adjuntar una nota simple en PDF de hasta 10 MiB.
Documentos lista los archivos del propietario en tarjetas del modo activo,
con un nombre de descarga accesible, y los descarga con una URL firmada
de corta duración. La navegación inferior en móvil y superior en escritorio
incluye Inicio, Viviendas y Documentos.

## Ficha de vivienda y estancias

La ficha de vivienda muestra el nombre, la referencia catastral si existe y la lista de
estancias. «Gestionar plantas», con icono de escalera y texto, vive en la ficha, no en
Viviendas. La ruta anterior `/dwellings/:dwellingId/rooms` redirige a la ficha.
Las rutas se protegen y conservan el destino al volver de Google. Una vivienda nueva
nace con una planta principal en la misma transacción. Si una vivienda antigua no
tiene planta y su jerarquía es válida, se inicializa una sola vez.

Con una planta se muestran sus estancias directamente, sin pestañas. Con varias se
muestra una fila horizontal de pestañas con los nombres de las plantas: se elige una,
la activa queda resaltada y la fila se desplaza si no cabe en móvil. Un enlace con una
planta válida mantiene esa selección. Estancias permite crear, editar y borrar
estancias de la planta visible y las muestra en tarjetas con desplazamiento de página,
sin un panel exterior. «Editar» abre un diálogo con el nombre actual editable. Estas
tarjetas no presentan acciones para modificar plantas. La ficha enlaza a Viviendas en
las migas. El chevrón de la tarjeta abre
`/dwellings/:dwellingId/floors/:floorId/rooms/:roomId`, con su nombre y su planta.
Las migas enlazan a Viviendas y a la ficha de la vivienda, conservando la planta
seleccionada. No se muestra una estancia si no pertenece a la planta y la vivienda
indicadas. La ficha no incluye todavía plano ni elementos.

«Añadir estancia» usa el mismo botón de contorno que «Añadir vivienda»: puerta y «+»
separados por 0,25 rem, seguidos de la etiqueta, todo dentro del botón. En móvil se alinea
a la derecha y conserva un área táctil de al menos 44 px.

La ficha enlaza a «Gestionar plantas» (`/dwellings/:dwellingId/floors`). La pantalla
usa las migas «Viviendas / [vivienda] / Plantas» y el enlace a la ficha conserva su
planta si sigue disponible. El listado tiene una tarjeta plana por planta, sin pestañas.
«Añadir planta» es un botón de contorno con escalera y «+». El lápiz renombra la planta
de la tarjeta y la papelera la borra, excepto si es la última. Antes de abrir la
confirmación se cargan las estancias de esa planta. Los nombres se guardan recortados.

La última planta no se puede borrar mientras exista la vivienda. Para borrar otra, la
confirmación identifica la planta y el número de estancias que se borrarán juntas.
Cancelar conserva todo. La base comprueba el nombre y los identificadores de las
estancias confirmadas antes de borrar y exige una nueva confirmación si cambiaron.
Si la planta o sus estancias tienen documentos, contratos, gastos, elementos o planos,
o contienen una jerarquía antigua incompatible, se bloquea el borrado completo.
Las operaciones respetan la propiedad y la jerarquía de la vivienda.

## Known issues

- **Orden manual sin sincronización.** Viviendas, Estancias y Documentos guardan provisionalmente
  el orden en `localStorage`, por cuenta y lista (por planta para Estancias). No se
  sincroniza entre dispositivos ni entornos; borrar los datos del sitio lo restablece.
  El objetivo es persistirlo en Supabase con un patrón reutilizable, sin añadir un
  campo de orden a cada entidad por defecto. Comparar una preferencia por cuenta y
  lista con una posición en `spaces` si el orden debe ser compartido. Definir qué hacer
  con el orden local existente y con los cambios simultáneos antes de migrar.

## Open questions

- **Edificios y plantas físicas (fuera de v1).** Cuando se incorporen edificios
  y niveles de agrupación como barrios, decidir cómo vincular los niveles de
  cada vivienda a las plantas físicas sin rehacer su jerarquía interior.
  El modelo deberá permitir que varias viviendas compartan la tercera planta
  y que una vivienda, como un dúplex, ocupe dos plantas del mismo edificio.
  No se exige registrar un edificio ni se define una migración en esta fase.

- Iconos asignables en una PR aparte: campo opcional en Editar, con vista previa y
  catálogo pequeño (televisor para salón, ordenador para oficina, bañera para baño,
  árbol para jardín y otros básicos). Si no se elige uno, usar un símbolo genérico.
  Decidir la colección y la persistencia antes de implementar.

- ¿Qué debe ocurrir al borrar una vivienda cuando tenga estancias, documentos, contratos
  o gastos asociados? El CRUD conserva las reglas de cascada del esquema.
- ¿Cómo se gestionarán los datos vinculados si se quiere borrar una planta?
- Archivar una vivienda para retirarla de la lista activa sin perder su historial, con opción de restaurarla.

La presentación de Viviendas y Estancias sigue los [criterios de Hogar](../design-system.md#hogar-en-viviendas-y-estancias).
El selector de planta y las tarjetas siguen el modo activo.

En el listado de Viviendas abierto desde [Economía](economy.md), cada tarjeta
muestra su total histórico cuando se han cargado los importes.
