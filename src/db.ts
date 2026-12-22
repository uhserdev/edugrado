// ─────────────────────────────────────────────────────────────
// db.ts — La "base de datos" de la app.
// Usamos Dexie, que guarda todo DENTRO del navegador (IndexedDB).
// Por eso la app funciona sin internet: los datos viven en el
// propio teléfono, tablet o PC.
// ─────────────────────────────────────────────────────────────
import Dexie, { type EntityTable, type Table } from 'dexie'

// 1) Describimos la forma de cada dato (TypeScript)
export interface Grupo {
  id: number
  nombre: string // ej. "3° B"
  // Etapa 28 (cierre de ciclo). Campos opcionales: los grupos viejos no los traen.
  archivado?: 0 | 1 // 1 = es de un ciclo que ya cerraste (solo consulta)
  ciclo?: string // "2025-2026": el ciclo al que perteneció (al archivarlo)
  siguienteId?: number // el grupo nuevo al que pasaron sus alumnos (ej. 3° B → 4° B)
}

// ¿El grupo es del ciclo actual? (los archivados no salen en Hoy, horario…)
export const esActivo = (g: Grupo) => !g.archivado

export interface Alumno {
  id: number
  grupoId: number // a qué grupo pertenece
  nombre: string
  anteriorId?: number // Etapa 28: el mismo alumno en el ciclo pasado (su registro viejo)
}

export type Estado = 'presente' | 'ausente' | 'tarde' | 'justificado'

export interface Asistencia {
  id: number
  alumnoId: number
  grupoId: number
  fecha: string // "2026-12-14" (texto, fácil de comparar)
  estado: Estado
}

// ── Agenda (Etapa 6) ──────────────────────────────────────────

// Una clase del horario semanal. "dia": 1 = lunes … 6 = sábado
export interface Clase {
  id: number
  dia: number
  inicio: string // "08:00"
  fin: string // "08:50"
  titulo: string // ej. "Matemáticas"
  grupoId?: number // opcional: une la clase con un grupo
  aula?: string
  color: string // ej. "#2563eb"
}

// Un recordatorio con fecha (y hora opcional)
export interface Recordatorio {
  id: number
  texto: string
  fecha: string // "2026-12-14"
  hora?: string // "10:30"
  hecho: 0 | 1 // 0/1 en vez de true/false: IndexedDB no indexa booleanos
  avisado?: boolean // ya mostramos la notificación
}

// Un PDF subido por el docente (su agenda personalizada)
export interface AgendaPdf {
  id: number
  nombre: string
  creada: string // fecha de creación
  paginas: number
  // El PDF original, guardado en el dispositivo. Etapa 20: puede faltar
  // un momento en un aparato nuevo, mientras se descarga de la nube.
  archivo?: Blob
  // Etapa 20: "versión" del archivo (la hora en que cambió). Viaja a la nube.
  archivoVer?: number
  // Etapa 20: campos que NUNCA suben (empiezan con _ ): solo este aparato.
  _tengo?: number // qué versión del archivo hay en ESTE dispositivo
  _subido?: number // qué versión sabemos que ya está en la nube
}

// Lo que dibujaste/escribiste en UNA página de un PDF.
// "json" es el lienzo de Fabric.js convertido a texto.
export interface Anotacion {
  agendaId: number
  pagina: number // empieza en 1
  json: string
}

// ── Calificaciones (Etapa 15) ─────────────────────────────────

// Cómo califica un grupo: escala, mínimo aprobatorio y redondeo
export type Redondeo = 'truncar1' | 'redondear1' | 'redondear0' | 'truncar0'

export interface ConfigCalif {
  grupoId: number // la clave es el propio grupo (1 configuración por grupo)
  escala: number // 10 o 100
  minimo: number // calificación mínima aprobatoria (ej. 6)
  redondeo: Redondeo // cómo se muestran los promedios
  minimoReportable: number // ej. 5: en boleta no se anota menos de 5 (0 = sin límite)
  retardo: number // cuánto vale un retardo en la asistencia: 1, 0.5 o 0
  margenRiesgo: number // "en riesgo" si está a menos de esto del mínimo (ej. 1)
}

// Un periodo de evaluación: trimestre, bimestre, parcial…
export interface Periodo {
  id: number
  grupoId: number
  nombre: string // "Trimestre 1"
  orden: number
  inicio?: string // "2026-08-31" (opcional, sirve para la asistencia)
  fin?: string
}

// Un criterio de evaluación con su porcentaje (peso)
export type TipoCriterio = 'actividades' | 'asistencia' | 'participacion'

