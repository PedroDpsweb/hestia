# Glossary

_Date: 2026-12-08_
_Status: requires author review_

El vocabulario de Hestia recoge los términos de negocio en español y sus nombres en el
código y la base de datos. El [contrato propuesto para el CRUD](../../frontend/specs/features/dwellings.md)
permite varias viviendas de un solo propietario, con un árbol de espacios por vivienda.

## Places

| Spanish term | Code identifier | Database | Meaning |
|---|---|---|---|
| Espacio | `Space` | table `spaces` | Any place Hestia manages. Spaces form a tree: each space except the root has a parent. |
| Vivienda | `Dwelling` | `spaces.kind = 'dwelling'` | La raíz de un árbol de espacios del propietario. |
| Planta (nivel interior de la vivienda) | `Floor` | `spaces.kind = 'floor'` | Nivel que agrupa las estancias de una vivienda en v1. No representa una planta física compartida del edificio. |
| Estancia | `Room` | `spaces.kind = 'room'` | A room of a floor. |
| Referencia catastral | `cadastralReference` | `spaces.cadastral_reference` | The official cadastral identifier of a dwelling. |
| Superficie | `areaSquareMeters` | `spaces.area_square_meters` | Surface in square metres. |

En v1, la jerarquía es Vivienda → Nivel interior → Estancia. Una vivienda se puede
gestionar sin dar de alta el edificio. La interfaz llama «Plantas» a esos niveles.

## The floor plan

| Spanish term | Code identifier | Database | Meaning |
|---|---|---|---|
| Plano | `FloorPlan` | table `floor_plans` | The drawing of a space, taken from a source document, on which elements are placed. |
| Nota simple | `landRegistryNote` | `floor_plans.source_kind = 'land_registry_note'` | Land registry extract describing the property. |
| Ficha catastral | `cadastralRecord` | `floor_plans.source_kind = 'cadastral_record'` | The cadastre's record of the property, with its plan. |
| Posición en el plano | `positionX`, `positionY` | `elements.position_x`, `elements.position_y` | Where an element sits on a plan, as fractions (0–1) of the plan's width and height [INFERRED — confirm]. |

The source file of a floor plan is a document attached to the plan's space
[INFERRED — confirm].

## Elements

| Spanish term | Code identifier | Database | Meaning |
|---|---|---|---|
| Elemento | `Element` | table `elements` | A physical item of a space, optionally placed on a floor plan. |
| Punto de luz | `LightPoint` | `elements.kind = 'light_point'` | A light fitting. Its bulb data lives in the element's attributes. |
| Bombilla | `Bulb` | `elements.attributes` | The bulb of a light point: type, socket, wattage, colour temperature [INFERRED — confirm]. |
| Punto de agua | `WaterPoint` | `elements.kind = 'water_point'` | A tap, shower or other water outlet. |
| Llave de paso | `ShutoffValve` | `elements.kind = 'shutoff_valve'` | A valve that cuts a supply (water, gas). |
| Electrodoméstico | `Appliance` | `elements.kind = 'appliance'` | A household appliance. |
| Atributos | `attributes` | `elements.attributes` (JSON object) | The type-specific data of an element. |

## Money and contracts

| Spanish term | Code identifier | Database | Meaning |
|---|---|---|---|
| Gasto (Economía) | `ExpenseGroup` | `expense_groups` | Concepto con nombre libre que reúne las facturas históricas de una vivienda. |
| Factura | `Invoice` | `invoices` | PDF original de un gasto, con proveedor, fecha, período e importe opcionales. |
| Gasto | `Expense` | table `expenses` | An amount a space costs for a period. May belong to a contract. |
| Impuesto | `tax` | `expenses.kind = 'tax'` | A tax on the property, such as the IBI (Impuesto sobre Bienes Inmuebles). |
| Cuota | `fee` | `expenses.kind = 'fee'` | A recurring fee, such as the homeowners' association fee [INFERRED — confirm]. |
| Suministro | `utility` | `expenses.kind = 'utility'` | A utility bill: electricity, gas, water, internet. |
| Prima de seguro | `insurancePremium` | `expenses.kind = 'insurance_premium'` | What an insurance policy costs for its period. |
| Periodo | `periodStart`, `periodEnd` | `expenses.period_start`, `expenses.period_end` | The dates an expense covers. |
| Contrato | `Contract` | table `contracts` | An insurance or utility agreement of a space. |
| Proveedor | `provider` | `contracts.provider` | The company on the other side of a contract. |
| Renovación | `renewsOn`, `isAutoRenewal` | `contracts.renews_on`, `contracts.is_auto_renewal` | When a contract renews, and whether it does so on its own. |

Amounts are in euros unless an expense says otherwise [INFERRED — confirm].

## Records and people

| Spanish term | Code identifier | Database | Meaning |
|---|---|---|---|
| Documento | `Document` | table `documents`, bucket `documents` | A stored file attached to exactly one space, element, contract or expense [INFERRED — confirm]. |
| Indicador | `Kpi` | — | A figure computed over the records, such as yearly cost per space. |
| Propietario | `Owner` | `user_id` (Supabase Auth user) | The only person who sees and changes a space and everything in it. |

## Future concepts (out of v1)

| Spanish term | Code identifier | Meaning |
|---|---|---|
| Edificio | `Building` | Inmueble que contiene plantas físicas y puede albergar varias viviendas. |
| Planta física del edificio | Por definir | Nivel del edificio que pueden compartir varias viviendas. Una vivienda puede ocupar varias plantas físicas. |
| Municipio | `Town` | A space above buildings. |
| Reforma | `Renovation` | Planned or finished work on a space, with its costs. |
| Acceso compartido | `Membership` | Another person's access to a space the owner shares. |
| Automatización | `Automation` | Rules that act on a space's elements or records. |
