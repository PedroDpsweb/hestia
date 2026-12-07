# Hestia — sistema de diseño

_Date: 2026-12-07_
_Status: requires author review_

Esta propuesta es la referencia canónica para los modos de Hestia, una app de gestión
de la vivienda pensada primero para el móvil. Un modo cambia de forma reconocible la
estética y qué información y acciones tienen prioridad. Los bocetos ilustran la
intención visual. La implementación podrá adaptar sus detalles.

## Qué se mantiene y qué cambia

| Se mantiene al cambiar de modo | Puede variar |
| --- | --- |
| Ruta, vivienda, planta y estancia actuales. | Paleta, tipografía de énfasis, iconos, ilustraciones, superficies y transiciones. |
| Estructura de navegación, ubicación de los controles comunes y significado de sus acciones. | Qué datos, indicadores y acciones del contexto se destacan y en qué orden aparecen en el contenido. |
| Identidad de los registros, permisos y significado de los estados. | Cómo se presenta un mismo registro según la tarea. |

El selector de modo estará visible, etiquetado y en la misma posición en todos los modos.
Mostrará el nombre del modo activo. Los modos comparten los registros. Un mismo elemento
puede destacar por aspectos distintos según la tarea de cada modo.

## Componentes y accesibilidad

Los componentes comunes conservarán su papel en todos los modos. La acción principal,
la secundaria, la destructiva, los mensajes de estado y el foco mantendrán su significado.
Los modos asignarán valores a tokens semánticos de superficie, texto, borde, acción y estado.
Se reutilizarán los tokens de Angular Material (`--mat-sys-*`) y las propiedades
`--hestia-*` de `styles/tokens.scss`. Los ajustes de Material se harán en
`styles/theme.scss`. Tailwind se reserva para composición, espaciado y adaptación de
tamaño, según las [convenciones de estilos](conventions.md#styling).

El modo visual será independiente de las opciones de accesibilidad y de las preferencias
generales. Cada modo mantendrá contraste de nivel AA, estados distinguibles mediante texto
o iconos además del color, foco visible y acceso por teclado. Los controles tendrán áreas
táctiles cómodas y separadas. Las transiciones respetarán la preferencia de movimiento
reducido. El selector conservará el foco al cambiar de modo.

## Modos propuestos

### Hogar · predeterminado, nombre provisional

- **Intención.** Cuaderno de casa contemporáneo, cálido y editorial.
- **Prioridad.** Elementos de la vivienda y tareas cotidianas.
- **Recursos.** Marfil `#F7F2E8` en superficies, verde oscuro `#173A36` para texto,
  petróleo `#155E63` para énfasis y terracota `#A55843` como detalle. Serif reservada
  para grandes titulares y sans legible para el cuerpo y los controles.
- **Ejemplo y criterio.** Al abrir Cocina con el modo predeterminado, sus elementos
  y tareas encabezan el contenido. El título y las superficies dan el tono editorial
  y la lista y sus acciones se leen con facilidad en móvil.

### Suministros

- **Intención.** Técnico, preciso y sobrio.
- **Prioridad.** Iluminación, agua y energía, incluidos puntos de luz, llaves de paso,
  tuberías y paneles solares.
- **Recursos.** Azul pizarra claro y diagramas esquemáticos con iconos y leyendas legibles.
- **Ejemplo y criterio.** En Cocina se distinguen los puntos de luz y la llave de paso
  por sus etiquetas y símbolos. Un esquema puede orientar al usuario aunque solo haya
  datos estáticos. La interfaz no promete telemetría ni mandos en directo.

### Domótica · nombre provisional

- **Intención.** Futurista y espectacular, con un toque cyberpunk contenido.
- **Prioridad.** Dispositivos, red e IoT. La IA y las automatizaciones tienen un lugar
  identificable como sección.
- **Recursos.** Superficies azul noche y trazos LED cian y violeta como acentos en
  conexiones. Texto legible sin efecto neón.
- **Ejemplo y criterio.** En Cocina se distingue un dispositivo de su conexión a la red
  mediante texto y diagrama. El esquema conserva su sentido sin animación y su aspecto
  no promete datos en vivo ni control real de dispositivos.

Jardinería sigue siendo una idea para más adelante.

## Revisión antes de implementar

- Probar desde Cocina en un móvil. Alternar Hogar, Suministros y Domótica en ambos
  sentidos. Comprobar que la URL, la vivienda, la planta, la estancia y la posición de
  los controles comunes se mantienen. Cada modo debe reconocerse por la estética y
  la jerarquía del contenido antes de leer el selector. El nombre activo y las
  demás señales textuales siguen visibles.
- Revisar en cada modo el contraste AA, el acceso por teclado, el foco, el uso táctil
  y el movimiento reducido. Comprobar que las vistas del mismo elemento conservan
  su identidad y que la interfaz explica qué acciones están disponibles.
- Para añadir o mejorar un modo, actualizar su ficha con intención, prioridades,
  recursos, ejemplo y un criterio observable. Revisar la jerarquía en la misma
  estancia con los demás modos y reutilizar los roles y tokens comunes antes de
  proponer otros.

La persistencia de datos y preferencias, la compatibilidad IoT, las integraciones, las
automatizaciones reales, los diagramas vivos y las decisiones de backend requieren
especificaciones propias.

## Hogar en Viviendas y Estancias

- Viviendas presenta un único panel temático que llena el espacio disponible, respetando
  el padding y las barras de navegación. El título y «Añadir vivienda» quedan visibles.
  Las viviendas aparecen como tarjetas separadas dentro del panel. Si no caben,
  solo se desplaza la lista, con acceso por teclado y un foco visible. En ventanas muy
  bajas, la página puede desplazarse normalmente para no ocultar acciones.
- A 320 y 390 px, las tarjetas se apilan sin desplazamiento horizontal, incluso con
  nombres largos. En pantallas amplias se distribuyen en las columnas que quepan.
  Estancias no adopta este panel y conserva su máximo de 80rem.
- Estancias muestra el nombre de la vivienda en la cabecera y agrupa los controles de planta
  antes de las filas de estancias. Con una planta la selección es implícita. Con varias se
  conserva el selector. Las filas compactas mantienen las acciones de renombrar y eliminar.
- El icono de casa de la barra autenticada enlaza a `/` y su nombre accesible es Inicio o
  Home. La navegación a `/dwellings` se llama Viviendas o Dwellings. La pantalla de acceso
  conserva el nombre Hestia y la barra conserva los controles de idioma y cierre de sesión.
- Revisar ambas vistas en claro y oscuro, en español e inglés, con foco visible y con los
  estados de carga, error y vacío.

## Navegación autenticada

- A partir de 48rem, la barra superior reúne Inicio, Viviendas y Documentos. Los tres
  enlaces muestran icono y texto, incluido Inicio (Home en inglés). No hay barra lateral ni
  una columna reservada para ella: el contenido ocupa el ancho disponible.
- Por debajo de 48rem, Viviendas y Documentos siguen en la barra inferior, con texto
  y sin duplicarlos arriba. Inicio conserva solo la casita arriba, con nombre accesible. Se conservan las rutas y el indicador de página activa.
  El selector de modo y Perfil no son destinos de navegación.

## Selector de modo y menú de perfil

- En la barra autenticada, Inicio conserva su posición y enlace. El selector, siempre
  visible, muestra Hogar, Suministros o Domótica y se puede usar con teclado y tacto.
  En móvil, el botón de modo se centra geométricamente en la barra a 320 y 390 px,
  con Inicio a la izquierda y Perfil a la derecha. Muestra el modo activo y un chevrón.
  El menú marca la opción activa, permite navegar con flechas y devuelve el foco al
  botón al elegir o al pulsar Escape.
  A la derecha, Perfil abre un menú con el idioma activo y las alternativas ES/EN,
  separados de Cerrar sesión. Cerrar el menú devuelve el foco a Perfil.
- El modo se conserva mientras esté abierto el shell autenticado, también al navegar
  entre sus pantallas. Una recarga completa o una nueva sesión empieza en Hogar.
  Cambiar el modo mantiene la URL, la vista activa, la planta y el foco en el selector.
- Hogar conserva sus tarjetas y su jerarquía. Suministros usa azul pizarra, titular
  monoespaciado y un trazo doble. Domótica usa azul noche, titular sans y acentos cian
  y violeta. La barra y la navegación reflejan la paleta activa. En Viviendas y
  Estancias, ambos muestran tras el encabezado el estado de
  la capa correspondiente, antes de las acciones existentes, sin representar datos
  ni controles de integraciones pendientes.
- Revisar la barra y el contenido a 320 y 390 px en los dos idiomas, con preferencia
  clara y oscura. Verificar los tres modos desde Estancias con una planta seleccionada,
  el nombre accesible de Inicio y el retorno de foco desde el menú de perfil.


## Ilustraciones en Estancias

Las ilustraciones decorativas de Estancias quedan aplazadas. Los bocetos de referencia
siguen disponibles como inspiración visual para una futura propuesta. La interfaz actual
mantiene las tarjetas, los modos y el selector de planta sin ilustraciones añadidas.

## Open questions

- Al llegar a la fase 3, Contratos y gastos, revisar si Economía encaja mejor como una
  vista general o como un modo. La preferencia actual es una sola vista con el total y
  la lista de gastos y contratos de una o todas las viviendas. Los contratos no se
  sumarían como un gasto adicional. Si el uso principal es recorrer viviendas o estancias
  y consultar su coste asociado, evaluar si aporta más un modo. Asociar costes a una
  estancia solo cuando tenga sentido, sin repartir automáticamente gastos globales.
  Estas ideas quedan abiertas, sin decisión tomada.
