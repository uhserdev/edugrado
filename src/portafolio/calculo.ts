// ─────────────────────────────────────────────────────────────
// portafolio/calculo.ts — Cuentas del portafolio de evidencias
// (etapa 35). Funciones puras: reciben listas y devuelven listas,
// sin tocar la base de datos ni la pantalla (fáciles de probar).
// ─────────────────────────────────────────────────────────────
import type { Alumno, Evidencia } from '../db'

// La más nueva primero (y, el mismo día, la última que agregaste)
export const masNuevaPrimero = (a: Evidencia, b: Evidencia) => b.fecha.localeCompare(a.fecha) || b.id - a.id

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "2026-12" → "diciembre 2026"
export const nombreMes = (fecha: string) => `${MESES[Number(fecha.slice(5, 7)) - 1]} ${fecha.slice(0, 4)}`

// Separa por mes, para la galería: [["diciembre 2026", [...]], ["noviembre 2026", [...]]]
export function porMes(evidencias: Evidencia[]): [string, Evidencia[]][] {
  const grupos = new Map<string, Evidencia[]>()
  for (const e of [...evidencias].sort(masNuevaPrimero)) {
    const mes = e.fecha.slice(0, 7)
    grupos.set(mes, [...(grupos.get(mes) ?? []), e])
  }
  return [...grupos].map(([mes, lista]) => [nombreMes(mes), lista])
}

// Cuántas evidencias tiene cada alumno (para la lista del grupo)
export function cuentaPorAlumno(evidencias: Evidencia[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const e of evidencias) m.set(e.alumnoId, (m.get(e.alumnoId) ?? 0) + 1)
  return m
}

// ¿Esta evidencia es "de" ese trabajo? Por actividad (si la elegiste) o
// por título (sin importar mayúsculas ni espacios de más).
const mismoTitulo = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
export function esDelTrabajo(e: Evidencia, trabajo: { actividadId?: number; titulo: string }): boolean {
  if (trabajo.actividadId != null) return e.actividadId === trabajo.actividadId
  return mismoTitulo(e.titulo, trabajo.titulo)
}

// Para "fotos de todo el grupo": quiénes ya tienen foto de ese trabajo
export function yaTienen(evidencias: Evidencia[], trabajo: { actividadId?: number; titulo: string }): Set<number> {
  return new Set(evidencias.filter((e) => esDelTrabajo(e, trabajo)).map((e) => e.alumnoId))
}

// Alumnos con pocas evidencias (los que menos tienen, primero).
// Sirve para no olvidar a nadie: "a estos 4 no les has tomado fotos".
export function conMenos(alumnos: Alumno[], cuenta: Map<number, number>, limite = 0): Alumno[] {
  return alumnos
    .filter((a) => (cuenta.get(a.id) ?? 0) <= limite)
    .sort((a, b) => (cuenta.get(a.id) ?? 0) - (cuenta.get(b.id) ?? 0) || a.nombre.localeCompare(b.nombre))
}

// Títulos que ya usaste en el grupo (para sugerirlos al escribir)
export function titulosUsados(evidencias: Evidencia[]): string[] {
  const vistos = new Map<string, string>()
  for (const e of [...evidencias].sort(masNuevaPrimero)) {
    const llave = e.titulo.trim().toLowerCase()
    if (llave && !vistos.has(llave)) vistos.set(llave, e.titulo.trim())
  }
  return [...vistos.values()].slice(0, 30)
}

// Nombre de archivo para descargar una foto: "Ana López - Maqueta - 2026-12-21.jpg"
export function nombreFoto(alumno: string, e: Pick<Evidencia, 'titulo' | 'fecha'>): string {
  return `${alumno} - ${e.titulo || 'Evidencia'} - ${e.fecha}.jpg`
}
