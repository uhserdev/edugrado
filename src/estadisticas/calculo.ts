// ─────────────────────────────────────────────────────────────
// estadisticas/calculo.ts — Los números de las gráficas del grupo
// (etapa 36). Funciones puras: reciben lo que ya calcula la app
// (calcularGrupo, las asistencias…) y devuelven listas listas para
// dibujar. No tocan la base de datos ni la pantalla.
//
// "periodoId" en casi todas: undefined = todo el curso.
// ─────────────────────────────────────────────────────────────
import type { Actividad, Asistencia, ConfigCalif, Criterio, Nota, Periodo } from '../db'
import { estadoDe, type ResultadoAlumno } from '../calificaciones/calculo'
import { lunesDe } from '../planeaciones/calculo'

export const promedio = (v: number[]): number | null => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)

// La calificación de un alumno que usamos: la del periodo elegido o la final
export function valorDe(r: ResultadoAlumno, periodoId?: number): number | null {
  return periodoId == null ? r.final.valor : (r.periodos.get(periodoId)?.valor ?? null)
}

// ── 1) Resumen: los "números grandes" de arriba ──────────────

export interface Resumen {
  promedio: number | null
  conCalificacion: number
  aprobados: number
  riesgo: number // aprueban, pero cerca del mínimo
  reprobados: number
  sinDatos: number
}

export function resumen(resultados: ResultadoAlumno[], cfg: ConfigCalif, periodoId?: number): Resumen {
  const valores = resultados.map((r) => valorDe(r, periodoId)).filter((v): v is number => v != null)
  const estados = valores.map((v) => estadoDe(v, cfg))
  return {
    promedio: promedio(valores),
    conCalificacion: valores.length,
    aprobados: estados.filter((e) => e !== 'reprobado').length,
    riesgo: estados.filter((e) => e === 'riesgo').length,
    reprobados: estados.filter((e) => e === 'reprobado').length,
    sinDatos: resultados.length - valores.length,
  }
}

// ── 2) Distribución: cuántos alumnos sacaron 5, 6, 7… ────────

export interface Barra {
  etiqueta: string // "7", "60–69"
  cuantos: number
  bajoMinimo: boolean // la barra está debajo del mínimo aprobatorio
}

// Escala 10: una barra por calificación entera (5, 6, 7, 8, 9, 10).
// Un 7.8 va en la barra del 7 (como en la boleta truncada).
// Escala 100: de 10 en 10 ("60–69"), y el 100 junto con los 90.
export function distribucion(valores: number[], cfg: ConfigCalif): Barra[] {
  const paso = cfg.escala >= 100 ? 10 : 1
  const piso = cfg.minimoReportable > 0 ? cfg.minimoReportable : Math.max(0, cfg.minimo - 1 * paso)
  const desde = Math.min(Math.floor(piso / paso) * paso, ...valores.map((v) => Math.floor(v / paso) * paso))
  const tope = cfg.escala - (paso > 1 ? paso : 0) // la última barra (10, o 90–100)
  const barras: Barra[] = []
  for (let b = desde; b <= tope; b += paso) {
    const ultima = b === tope
    const cuantos = valores.filter((v) => {
      const caja = Math.min(Math.floor(v / paso + 1e-9) * paso, tope)
      return caja === b || (ultima && v > tope)
    }).length
    const etiqueta = paso === 1 ? String(b) : ultima ? `${b}–${cfg.escala}` : `${b}–${b + paso - 1}`
    barras.push({ etiqueta, cuantos, bajoMinimo: b + paso <= cfg.minimo })
  }
  return barras
}

// ── 3) Promedio del grupo en cada periodo ────────────────────

export function porPeriodo(resultados: ResultadoAlumno[], periodos: Periodo[]): { periodo: Periodo; promedio: number | null; alumnos: number }[] {
  return [...periodos]
    .sort((a, b) => a.orden - b.orden)
    .map((p) => {
      const v = resultados.map((r) => r.periodos.get(p.id)?.valor).filter((x): x is number => x != null)
      return { periodo: p, promedio: promedio(v), alumnos: v.length }
    })
}

