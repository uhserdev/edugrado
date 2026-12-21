// ─────────────────────────────────────────────────────────────
// diario/datos.ts — Guardar y leer el diario (etapa 29).
// La tabla "diario" está en TABLAS_SINC (nube/registro.ts): con
// cuenta, tus anotaciones viajan solas a tus otros aparatos.
// ─────────────────────────────────────────────────────────────
import { db, type EntradaDiario, type TipoDiario } from '../db'

export type EntradaNueva = Omit<EntradaDiario, 'id'>

// Agrega la misma anotación a uno o varios alumnos (ej. "No trajo material" a 3)
export async function agregarEntradas(alumnos: { id: number; grupoId: number }[], e: Omit<EntradaNueva, 'alumnoId' | 'grupoId'>) {
  const texto = e.texto.trim()
  if (!texto || alumnos.length === 0) return
  await db.diario.bulkAdd(alumnos.map((a) => ({ ...e, texto, alumnoId: a.id, grupoId: a.grupoId }) as EntradaDiario))
}

export const cambiarEntrada = (id: number, c: Partial<Pick<EntradaDiario, 'texto' | 'tipo' | 'fecha' | 'enBoleta'>>) =>
  db.diario.update(id, c)

export const borrarEntrada = (id: number) => db.diario.delete(id)

// Lo que guarda el formulario rápido entre una anotación y otra
export interface Borrador {
  tipo: TipoDiario
  texto: string
  fecha: string
  enBoleta: boolean
}