export interface Criterio {
  id: number
  grupoId: number
  nombre: string // "Examen", "Tareas"…
  peso: number // porcentaje: todos juntos deben sumar 100
  tipo: TipoCriterio
  modo: 'promedio' | 'puntos' // promedio: cada actividad vale igual; puntos: se suman los puntos
  meta: number // solo participación: cuántas participaciones = 100 %
  color: string
  orden: number
}

// Una actividad calificable: un examen, una tarea, un proyecto…
export interface Actividad {
  id: number
  grupoId: number
  periodoId: number
  criterioId: number
  nombre: string
  fecha: string
  max: number // puntaje máximo (ej. 10 o 100)
  rubricaId?: number // Etapa 17: si tiene rúbrica, la nota se calcula con ella
}

// La calificación de UN alumno en UNA actividad.
// marca: 'NE' = no entregó (cuenta como 0), 'EX' = exento/justificado (no cuenta)
export interface Nota {
  id: number
  grupoId: number
  actividadId: number
  alumnoId: number
  valor?: number
  marca?: 'NE' | 'EX'
}

// Una participación (+1) o una llamada de atención (-1)
export interface Participacion {
  id: number
  grupoId: number
  periodoId: number
  alumnoId: number
  fecha: string
  valor: number // 1 o -1
}

// ── Rúbricas (Etapa 17) ───────────────────────────────────────

// Un nivel de desempeño: "Excelente" (4 puntos), "Bueno" (3)…
// El "id" es un texto corto que no cambia aunque renombres el nivel.
export interface NivelRubrica {
  id: string
  nombre: string
  puntos: number
}

// Un renglón de la rúbrica: qué se evalúa, cuánto pesa y
// qué significa cada nivel en ese aspecto (descripciones[nivelId]).
export interface CriterioRubrica {
  id: string
  nombre: string // "Contenido", "Claridad al exponer"…
  peso: number // porcentaje dentro de la rúbrica
  descripciones: Record<string, string>
}

// Una rúbrica completa. No pertenece a un grupo: la puedes usar en todos.
export interface Rubrica {
  id: number
  nombre: string
  descripcion: string
  niveles: NivelRubrica[] // columnas, de mejor a peor
  criterios: CriterioRubrica[] // renglones
  creada: string
}

// Cómo evaluaste a UN alumno en UNA actividad con rúbrica.
// elecciones: { criterioId: nivelId }
export interface EvalRubrica {
  id: number
  grupoId: number
  actividadId: number
  alumnoId: number
  rubricaId: number
  elecciones: Record<string, string>
  comentario: string
}

// ── Planeaciones (Etapa 22) ───────────────────────────────────

// Lo que planeas para UNA clase: qué tema, cómo la vas a dar
// (inicio, desarrollo y cierre), qué necesitas y cómo vas a evaluar.
// Se puede ligar a una clase del horario (claseId) o ser "suelta".
export interface Planeacion {
  id: number
  fecha: string // "2026-12-21"
  claseId?: number // la clase del horario (opcional)
  grupoId?: number
  materia: string // "Matemáticas"
  horaInicio?: string // "08:00" (se copia de la clase del horario)
  horaFin?: string
  tema: string
  aprendizaje: string // aprendizaje esperado, contenido o PDA del programa
  proposito: string
  actInicio: string // actividades de inicio
  actDesarrollo: string // … de desarrollo
  actCierre: string // … de cierre
  materiales: string
  evaluacion: string // cómo vas a evaluar (evidencias, instrumento)
  tarea: string
  observaciones: string // después de la clase: cómo te fue
  impartida: 0 | 1 // 1 = ya diste esta clase
}

// ── Avisos para padres (Etapa 23) ─────────────────────────────

// Un padre, madre o tutor de un alumno
export interface Tutor {
  nombre: string // "Laura Pérez"
  parentesco: string // "Mamá", "Papá", "Abuela", "Tutor"…
  telefono: string // como lo escribas: "55 1234 5678"
  correo: string
}

// Los datos de contacto de UN alumno (hasta 2 tutores).
// La llave es el propio alumno: cada alumno tiene una sola ficha.
export interface Contacto {
  alumnoId: number
  grupoId: number
  tutores: Tutor[]
}

// Cómo se mandó (o se entregó) un aviso
export type MedioAviso = 'whatsapp' | 'correo' | 'impreso' | 'copiado'

// Un aviso enviado: queda en el historial del alumno
export interface Aviso {
  id: number
  grupoId: number
  alumnoId: number
  fecha: string // "2026-12-21"
  hora: string // "08:15"
  tipo: string // la plantilla que se usó ("faltas", "junta"…)
  asunto: string
  texto: string // el mensaje tal como salió
  medio: MedioAviso
  para: string // a quién: "Laura Pérez (Mamá)"
}

// Una plantilla de aviso que escribiste tú (las de fábrica viven en el código)
export interface PlantillaAviso {
  id: number
  nombre: string
  asunto: string
  texto: string
}