// ── 4) ¿En qué criterio le va peor al grupo? ─────────────────
// El porcentaje promedio (0 a 1) del grupo en cada criterio.
// Todo el curso = promedio de todos los periodos que tienen datos.

export function porCriterio(resultados: ResultadoAlumno[], criterios: Criterio[], periodoId?: number): { criterio: Criterio; pct: number | null }[] {
  return [...criterios]
    .sort((a, b) => a.orden - b.orden)
    .map((c) => {
      const pcts: number[] = []
      for (const r of resultados) {
        for (const [pid, rp] of r.periodos) {
          if (periodoId != null && pid !== periodoId) continue
          const d = rp.desglose.find((x) => x.criterio.id === c.id)
          if (d?.pct != null) pcts.push(d.pct)
        }
      }
      return { criterio: c, pct: promedio(pcts) }
    })
}

// ── 5) Entrega de trabajos por actividad ─────────────────────

export interface Entrega {
  actividad: Actividad
  entregaron: number // con calificación
  ne: number // "no entregó"
  ex: number // exentos
  pendientes: number // sin capturar
  pct: number | null // de los capturados (sin exentos), cuántos entregaron
}

export function entregas(actividades: Actividad[], notas: Nota[], alumnoIds: number[], periodoId?: number): Entrega[] {
  const delGrupo = new Set(alumnoIds)
  const porActividad = new Map<number, Nota[]>()
  for (const n of notas) {
    if (!delGrupo.has(n.alumnoId)) continue
    porActividad.set(n.actividadId, [...(porActividad.get(n.actividadId) ?? []), n])
  }
  return actividades
    .filter((a) => periodoId == null || a.periodoId === periodoId)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id)
    .map((actividad) => {
      const ns = porActividad.get(actividad.id) ?? []
      const ne = ns.filter((n) => n.marca === 'NE').length
      const ex = ns.filter((n) => n.marca === 'EX').length
      const entregaron = ns.filter((n) => !n.marca && n.valor != null).length
      const pendientes = alumnoIds.length - entregaron - ne - ex
      return { actividad, entregaron, ne, ex, pendientes: Math.max(0, pendientes), pct: entregaron + ne > 0 ? entregaron / (entregaron + ne) : null }
    })
}

// ── 6) Asistencia del grupo semana por semana ────────────────

export interface Semana {
  lunes: string // "2026-12-14"
  pct: number // 0 a 1: asistencias ÷ registros (retardo cuenta como asistencia)
  dias: number // días con lista esa semana
  faltas: number
}

export function asistenciaSemanal(registros: Asistencia[], alumnoIds: number[], desde?: string, hasta?: string): Semana[] {
  const delGrupo = new Set(alumnoIds)
  const semanas = new Map<string, { asistio: number; total: number; fechas: Set<string>; faltas: number }>()
  for (const r of registros) {
    if (!delGrupo.has(r.alumnoId) || r.estado === 'justificado') continue
    if ((desde && r.fecha < desde) || (hasta && r.fecha > hasta)) continue
    const l = lunesDe(r.fecha)
    const s = semanas.get(l) ?? { asistio: 0, total: 0, fechas: new Set<string>(), faltas: 0 }
    s.total++
    s.fechas.add(r.fecha)
    if (r.estado === 'ausente') s.faltas++
    else s.asistio++
    semanas.set(l, s)
  }
  return [...semanas]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([lunes, s]) => ({ lunes, pct: s.asistio / s.total, dias: s.fechas.size, faltas: s.faltas }))
}

// ── 7) Los que más necesitan ayuda ───────────────────────────
// Los de promedio más bajo (solo los que ya tienen calificación).

export function masBajos(resultados: ResultadoAlumno[], cuantos = 5, periodoId?: number): { alumnoId: number; valor: number }[] {
  return resultados
    .map((r) => ({ alumnoId: r.alumnoId, valor: valorDe(r, periodoId) }))
    .filter((x): x is { alumnoId: number; valor: number } => x.valor != null)
    .sort((a, b) => a.valor - b.valor)
    .slice(0, cuantos)
}
