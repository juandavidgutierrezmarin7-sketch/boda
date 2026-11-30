# Nuestra boda: web de organización

Web con cuatro pestañas (Resumen, Tareas, Invitados, Mesas) que guarda los datos en Supabase y se publica gratis en GitHub Pages. No hay que instalar ni compilar nada: son archivos HTML, CSS y JavaScript.

- **Resumen**: cuenta atrás, contadores de tareas (hechas, delegadas, nos tocan, sin asignar, vencidas), «lo más urgente ahora» e invitados y mesas de un vistazo.
- **Tareas**: tablero (arrastras entre Pendiente, En curso y Hecho) y lista por áreas. Cada tarea tiene responsable (nosotros, delegada en alguien, sin asignar), suplente, teléfono, «¿avisado?», prioridad y fecha límite.
- **Invitados**: tabla editable en línea con todos los datos de tu Excel (menú, dieta, necesidad especial, preferencias de mesa, detalle personalizado…), filtros, importar pegando filas y exportar a CSV.
- **Mesas**: arrastras a cada invitado a su mesa (o tocas su nombre en el móvil). El reparto automático por grupo propone una distribución inicial. La lista de invitados y el resumen se actualizan solos.

Los cambios que haga una persona los ve la otra en unos segundos.

## Paso 1. Base de datos (Supabase)

1. Entra en tu proyecto de Supabase (el que ya tienes para esto, o crea uno nuevo).
2. Ve a **SQL Editor → New query**, pega **todo** el contenido de `sql/01_schema.sql` y pulsa **Run**. Debe terminar con «Success». Se puede ejecutar más de una vez sin problema, y no toca otras tablas.
   Después, en consultas nuevas, haz lo mismo con `sql/02_ampliar.sql` (campos de tu Excel: menú, necesidades, delegaciones, teléfonos…) y con `sql/03_gastos_bloques.sql` (bloques de tareas, notas de dieta y gastos). Los tres se pueden repetir sin riesgo y **no borran datos**.
3. Ve a **Authentication → Sign In / Providers → Email** y desactiva **Confirm email**. Así no dependes de que lleguen correos.
4. Copia tus claves: **Project Settings → API Keys**. Necesitas la **Project URL** y la clave **publishable** (empieza por `sb_publishable_`).

## Paso 2. Poner tus claves

Abre `js/config.js` y sustituye los dos textos `PEGA_AQUI...` por tu URL y tu clave publishable.

La URL y la clave publishable no son secretas: están hechas para ir en el navegador, y quien las vea no puede leer tus datos. La protección la ponen las reglas de seguridad de la base de datos (RLS) que crea el SQL. **Nunca pegues aquí la clave `secret` ni la `service_role`.**

## Paso 3. Probar en tu ordenador

Los módulos de JavaScript no funcionan si abres `index.html` con doble clic. Necesitas un servidor local. En la carpeta del proyecto:

```bash
npx serve .
```

Abre la dirección que te indique (normalmente `http://localhost:3000`).

1. Pulsa «No tengo cuenta: crear una», con tu correo y una contraseña de 8 o más caracteres.
2. Pulsa **Crear nuestra boda**.
3. Carga tu Excel: pulsa el engranaje ⚙, en «Importar desde un archivo» elige `boda-import.json` y confirma. Entran las mesas (con su tema y capitán), los invitados y las tareas de Misa, Delegaciones y Checklist. Después, igual, `boda-gastos.json`: entran las categorías de gasto con su previsto (y los pagos/cobros reales que hubiera en `Gastos_Boda.xlsx`, sin nombres de invitados). Cada archivo solo sustituye sus propios apartados.
4. Pulsa el engranaje ⚙ y copia el **código de invitación**. Tu pareja se registrará en la web, elegirá «Mi pareja ya la creó» y lo pegará.

## Si cambias tu Excel y quieres volver a importarlo

El archivo `boda-import.json` se genera a partir de las hojas Invitados, Mesas, Misa, Delegaciones y Checklist del libro `Organizacion_Boda.xlsx`. Si has seguido editando el Excel, súbeme la versión nueva y te devuelvo un `boda-import.json` actualizado. En ⚙ Ajustes marca «Borrar antes lo que haya» para sustituirlo todo. Una vez trabajes en la web, el Excel deja de ser la fuente: usa la copia de seguridad (JSON) de ⚙ Ajustes.

