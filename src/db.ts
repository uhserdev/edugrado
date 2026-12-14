// ─────────────────────────────────────────────────────────────
// db.ts — La "base de datos" de la app.
// Usamos Dexie, que guarda todo DENTRO del navegador (IndexedDB).
// Por eso la app funciona sin internet: los datos viven en el
// propio teléfono, tablet o PC.
// ─────────────────────────────────────────────────────────────
import Dexie, { type EntityTable } from 'dexie'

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

// 2) Creamos la base de datos con sus "tablas"
export const db = new Dexie('EduGradoDB') as Dexie & {
  grupos: EntityTable<Grupo, 'id'>
  alumnos: EntityTable<Alumno, 'id'>
  asistencias: EntityTable<Asistencia, 'id'>
}

// 3) Indicamos qué campos se pueden buscar rápido.
//    "++id" = número que se genera solo.
//    "[alumnoId+fecha]" = búsqueda por alumno Y fecha a la vez.
db.version(1).stores({
  grupos: '++id, nombre',
  alumnos: '++id, grupoId, nombre',
  asistencias: '++id, grupoId, fecha, [alumnoId+fecha]',
})

// Fecha de hoy en formato AAAA-MM-DD (hora local)
export function hoy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}
