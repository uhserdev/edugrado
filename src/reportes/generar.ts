// ─────────────────────────────────────────────────────────────
// generar.ts — Un solo lugar para "pedir" boletas desde cualquier
// pantalla. Usa import() diferido: pdf-lib y el diseño de la boleta
// se descargan solo la primera vez que alguien pide un PDF, así la
// app abre más rápido.
// ─────────────────────────────────────────────────────────────
import { db, type Alumno } from '../db'
import { paraBoleta } from '../diario/calculo'
import type { CalifListo } from '../calificaciones/datos'
import { entregarArchivo } from '../archivos'
import { leerEncabezado } from './encabezado'

export async function descargarBoletas(
  calif: CalifListo,
  alumnos: Alumno[],
  opciones: { conDesglose: boolean; observaciones?: Map<number, string> },
) {
  if (!calif.grupo || alumnos.length === 0) return
  const { crearBoletas } = await import('./boleta')
  // Etapa 29: lo del diario marcado "🧾 en boleta" va en sus observaciones
  const diario = paraBoleta(await db.diario.where('alumnoId').anyOf(alumnos.map((a) => a.id)).toArray())
  const blob = await crearBoletas(alumnos, {
    grupo: calif.grupo,
    datos: calif.datos,
    resultados: calif.resultados,
    encabezado: leerEncabezado(),
    diario,
    ...opciones,
  })
  const nombre =
    alumnos.length === 1 ? `Boleta ${alumnos[0].nombre}` : `Boletas ${calif.grupo.nombre}`
  await entregarArchivo(blob, `${nombre}.pdf`)
}

// Observaciones escritas por el docente (una por alumno), por grupo
const claveObs = (grupoId: number) => `edugrado.observaciones.${grupoId}`

export function leerObservaciones(grupoId: number): Record<number, string> {
  try {
    return JSON.parse(localStorage.getItem(claveObs(grupoId)) ?? '{}')
  } catch {
    return {}
  }
}

export function guardarObservaciones(grupoId: number, obs: Record<number, string>) {
  localStorage.setItem(claveObs(grupoId), JSON.stringify(obs))
}

export function mapaObservaciones(grupoId: number): Map<number, string> {
  return new Map(Object.entries(leerObservaciones(grupoId)).map(([k, v]) => [Number(k), v]))
}