// ── Diario de seguimiento (Etapa 29) ──────────────────────────

// Qué clase de anotación es
export type TipoDiario = 'logro' | 'conducta' | 'nota'

// Una anotación con fecha sobre UN alumno: "Ayudó a un compañero",
// "Llegó sin material por 3ª vez", "Dice que no ve bien el pizarrón"…
export interface EntradaDiario {
  id: number
  grupoId: number
  alumnoId: number
  fecha: string // "2026-12-21"
  tipo: TipoDiario
  texto: string
  enBoleta: 0 | 1 // 1 = sale en las observaciones de su boleta
}

// ── Calendario escolar (Etapa 33) ─────────────────────────────

// Qué clase de día (o días) sin clase es. "ciclo" es especial: marca el
// PRIMER y el ÚLTIMO día de clases; lo que quede fuera, es vacaciones.
export type TipoCalendario = 'ciclo' | 'vacaciones' | 'festivo' | 'cte' | 'descarga' | 'suspension' | 'otro'

// Uno o varios días seguidos: "Vacaciones de invierno", "Consejo Técnico"…
// Para un solo día, "inicio" y "fin" son la misma fecha.
export interface EventoCalendario {
  id: number
  tipo: TipoCalendario
  nombre: string
  inicio: string // "2026-12-21"
  fin: string // "2027-01-05" (incluido)
  sep?: 0 | 1 // 1 = vino del calendario oficial que precarga la app
}

// ── Portafolio de evidencias (Etapa 35) ───────────────────────

// Una foto de un trabajo de UN alumno: una maqueta, una hoja del
// cuaderno, un dibujo, un examen… con su título, fecha y comentario.
export interface Evidencia {
  id: number
  grupoId: number
  alumnoId: number
  fecha: string // "2026-12-21"
  titulo: string // "Maqueta del sistema solar"
  comentario: string // tu observación (opcional, puede ir vacío)
  actividadId?: number // la actividad de calificaciones (opcional)
  destacada: 0 | 1 // 1 = de las mejores (para juntas y para el PDF)
  // Foto chiquita (unos 15 KB) escrita como texto "data:image/jpeg;base64,…".
  // Viaja con el registro, así tus otros aparatos ven la galería al instante.
  miniatura: string
  ancho: number // tamaño de la foto completa, en pixeles
  alto: number
  // La foto completa (unos 300 KB). Se queda en ESTE aparato; a la nube
  // va aparte, a Supabase Storage (ver nube/fotos.ts).
  foto?: Blob
  _subida?: 0 | 1 // 1 = la foto completa ya está en la nube (solo este aparato)
}

// ── Nube (Etapa 18) ───────────────────────────────────────────

// Un registro que borraste y que todavía hay que avisar a la nube.
// "clave" es la llave del registro escrita como texto (ej. "15").
export interface Borrado {
  tabla: string
  clave: string
  mod: number // cuándo lo borraste (milisegundos)
}

// 2) Creamos la base de datos con sus "tablas"
export const db = new Dexie('EduGradoDB') as Dexie & {
  grupos: EntityTable<Grupo, 'id'>
  alumnos: EntityTable<Alumno, 'id'>
  asistencias: EntityTable<Asistencia, 'id'>
  clases: EntityTable<Clase, 'id'>
  recordatorios: EntityTable<Recordatorio, 'id'>
  agendas: EntityTable<AgendaPdf, 'id'>
  // Clave compuesta: [agendaId, pagina] identifica cada página
  anotaciones: Table<Anotacion, [number, number]>
  configCalif: EntityTable<ConfigCalif, 'grupoId'>
  periodos: EntityTable<Periodo, 'id'>
  criterios: EntityTable<Criterio, 'id'>
  actividades: EntityTable<Actividad, 'id'>
  notas: EntityTable<Nota, 'id'>
  participaciones: EntityTable<Participacion, 'id'>
  rubricas: EntityTable<Rubrica, 'id'>
  evalRubricas: EntityTable<EvalRubrica, 'id'>
  borrados: Table<Borrado, [string, string]>
  planeaciones: EntityTable<Planeacion, 'id'>
  contactos: EntityTable<Contacto, 'alumnoId'>
  avisos: EntityTable<Aviso, 'id'>
  plantillasAviso: EntityTable<PlantillaAviso, 'id'>
  diario: EntityTable<EntradaDiario, 'id'>
  calendario: EntityTable<EventoCalendario, 'id'>
  evidencias: EntityTable<Evidencia, 'id'>
}

// 3) Indicamos qué campos se pueden buscar rápido.
//    "++id" = número que se genera solo.
//    "[alumnoId+fecha]" = búsqueda por alumno Y fecha a la vez.
db.version(1).stores({
  grupos: '++id, nombre',
  alumnos: '++id, grupoId, nombre',
  asistencias: '++id, grupoId, fecha, [alumnoId+fecha]',
})

