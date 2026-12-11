# Acceso de prueba de Navi

_Date: 2026-12-11_
_Status: requires author review_

`/sign-in?trial=navi` ofrece acceso con contraseña para la cuenta de
ensayo `Navi`. Se usa el login normal de Supabase Auth porque la prueba
necesita una identidad, sesión y JWT propios para las políticas RLS. HTTP
Basic protegería una página ante el navegador y, por sí solo, no
crearía esa identidad en Hestia.

El nombre de inicio `navi` corresponde a `navi@hestia.invalid`. El
administrador reserva ese identificador para una cuenta nueva,
confirmada y con `user_metadata.full_name` igual a `Navi`. Aprovisiona
la cuenta desde Supabase Auth y entrega una contraseña fuerte y única
por el canal seguro del equipo. La página no registra usuarios. El
operador comprueba que el registro público está desactivado y que el
proyecto autorizado ya admite login por contraseña. Si no lo admite,
la prueba alojada se detiene. El cambio no modifica los ajustes de
Auth, las redirecciones de Google ni RLS.

El formulario usa `signInWithPassword` y la sesión normal de Hestia.
Tras el éxito abre Viviendas. La escritura usa el flujo habitual de
Viviendas y la política del dueño; la cuenta de ensayo solo utiliza
datos ficticios. El identificador público `trial=navi` selecciona el
formulario. Supabase valida la contraseña y RLS aplica el aislamiento. La cuenta
no necesita ningún permiso especial ni un ámbito de la Edge Function.
La credencial no se guarda en el estado ni en un campo serializable de
la acción. El fallo presenta un mensaje genérico.

## Prueba

Con dos usuarios y un entorno Supabase desechable, abrir
`/sign-in?trial=navi`. Una contraseña incorrecta debe dejar la sesión
cerrada. Con la contraseña correcta, crear una vivienda ficticia desde
la lista normal, recargar y verificar que sigue visible con el perfil
Navi. Con la sesión de Navi, comprobar que una vivienda del otro dueño
no se puede leer, editar ni borrar. El otro dueño debe poder leerla
sin cambios. Usar OAuth de Google desde la página normal sigue
delegando en el mismo proveedor y redirect.

Para una URL alojada después de la aprobación, el operador
aprovisiona la cuenta de prueba en el entorno autorizado con
[la API administrativa de Supabase Auth](https://supabase.com/docs/reference/javascript/auth-admin-createuser)
o una herramienta administrativa equivalente, y publica
solo el frontend revisado. Pedro abre el enlace anterior en una
ventana privada y entra con la credencial recibida por el canal seguro.
La prueba de importación por Edge Function queda fuera de este flujo.
