# EduGrado

App para docentes (PWA). Abre en un panel **🏠 Hoy** con tus clases del día, los grupos a los que te falta pasar lista, tus recordatorios de la semana y los alumnos que necesitan atención. Incluye: grupos, alumnos, pase de lista, agenda (horario, recordatorios y agenda PDF editable con lápiz, texto, sellos y exportación) y calificaciones (criterios con porcentajes, promedios por periodo y final, participación, alertas de alumnos en riesgo y exportación a Excel), boletas en PDF y reportes de asistencia (por mes, periodo o fechas, con alertas de faltas y exportación a Excel/PDF) y rúbricas de evaluación (biblioteca con plantillas, evaluación por niveles que calcula la nota sola y PDF) y planeaciones de clase (por semana, ligadas al horario: tema, propósito, inicio/desarrollo/cierre, materiales y evaluación; se ven en el panel Hoy, se duplican y se descargan en PDF) y avisos para padres (contactos de tutores, plantillas para faltas, calificaciones bajas, tareas, citatorios o felicitaciones que se rellenan solas con los datos de cada alumno; se mandan por WhatsApp o correo, o se imprimen en PDF con talón de enterado, y quedan en un historial). Rúbricas, plantillas de avisos y planeaciones se **comparten con otros docentes** con un archivo o un código para pegar en el chat (📦 Compartir; nunca viajan alumnos ni calificaciones). Con una cuenta (Supabase) tus datos, incluidas las agendas PDF, se respaldan y se sincronizan entre teléfono, tablet y PC. Con la cuenta también puedes recibir **notificaciones aunque la app esté cerrada** (recordatorios a su hora, aviso antes de cada clase y un resumen del día; requiere publicar la función `avisar` en Supabase, docs/PASOS.md etapa 24). También te avisa si una clase ya empezó y **te falta pasar lista** (etapa 26). Atajos: **📋 Copiar semana** de planeaciones y **✉️ Avisar a sus papás** desde la ficha del alumno o desde el panel Hoy (tarjeta *Faltaron hoy*). **📓 Diario de seguimiento** por alumno (logros, conducta y notas con fecha, que salen en su boleta y en un aviso a sus papás), **💾 respaldo** de todos tus datos en un archivo `.json` (con o sin cuenta) y **🎓 cierre de ciclo escolar** (archiva el ciclo con todo su historial y pasa los grupos al siguiente grado). Cuando publicas una versión nueva, la app avisa "Actualizar ahora". **Inicio de sesión** con correo y contraseña, código por correo, Google o Microsoft, verificación en dos pasos con app de autenticación y recuperación de cuenta (etapa 30), con un **diseño propio** de cuaderno: menú lateral en computadora y pestañas abajo en el teléfono (etapa 31). **🗓️ Calendario escolar** con los días sin clase (precarga el calendario SEP 2026-2027) que respetan Hoy, Pasar lista, los reportes, las planeaciones y las notificaciones (etapa 33). Funciona sin internet y se instala en teléfono, tablet o PC. Se publica en internet con Vercel (docs/PASOS.md, etapa 19).

## Requisitos

- Node.js LTS
- Git y una cuenta de GitHub (para publicar)
- Para publicar: una cuenta de Vercel (gratis, plan Hobby)
- Opcional: un proyecto de Supabase y el archivo `.env.local` (ver `.env.example` y docs/PASOS.md, etapa 18)

## Uso

```
npm install       # instalar dependencias (solo la primera vez)
npm run dev       # abrir en modo desarrollo → http://localhost:5173
npm run build     # generar la versión final en dist/
npm run preview   # probar la versión final (instalable/offline) → http://localhost:4173
```

## Documentación

- [docs/PASOS.md](docs/PASOS.md): cómo se creó el proyecto, paso a paso.
- [docs/COMANDOS.md](docs/COMANDOS.md): qué hace cada comando que usamos.
- [docs/CODIGO.md](docs/CODIGO.md): mapa de archivos y cómo funciona el código.
