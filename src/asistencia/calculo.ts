// ─────────────────────────────────────────────────────────────
// asistencia/calculo.ts — Las MATEMÁTICAS de la asistencia.
// Igual que en calificaciones: solo funciones "puras" (reciben datos
// y devuelven números), sin pantallas ni base de datos.
//
// Reglas:
//  · "Clase" = un día en que se pasó lista y el alumno tiene marca.
//  · Falta justificada: NO cuenta como clase (ni a favor ni en contra).
//  · Retardo: cuenta como asistencia × "valor del retardo" (1, 0.5 o 0),
//    el mismo que configuraste en ⚙️ Calificaciones (si no, vale 1).
//  · Sin marcar: ese día no cuenta para ese alumno.
// ─────────────────────────────────────────────────────────────
import type { Alumno, Asistencia, Estado } from '../db'

// Un rango de fechas. Si falta "desde" o "hasta", no hay límite por ese lado.
export interface Rango {
  desde?: string // "2026-09-01"
  hasta?: string
}

export function dentro(fecha: string, r: Rango): boolean {
  if (r.desde && fecha < r.desde) return false
  if (r.hasta && fecha > r.hasta) return false
  return true
}

export interface Conteo {
  presentes: number
  retardos: number
  faltas: number
  justificadas: number
  clases: number // presentes + retardos + faltas (sin justificadas)
  pct: number | null // 0 a 1, o null si no hay clases
}

// Cuenta los registros de UN alumno
export function contar(registros: Asistencia[], retardo = 1): Conteo {
  const c = { presentes: 0, retardos: 0, faltas: 0, justificadas: 0 }
  for (const r of registros) {
    if (r.estado === 'presente') c.presentes++
    else if (r.estado === 'tarde') c.retardos++
    else if (r.estado === 'ausente') c.faltas++
    else c.justificadas++
  }
  const clases = c.presentes + c.retardos + c.faltas
  const asistio = c.presentes + c.retardos * retardo
  return { ...c, clases, pct: clases > 0 ? asistio / clases : null }
}

// La racha más larga de faltas SEGUIDAS (en días de clase).
// Las justificadas y los días sin marcar no cortan la racha ni la suman.
export function rachaFaltas(registros: Asistencia[]): number {
  const orden = [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha))
  let actual = 0
  let mayor = 0
  for (const r of orden) {
    if (r.estado === 'ausente') {
      actual++
      mayor = Math.max(mayor, actual)
    } else if (r.estado !== 'justificado') {
      actual = 0
    }
  }
  return mayor
}

// ── Alertas de faltas ───────────────────────────────────────

export interface Umbrales {
  faltas: number // avisar al llegar a este número de faltas (ej. 5)
  racha: number // avisar con esta cantidad de faltas seguidas (ej. 3)
  pct: number // avisar si la asistencia baja de este % (ej. 80)
}

export const umbralesPorDefecto: Umbrales = { faltas: 5, racha: 3, pct: 80 }

export interface AlertaAsistencia {
  nivel: 'alto' | 'medio'
  texto: string
}

export function alertasAsistencia(c: Conteo, racha: number, u: Umbrales): AlertaAsistencia[] {
  const alertas: AlertaAsistencia[] = []
  // Con muy pocas clases el porcentaje engaña (1 falta de 2 = 50 %)
  if (c.pct != null && c.clases >= 3) {
    const pct = Math.round(c.pct * 100)
    if (pct < u.pct)
      alertas.push({ nivel: pct < u.pct - 10 ? 'alto' : 'medio', texto: `Asistencia de ${pct} %` })
  }
  if (u.faltas > 0 && c.faltas >= u.faltas)
    alertas.push({ nivel: c.faltas >= u.faltas * 2 ? 'alto' : 'medio', texto: `${c.faltas} faltas` })
  if (u.racha > 0 && racha >= u.racha)
    alertas.push({ nivel: 'alto', texto: `${racha} faltas seguidas` })
  return alertas
}

// ── Reporte de un grupo completo ────────────────────────────

export interface FilaAlumno {
  alumno: Alumno
  conteo: Conteo
  racha: number
  sinMarcar: number // días con lista en los que este alumno no tiene marca
  alertas: AlertaAsistencia[]
  porFecha: Map<string, Estado> // fecha → estado (para la tabla tipo lista)
}

export interface Dia {
  fecha: string
  presentes: number // incluye retardos
  faltas: number
  marcados: number
}

export interface ReporteGrupo {
  fechas: string[] // días en que se pasó lista, en orden
  filas: FilaAlumno[]
  dias: Dia[]
  pctGrupo: number | null // promedio de asistencia del grupo
  conAlerta: number // cuántos alumnos tienen alguna alerta
}

export function reporteGrupo(
  alumnos: Alumno[],
  registros: Asistencia[],
  rango: Rango,
  retardo: number,
  u: Umbrales,
): ReporteGrupo {
  const enRango = registros.filter((r) => dentro(r.fecha, rango))
  const fechas = [...new Set(enRango.map((r) => r.fecha))].sort()

  // Agrupamos por alumno una sola vez (más rápido que filtrar para cada uno)
  const porAlumno = new Map<number, Asistencia[]>()
  for (const r of enRango) {
    const lista = porAlumno.get(r.alumnoId) ?? []
    lista.push(r)
    porAlumno.set(r.alumnoId, lista)
  }

  const filas: FilaAlumno[] = alumnos.map((alumno) => {
    const propios = porAlumno.get(alumno.id) ?? []
    const conteo = contar(propios, retardo)
    const racha = rachaFaltas(propios)
    return {
      alumno,
      conteo,
      racha,
      sinMarcar: fechas.length - new Set(propios.map((r) => r.fecha)).size,
      alertas: alertasAsistencia(conteo, racha, u),
      porFecha: new Map(propios.map((r) => [r.fecha, r.estado])),
    }
  })

  const dias: Dia[] = fechas.map((fecha) => {
    const delDia = enRango.filter((r) => r.fecha === fecha)
    return {
      fecha,
      presentes: delDia.filter((r) => r.estado === 'presente' || r.estado === 'tarde').length,
      faltas: delDia.filter((r) => r.estado === 'ausente').length,
      marcados: delDia.length,
    }
  })

  const pcts = filas.map((f) => f.conteo.pct).filter((p): p is number => p != null)
  return {
    fechas,
    filas,
    dias,
    pctGrupo: pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null,
    conAlerta: filas.filter((f) => f.alertas.length > 0).length,
  }
}

// ── Ayudas para mostrar fechas ──────────────────────────────

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// "2026-12-15" → "15 dic 2026"
export function fechaCorta(f: string, conAnio = true): string {
  const [a, m, d] = f.split('-')
  return `${Number(d)} ${MESES[Number(m) - 1]}${conAnio ? ` ${a}` : ''}`
}

// Primer y último día de un mes "2026-12" → { desde: "2026-12-01", hasta: "2026-12-31" }
export function rangoMes(mes: string): Rango {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate() // día 0 del mes siguiente = último de este
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, '0')}` }
}

export const letraEstado: Record<Estado, string> = {
  presente: '•',
  ausente: 'F',
  tarde: 'R',
  justificado: 'J',
}
