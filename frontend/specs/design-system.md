# Hestia — sistema de diseño

_Date: 2026-12-08_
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

## Referencias visuales por modo

Al preparar el contexto para diseñar, implementar o revisar una pantalla, lee la
ficha del modo y abre su boceto cuando esté disponible. La ficha fija los tokens y
el comportamiento. El boceto muestra la intención visual con datos de ejemplo.

| Modo | Boceto |
| --- | --- |
| Hogar y Suministros | [Boceto original en la biblioteca](https://chatgpt.com/api/library/files/libfile_3d019d8e33808191a8e341a90a359eaa/download) |
| Economía | [Inicio, Viviendas y Casa en azul tinta y ámbar](assets/modes/economy-blue-amber.png) |
| Domótica | Referencia escrita en la [ficha de Domótica](#domótica--nombre-provisional). |

Guarda las nuevas referencias que formen parte del proyecto en `assets/modes/`,
relativo a este spec, y añade su enlace a la tabla.

## Modos propuestos

### Hogar · predeterminado, nombre provisional

- **Intención.** Cuaderno de casa contemporáneo, cálido y editorial.
- **Prioridad.** Elementos de la vivienda y tareas cotidianas.
- **Recursos.** Crema `#F8F1E7` en página, marfil `#FFFAF2` en tarjetas, borde cálido
  `#CEBCA9` y verde oscuro `#102C23` para texto,
  petróleo `#155E63` para énfasis y terracota `#A55843` como detalle. Serif reservada
  para grandes titulares y sans legible para el cuerpo y los controles. Hogar
  conserva la paleta clara aunque el sistema esté en oscuro. El dibujo de Cocina
  del boceto es conceptual y sus cifras son de ejemplo.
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

- Viviendas, Estancias y Gestionar plantas muestran las tarjetas directamente en la
  página, sin panel exterior ni desplazamiento anidado. En una lista larga la barra
  de scroll aparece en el borde de la ventana. Las tarjetas de Viviendas y Plantas
  son planas y conservan el borde cálido.
- En Viviendas y Estancias el chevrón a la derecha es la única acción de la tarjeta y
  lleva a su ficha. Editar y Borrar se muestran en la ficha; Borrar conserva el
  diálogo de confirmación. En Gestionar plantas, las tarjetas sí conservan el lápiz
  y la papelera, con nombres accesibles.
- Las tarjetas de Viviendas y Estancias tienen 0,25 rem de padding al inicio.
  A 320 y 390 px se apilan sin desplazamiento horizontal, incluso con nombres largos.
  En pantallas amplias se distribuyen en las columnas que quepan.
- La ficha de vivienda muestra el nombre, las estancias y «Gestionar plantas», con
  el icono de escalera y texto. Las pestañas para cambiar de planta solo aparecen
  cuando hay varias. Gestionar plantas mantiene las migas «Viviendas / [vivienda] /
  Plantas» y un botón «Añadir planta» con escalera y «+».
- El enlace Inicio (Home en inglés) lleva a `/` en la navegación principal. La navegación a `/dwellings` se llama Viviendas o Dwellings. La pantalla de acceso
  conserva el nombre Hestia y la barra conserva los controles de idioma y cierre de sesión.
- Revisar ambas vistas en claro y oscuro, en español e inglés, con foco visible y con los
  estados de carga, error y vacío.

## Inicio

- El saludo usa la misma tipografía de encabezado y la tinta del modo activo que
  Documentos. En Hogar se lee oscuro sobre crema también con el sistema en oscuro.

## Documentos

- Documentos comparte las migas de pan, el encabezado y el scroll de página de
  Viviendas. El texto y las tarjetas usan la tinta, la superficie y el borde del modo
  activo. En Hogar conservan el contraste sobre crema aunque el sistema esté en oscuro.
- Cada archivo tiene una tarjeta plana, un icono de documento, su nombre y una etiqueta
  de formato legible. Descargar conserva texto e icono. En móvil la acción baja si falta
  espacio, y los nombres largos se leen sin desbordar.

## Reordenación de tarjetas

- Viviendas, Estancias y Documentos tienen un asa de puntos a la izquierda cuando hay varias tarjetas.
  La franja es estrecha, con el icono centrado en ambos ejes y un área de pulsación
  de al menos 44 × 44 px. El fondo al pasar el ratón es rectangular y vertical,
  sin sombra ni desbordar la franja. El centro vertical se mantiene con nombres largos.
  El botón no ocupa toda la altura. La línea divisoria mantiene los mismos
  márgenes de arriba y abajo en reposo y durante el arrastre.
  Solo el asa inicia el arrastre; pulsarla sin arrastrar no abre ningún menú.
  Los botones de la tarjeta y el scroll fuera del asa no cambian.
- Se puede ordenar en una columna o en cuadrícula. La preferencia pertenece a la cuenta
  en ese navegador; las estancias usan un orden independiente para cada planta. Esta
  persistencia es provisional; ver [limitación conocida](features/dwellings.md#known-issues).

## Navegación autenticada

- A partir de 48rem, la barra superior reúne Inicio, Viviendas y Documentos. Los tres
  enlaces muestran icono y texto, incluido Inicio (Home en inglés). No hay barra lateral ni
  una columna reservada para ella: el contenido ocupa el ancho disponible.
- Por debajo de 48rem, Inicio, Viviendas y Documentos aparecen abajo con iconos y
  etiquetas legibles. Se marca la sección activa también al entrar en sus vistas hijas.
  La barra superior móvil solo contiene el modo a la izquierda y el icono de perfil a
  la derecha. Una línea fina separa ambas barras del contenido.
- La barra inferior de Hogar es papel crema opaco, con línea cálida y sin sombra
  ni desenfoque. Solo Domótica usa cristal azul noche con desenfoque; si no se
  admite o se pide reducir transparencias, usa la superficie opaca. Las listas
  largas dejan aire entre la última tarjeta y la barra al llegar al final. Durante el scroll,
  las etiquetas y acciones de las tarjetas pasan detrás de la barra, nunca por encima.
- Viviendas y Estancias muestran primero la ruta de navegación. En Estancias incluye
  el acceso a Viviendas, el nombre de la vivienda y la planta cuando está seleccionada
  y hay varias. El último segmento identifica la vista actual.

## Selector de modo y menú de perfil

- El selector muestra Hogar, Economía, Suministros o Domótica, sin recortes en móvil, y su chevrón.
  En la barra de 56 px, el contorno mide 38 px de alto y el área táctil conserva 44 px.
  El menú marca la opción activa, permite navegar con flechas y devuelve el foco al botón.
  El icono de Perfil, etiquetado para lectores de pantalla, conserva el menú de idiomas
  y el cierre de sesión. El avatar personal es una mejora futura.
- El modo se conserva mientras esté abierto el shell autenticado, también al navegar
  entre sus pantallas. Las rutas de Economía restauran el modo al abrir un enlace o
  recargar. Los otros modos conservan el comportamiento en la misma URL. Cambiar a
  Economía desde una ficha mantiene la vivienda y abre sus gastos. Inicio muestra el
  resumen de Economía mientras el modo está activo.
- Hogar conserva sus tarjetas y su jerarquía. Suministros usa azul pizarra, titular
  monoespaciado y un trazo doble. Domótica usa azul noche, titular sans y acentos cian
  y violeta. La barra y la navegación reflejan la paleta activa. En Viviendas y
  Estancias, ambos muestran tras el encabezado el estado de
  la capa correspondiente, antes de las acciones existentes, sin representar datos
  ni controles de integraciones pendientes.
- Revisar la barra y el contenido a 320 y 390 px en los dos idiomas, con preferencia
  clara y oscura. Verificar los modos desde Estancias con una planta seleccionada,
  el nombre accesible de Inicio y el retorno de foco desde el menú de perfil.


## Ilustraciones en Estancias

Una futura ampliación de la ficha de estancia reserva el protagonismo visual a una ilustración cuidada,
como la cocina del boceto: líneas finas, colores cálidos y detalles propios del lugar.
No se añaden ilustraciones genéricas a las listas ni se presentan como planos reales.
La ficha inicial muestra el nombre y la planta, sin ilustración. La ampliación visual se revisará antes de implementarla.

## Economía

- **Intención.** Registro doméstico con la claridad de un panel de mercado y cifras fáciles de comparar.
- **Prioridad.** Inicio muestra el total facturado y el desglose por vivienda.
  Viviendas conserva el listado, el alta y el arrastre al cambiar de modo. La
  ficha de vivienda muestra sus gastos con las mismas tarjetas ordenables. El
  chevrón abre el historial de facturas y las acciones Editar y Borrar.
  Véase el [contrato de Economía](features/economy.md).
- **Recursos.** Fondo azul frío, texto azul tinta y azul intenso en las acciones.
  Ámbar para el total facturado y detalles pequeños. Suministros conserva su azul
  pizarra y su tipografía monoespaciada. Economía usa titulares y controles sans
  serif y cifras tabulares. Las tarjetas conservan el borde fino y el asa de
  Viviendas.
- **Ejemplo y criterio.** Desde Economía, abrir Viviendas, entrar en Casa y abrir
  un gasto. Fondo, bordes, texto, navegación, chevrón y botones deben conservar
  sus roles y su paleta. Revisar a 320 y 390 px en claro y oscuro.
  El borde de los controles y el foco deben contrastar con sus superficies.

| Rol | Claro | Oscuro |
| --- | --- | --- |
| Fondo de página y barra | `#EDF2FB` | `#141F35` |
| Tarjetas, campos y diálogos | `#FBFCFF` | `#202D47` |
| Texto principal | `#152342` | `#EDF2FF` |
| Borde de tarjeta | `#A9B7CF` | `#6E80A4` |
| Borde de control | `#6F81A1` | `#90A4C7` |
| Acción y foco | `#234A9C` | `#ACC6FF` |
| Texto sobre acción | `#FFFFFF` | `#142951` |
| Detalle e importe destacado | `#8A5700` | `#FFD480` |
| Fondo del total facturado | `#FFF0CC` | `#3F331E` |

### Referencia visual de Economía

![Boceto de Inicio, Viviendas y la ficha de Casa en modo Economía](assets/modes/economy-blue-amber.png)

El boceto usa datos de ejemplo y orienta la paleta, la jerarquía y las tarjetas.
Los controles y las rutas se rigen por este spec y el contrato de Economía.
