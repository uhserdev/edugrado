# EduGrado — tu primera PWA para docentes

App para pasar lista que funciona **sin internet** y se puede **instalar** en teléfono, tablet o PC.
Hecha con React + Vite + TypeScript, Tailwind (estilos), Dexie (datos guardados en el dispositivo) y vite-plugin-pwa (instalable/offline).

---

## Etapa 1 · Preparar tu computadora (una sola vez)

1. **Node.js** (el motor que ejecuta las herramientas): descarga la versión **LTS** en <https://nodejs.org> e instálala con "Siguiente, siguiente".
2. **VS Code** (el editor de código): <https://code.visualstudio.com>.
3. **Git** (guarda el historial de tu código y lo sube a internet): <https://git-scm.com>.
   En Mac también puedes escribir `xcode-select --install` en la Terminal.

Comprueba que todo quedó bien. Abre una **terminal** (Windows: "PowerShell"; Mac: "Terminal") y escribe:

```
node -v
npm -v
git --version
```

Si cada línea responde con un número de versión, ¡listo!

---

## Etapa 2 · Abrir el proyecto y verlo funcionando

1. Descomprime `edugrado.zip` en una carpeta fácil, por ejemplo `Documentos/edugrado`.
2. En VS Code: **Archivo → Abrir carpeta…** y elige esa carpeta.
3. Abre la terminal integrada: menú **Terminal → Nueva terminal**.
4. Instala las piezas (solo la primera vez; tarda 1–2 minutos):
   ```
   npm install
   ```
5. Arranca la app en modo desarrollo:
   ```
   npm run dev
   ```
6. Abre en el navegador la dirección que aparece (normalmente <http://localhost:5173>).

Cada vez que guardes un archivo, la página se actualiza sola. Para detenerla: `Ctrl + C` en la terminal.

> **Así se creó desde cero** (no necesitas repetirlo, es para que sepas):
> ```
> npm create vite@latest edugrado -- --template react-ts
> cd edugrado
> npm install dexie dexie-react-hooks
> npm install -D tailwindcss @tailwindcss/vite vite-plugin-pwa
> ```

---

## Etapa 3 · Entender el código (el mapa)

```
edugrado/
├─ index.html              ← la página base (casi no se toca)
├─ vite.config.ts          ← configuración: React, Tailwind y PWA (nombre, colores, iconos)
├─ public/                 ← iconos de la app
└─ src/
   ├─ main.tsx             ← punto de arranque: "pinta" <App /> en la página
   ├─ index.css            ← activa Tailwind
   ├─ db.ts                ← ★ la base de datos: grupos, alumnos, asistencias
   ├─ App.tsx              ← decide qué pantalla se ve
   └─ pantallas/
      ├─ Grupos.tsx        ← crear y listar grupos
      ├─ Alumnos.tsx       ← agregar alumnos (o pegar una lista de Excel)
      └─ PasarLista.tsx    ← ★ pasar lista con un toque
```

Tres ideas clave:

- **Componente**: una función que devuelve "HTML" (JSX). Cada pantalla es un componente.
- **Estado** (`useState`): una variable que, al cambiar, redibuja la pantalla. Ej.: lo que escribes en un campo.
- **Consulta en vivo** (`useLiveQuery`): lee de la base de datos y se actualiza sola cuando los datos cambian. Por eso al tocar un alumno el color cambia al instante.

Lee los comentarios de `db.ts` y `PasarLista.tsx`: explican cada parte.

**Ejercicio**: en `PasarLista.tsx` añade un cuarto estado, `'justificado'`. Pistas: agrégalo al tipo `Estado` en `db.ts`, al objeto `siguiente` y al objeto `estilo`. TypeScript te marcará en rojo lo que falte.

---

## Etapa 4 · Probarla como app instalable

La parte "PWA" solo se activa en la versión final, no en `npm run dev`:

```
npm run build
npm run preview
```

Abre <http://localhost:4173>. En Chrome/Edge aparece un icono de **instalar** en la barra de direcciones.
Prueba offline: en Chrome, F12 → pestaña **Application → Service workers → Offline**, y recarga. Sigue funcionando.

> ⚠️ Los datos se guardan **en cada dispositivo por separado**. El teléfono y la PC no comparten datos todavía; eso se resuelve más adelante con Supabase (sincronización en la nube).

---

## Etapa 5 · Publicarla en internet (gratis)

1. Crea una cuenta en <https://github.com> y un repositorio nuevo llamado `edugrado`.
2. En la terminal de VS Code (dentro de la carpeta del proyecto):
   ```
   git init
   git add .
   git commit -m "Primera versión de EduGrado"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/edugrado.git
   git push -u origin main
   ```
3. Entra a <https://vercel.com>, inicia sesión con GitHub, **Add New → Project**, elige `edugrado` y pulsa **Deploy** (detecta Vite solo).
4. Te da un enlace `https://edugrado-xxxx.vercel.app`. Ábrelo en tu teléfono → menú del navegador → **"Agregar a pantalla de inicio"** / **"Instalar app"**.

Cada vez que hagas `git push`, Vercel publica la versión nueva automáticamente.

---

## Próximos pasos

- Agenda semanal (horario de clases).
- Calificaciones por actividad y promedio.
- Reportes de asistencia por mes (exportar a Excel/PDF).
- Copia de seguridad / sincronización entre dispositivos con Supabase + inicio de sesión.
