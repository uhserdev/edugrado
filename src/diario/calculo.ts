// ─────────────────────────────────────────────────────────────
// diario/calculo.ts — Cuentas del diario de seguimiento (etapa 29).
// Funciones puras: reciben las anotaciones y devuelven listas o textos.
// ─────────────────────────────────────────────────────────────
import type { Alumno, EntradaDiario, TipoDiario } from '../db'

// Cómo se ve cada tipo de anotación
export const TIPOS: Record<TipoDiario, { icono: string; nombre: string; clase: string }> = {
  logro: { icono: '🌟', nombre: 'Logro', clase: 'bg-green-100 text-green-800' },
  conducta: { icono: '⚠️', nombre: 'Conducta', clase: 'bg-amber-100 text-amber-800' },
  nota: { icono: '📝', nombre: 'Nota', clase: 'bg-slate-100 text-slate-700' },
}
export const LISTA_TIPOS: TipoDiario[] = ['logro', 'conducta', 'nota']

// Frases rápidas para no escribir lo mismo cada vez (se pueden editar)
export const FRASES: Record<TipoDiario, string[]> = {
  logro: ['Participó con entusiasmo', 'Ayudó a un compañero', 'Mejoró mucho en su lectura', 'Excelente trabajo en equipo'],
  conducta: ['Interrumpió la clase', 'No trajo material', 'No hizo la tarea', 'Usó el celular en clase'],
  nota: ['Se sintió mal y fue a la dirección', 'Lo recogieron temprano', 'Necesita sentarse adelante'],
}

// Más nuevas primero (y si tienen la misma fecha, la última que escribiste)
export const masNuevaPrimero = (a: EntradaDiario, b: EntradaDiario) => b.fecha.localeCompare(a.fecha) || b.id - a.id

// Los ids de un alumno en TODOS sus ciclos: él mismo y, si viene de un
// ciclo anterior (etapa 28), sus registros viejos. Así su historial lo sigue.
export function idsDelAlumno(alumnoId: number, alumnos: Alumno[]): number[] {
  const porId = new Map(alumnos.map((a) => [a.id, a]))
  const ids: number[] = []
  let actual = porId.get(alumnoId)
  ids.push(alumnoId)
  while (actual?.anteriorId != null && !ids.includes(actual.anteriorId)) {
    ids.push(actual.anteriorId)
    actual = porId.get(actual.anteriorId)
  }
  return ids
}

// Cuántas de cada tipo
export function contarTipos(entradas: EntradaDiario[]): Record<TipoDiario, number> {
  const r: Record<TipoDiario, number> = { logro: 0, conducta: 0, nota: 0 }
  for (const e of entradas) r[e.tipo] = (r[e.tipo] ?? 0) + 1
  return r
}

// "2026-12-14" → "14 de diciembre"
const diaMes = (f: string) => new Date(f + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })

// Para el hueco {diario} de los avisos: las 3 anotaciones más recientes,
// una por renglón:  "• 14 de diciembre: Ayudó a un compañero."
export function textoParaAviso(entradas: EntradaDiario[], cuantas = 3): string {
  return [...entradas]
    .sort(masNuevaPrimero)
    .slice(0, cuantas)
    .map((e) => `• ${diaMes(e.fecha)}: ${conPunto(e.texto)}`)
    .join('\n')
}

// Para la boleta: las marcadas "en boleta", en orden de calendario.
// Devuelve un mapa alumnoId → textos.
export function paraBoleta(entradas: EntradaDiario[]): Map<number, string[]> {
  const r = new Map<number, string[]>()
  for (const e of [...entradas].filter((x) => x.enBoleta === 1).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id))
    r.set(e.alumnoId, [...(r.get(e.alumnoId) ?? []), conPunto(e.texto)])
  return r
}

// Pone punto final si no lo trae ("Ayudó a un compañero" → "Ayudó a un compañero.")
export function conPunto(t: string): string {
  const s = t.trim().replace(/\s+/g, ' ')
  return !s || /[.!?…)]$/.test(s) ? s : s + '.'
}

// Agrupa por fecha para la lista: [["2026-12-21", [...]], ["2026-12-18", [...]]]
export function porFecha(entradas: EntradaDiario[]): [string, EntradaDiario[]][] {
  const m = new Map<string, EntradaDiario[]>()
  for (const e of [...entradas].sort(masNuevaPrimero)) m.set(e.fecha, [...(m.get(e.fecha) ?? []), e])
  return [...m.entries()]
}

// ¿Qué aviso conviene para una anotación? Logro → felicitación; lo demás → seguimiento.
export const plantillaPara = (t: TipoDiario) => (t === 'logro' ? 'felicitacion' : 'seguimiento')