// Versión 2 (Etapa 6): agregamos las tablas de la agenda.
// Dexie actualiza la base de datos sola, SIN borrar lo que ya tenías.
// Regla de oro: nunca modifiques una versión vieja; agrega una nueva.
db.version(2).stores({
  clases: '++id, dia',
  recordatorios: '++id, fecha, hecho',
  agendas: '++id, nombre',
  anotaciones: '[agendaId+pagina], agendaId',
})

// Versión 3 (Etapa 15): calificaciones. Solo agregamos tablas nuevas,
// así que lo que ya tenías (grupos, asistencias, agenda) no se toca.
db.version(3).stores({
  configCalif: 'grupoId',
  periodos: '++id, grupoId',
  criterios: '++id, grupoId',
  actividades: '++id, grupoId, periodoId, criterioId',
  notas: '++id, grupoId, actividadId, [actividadId+alumnoId], alumnoId',
  participaciones: '++id, grupoId, periodoId, alumnoId',
})

// Versión 4 (Etapa 17): rúbricas. "rubricaId" en actividades no necesita
// índice (no buscamos por él), así que la tabla de actividades no cambia.
db.version(4).stores({
  rubricas: '++id, nombre',
  evalRubricas: '++id, grupoId, actividadId, alumnoId, rubricaId, [actividadId+alumnoId]',
})

// Versión 5 (Etapa 18): la "lista de borrados" para la sincronización.
// Las demás tablas no cambian: los campos nuevos _mod y _pend no llevan índice.
db.version(5).stores({
  borrados: '[tabla+clave]',
})

// Versión 6 (Etapa 20): los PDF de la agenda ahora también viajan a la nube.
// No cambian las tablas, pero hay que arreglar los datos que ya tenías:
//   • Los ids viejos (1, 2, 3…) chocarían con los de tu otro aparato,
//     así que a cada agenda le damos un id nuevo (y a sus anotaciones).
//   • Marcamos todo como "pendiente de subir" (_pend = 1).
// "upgrade" corre UNA sola vez por dispositivo, al abrir la app nueva.
db.version(6)
  .stores({})
  .upgrade(async (tx) => {
    const agendas = tx.table('agendas')
    const anotaciones = tx.table('anotaciones')
    const ahora = Date.now()
    const base = ahora * 1000 + Math.floor(Math.random() * 500) // como nuevoId()
    const lista: AgendaPdf[] = await agendas.toArray()
    for (const [i, a] of lista.entries()) {
      const id = base + i
      const notas: Anotacion[] = await anotaciones.where('agendaId').equals(a.id).toArray()
      await anotaciones.where('agendaId').equals(a.id).delete()
      await agendas.delete(a.id)
      await agendas.add({ ...a, id, archivoVer: ahora, _tengo: ahora, _mod: ahora, _pend: 1 })
      await anotaciones.bulkAdd(notas.map((n) => ({ ...n, agendaId: id, _mod: ahora, _pend: 1 })))
    }
  })

// Versión 7 (Etapa 22): planeaciones de clase. Solo una tabla nueva.
// Buscamos por fecha (la semana) y por grupo.
db.version(7).stores({
  planeaciones: '++id, fecha, grupoId',
})

// Versión 8 (Etapa 23): avisos para padres. Tres tablas nuevas:
//   • contactos: los tutores de cada alumno (llave = alumnoId)
//   • avisos: el historial de lo que mandaste
//   • plantillasAviso: tus plantillas propias
db.version(8).stores({
  contactos: 'alumnoId, grupoId',
  avisos: '++id, grupoId, alumnoId, fecha',
  plantillasAviso: '++id',
})

// Versión 9 (Etapa 29): el diario de seguimiento por alumno.
// (La etapa 27, respaldo, y la 28, cierre de ciclo, no necesitaron versión
// nueva: los campos nuevos de grupos y alumnos no llevan índice.)
db.version(9).stores({
  diario: '++id, alumnoId, grupoId, fecha',
})

// Versión 10 (Etapa 33): el calendario escolar (días sin clase).
// Buscamos por fecha de inicio (para ordenar y ver lo que viene).
db.version(10).stores({
  calendario: '++id, inicio',
})

// Versión 11 (Etapa 35): el portafolio de evidencias (fotos de trabajos).
// Buscamos por alumno (su portafolio), por grupo y por fecha.
// (La etapa 34, compartir el calendario, no cambió la base de datos.)
db.version(11).stores({
  evidencias: '++id, alumnoId, grupoId, fecha',
})

// Fecha de hoy en formato AAAA-MM-DD (hora local)
export function hoy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

// Hora actual en formato "HH:MM"
export function horaActual(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
