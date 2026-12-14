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
}

export interface Alumno {
  id: number
  grupoId: number // a qué grupo pertenece
  nombre: string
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
  archivo: Blob // el PDF original, guardado en el dispositivo
}

// Lo que dibujaste/escribiste en UNA página de un PDF.
// "json" es el lienzo de Fabric.js convertido a texto.
export interface Anotacion {
  agendaId: number
  pagina: number // empieza en 1
  json: string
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
