// ─────────────────────────────────────────────────────────────
// planeaciones/calculo.ts — Las "cuentas" de las planeaciones
// (etapa 22). Funciones puras: reciben datos y devuelven
// resultados, sin tocar la base de datos ni la pantalla.
// ─────────────────────────────────────────────────────────────
import type { Clase, Planeacion } from '../db'
import { sumarDias } from '../inicio/resumen'

// Una planeación nueva, vacía. "base" trae lo que ya sabemos
// (fecha, grupo, materia…) y el resto queda en blanco.
export function planeacionVacia(base: Partial<Planeacion> & { fecha: string }): Omit<Planeacion, 'id'> {
  return {
    materia: '',
    tema: '',
    aprendizaje: '',
    proposito: '',
    actInicio: '',
    actDesarrollo: '',
    actCierre: '',
    materiales: '',
    evaluacion: '',
    tarea: '',
    observaciones: '',
    impartida: 0,
    ...base,
  }
}

// Los datos que una planeación toma de una clase del horario
export function datosDeClase(c: Clase): Pick<Planeacion, 'claseId' | 'grupoId' | 'materia' | 'horaInicio' | 'horaFin'> {
  return { claseId: c.id, grupoId: c.grupoId, materia: c.titulo, horaInicio: c.inicio, horaFin: c.fin }
}

// ── Semanas ─────────────────────────────────────────────────

// Día de la semana de una fecha "AAAA-MM-DD" (0 = domingo … 6 = sábado)
export function diaSemana(fecha: string): number {
  return new Date(fecha + 'T12:00').getDay()
}

// El lunes de la semana de esa fecha (el domingo cuenta como fin de semana:
// su lunes es el de 6 días antes)
export function lunesDe(fecha: string): string {
  const d = diaSemana(fecha)
  return sumarDias(fecha, d === 0 ? -6 : 1 - d)
}

// Las 6 fechas de la semana escolar (lunes a sábado)
export function diasDeSemana(lunes: string): string[] {
  return [0, 1, 2, 3, 4, 5].map((i) => sumarDias(lunes, i))
}

// "14 – 19 dic" o "28 dic – 2 ene"
export function nombreSemana(lunes: string): string {
  const fmt = (f: string, mes: boolean) =>
    new Date(f + 'T12:00').toLocaleDateString('es', mes ? { day: 'numeric', month: 'short' } : { day: 'numeric' })
  const sabado = sumarDias(lunes, 5)
  const mismoMes = lunes.slice(0, 7) === sabado.slice(0, 7)
  return `${fmt(lunes, !mismoMes)} – ${fmt(sabado, true)}`
}

// ── Juntar clases del horario con sus planeaciones ──────────

// Para comparar materias sin que importen mayúsculas, acentos o espacios
const normal = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export interface FilaDia {
  clase: Clase
  plan?: Planeacion
}

// Para UN día: cada clase del horario con su planeación (si la tiene)
// y aparte las planeaciones "sueltas" (sin clase, o de una clase que ya
// no existe). Cada planeación se usa una sola vez.
//   1.º se une por claseId (la planeación se hizo desde esa clase).
//   2.º si no tiene claseId, por grupo + materia.
export function organizarDia(clases: Clase[], planes: Planeacion[], fecha: string) {
  const dia = diaSemana(fecha)
  const delDia = clases.filter((c) => c.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const libres = planes.filter((p) => p.fecha === fecha)
  const tomar = (cond: (p: Planeacion) => boolean) => {
    const i = libres.findIndex(cond)
    return i >= 0 ? libres.splice(i, 1)[0] : undefined
  }
  const filas: FilaDia[] = delDia.map((clase) => ({ clase, plan: tomar((p) => p.claseId === clase.id) }))
  for (const f of filas)
    if (!f.plan)
      f.plan = tomar(
        (p) =>
          (p.claseId == null || !delDia.some((c) => c.id === p.claseId)) &&
          p.grupoId === f.clase.grupoId &&
          normal(p.materia) === normal(f.clase.titulo),
      )
  const sueltas = libres.sort((a, b) => (a.horaInicio ?? '99').localeCompare(b.horaInicio ?? '99'))
  return { filas, sueltas }
}

// ── ¿Qué tan completa está? ─────────────────────────────────

// Los campos que cuentan para decir que una planeación está "lista"
type Esencial = 'tema' | 'proposito' | 'actInicio' | 'actDesarrollo' | 'actCierre' | 'evaluacion'
const ESENCIALES: Esencial[] = ['tema', 'proposito', 'actInicio', 'actDesarrollo', 'actCierre', 'evaluacion']

export type Avance = 'vacia' | 'parcial' | 'completa'

export function avance(p: Pick<Planeacion, Esencial>): Avance {
  const llenos = ESENCIALES.filter((c) => p[c].trim() !== '').length
  return llenos === 0 ? 'vacia' : llenos === ESENCIALES.length ? 'completa' : 'parcial'
}

// Minutos entre dos horas "HH:MM" (para mostrar "50 min")
export function minutos(inicio?: string, fin?: string): number | null {
  if (!inicio || !fin) return null
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
  const r = m(fin) - m(inicio)
  return r > 0 ? r : null
}

// Para el nombre del PDF y los títulos: "Fracciones" o "Matemáticas"
export function tituloDe(p: Pick<Planeacion, 'tema' | 'materia'>): string {
  return p.tema.trim() || p.materia.trim() || 'Planeación'
}