Cómo se ha traducido el Excel:
- **Convite** (Asist. convite): Sí, No y «No sé». Ocupa cubierto quien no ha dicho que no y no es del grupo «Trabajadores». Es la misma regla de tu columna «Cubierto».
- **Ceremonia**: Sí, No y «No sé».
- **Dieta/alergia**, **Notas dieta**, **Necesidad especial** y **Preferencias de mesa** son campos separados, como en el Excel.
- **Bloques de tareas**: Misa → Ceremonia; Delegaciones → Convite; las de Checklist se reparten por palabras (iglesia, arras… → Ceremonia; catering, música, mesas… → Convite; viaje → Viaje de novios; el resto → General). Se cambian desde la ficha de cada tarea.
- **Tareas**: lo que no tiene responsable en Misa y Delegaciones queda «Sin asignar»; lo que tiene nombre queda «Delegada». Checklist son tareas «Nosotros».
- **Fechas límite**: las he calculado a partir del plazo de cada tarea y la fecha de la boda («3+ meses antes» = 10 de enero de 2027, «1 semana antes» = 3 de abril…). Las tareas de Misa no llevan fecha. Cámbialas cuando quieras.

## En el móvil

- Abajo hay una barra de navegación con las cinco secciones. Los formularios se abren desde abajo.
- **Mesas**: el botón fijo «Mesa 0 · sin mesa» abre la lista de personas sin sitio. Toca a una persona, elige mesa y listo. Para quitar a alguien de una mesa, tócalo y elige «↩ Mesa 0». En el ordenador también puedes arrastrar.
- **Invitados**: tarjetas en el móvil; en el ordenador, tabla con todas las columnas del Excel (Nº y Nombre quedan fijos al desplazarte).
- **Tareas**: interruptor Ceremonia / Convite / Viaje de novios / General / Todo.
- **Gastos**: categorías con previsto editable, pagos (una fila por transferencia) y cobros de invitados (importe y método; se convierten a cubiertos con el precio del cubierto, 80 € por defecto, editable).

## Paso 4. Publicar (GitHub Pages)

1. En github.com crea un repositorio nuevo, por ejemplo `boda`.
2. Sube todos los archivos de esta carpeta: **Add file → Upload files**, arrastra y **Commit changes**.
3. **Settings → Pages**, en «Branch» elige `main` y `/ (root)`, y guarda.
4. En un par de minutos estará en `https://TU_USUARIO.github.io/boda/`.
5. En Supabase, **Authentication → URL Configuration**, pon esa dirección en **Site URL**.

## Paso 5. Cerrar la puerta (importante)

Cuando tú y tu pareja ya estéis dentro:

1. En Supabase, **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**.
2. Comprueba la seguridad desde una ventana de incógnito: intenta crear una cuenta con otro correo (antes de cerrar los registros). Debe decirte que la boda ya está creada y no mostrar ningún dato.

## Copia de seguridad

En el engranaje ⚙ hay «Descargar copia (JSON)». Guárdala de vez en cuando. En Invitados puedes además exportar a CSV para abrirlo en Excel.

## Antes de subir a GitHub (repositorio público)

`boda-import.json` y `boda-gastos.json` contienen nombres de invitados y cifras. **No los subas**: el repositorio es público. Crea un archivo `.gitignore` con estas dos líneas (ya incluido en este paquete) o simplemente no los arrastres al subir. Importar se hace una vez desde tu ordenador.

## Qué es público y qué no

- **Público** (está en GitHub): el código y la URL y clave publishable de Supabase.
- **Privado**: tareas, invitados, intolerancias, mesas y gastos. Solo los ven las dos personas que han entrado con su cuenta.

## Archivos

```
index.html            la página
css/styles.css        estilos
js/config.js          tus claves públicas de Supabase (lo único que hay que editar)
js/app.js             arranque, acceso y acciones
js/db.js              conexión con Supabase
js/logic.js           cálculos (urgencias, reparto, importación)
js/views/*.js         las cinco pestañas (resumen, tareas, invitados, mesas, gastos)
js/seed.js            tareas de ejemplo
js/importar.js        importar tu Excel convertido y copia de seguridad
sql/01_schema.sql     tablas, seguridad y cambios en vivo
sql/02_ampliar.sql    campos extra de tu Excel
sql/03_gastos_bloques.sql  bloques de tareas, notas de dieta y gastos
boda-import.json      tu Excel convertido (invitados, mesas, tareas)
boda-gastos.json      tus categorías de gasto (y pagos/cobros si los había)
convertir_excel.py    el conversor: `python3 convertir_excel.py Organizacion_Boda.xlsx` y `python3 convertir_excel.py Gastos_Boda.xlsx`
```
