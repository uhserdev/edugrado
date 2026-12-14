// Colores y textos que comparten varias pantallas de calificaciones
import type { Estado, Necesita } from '../../calificaciones/calculo'

export const colorEstado: Record<Estado, string> = {
  reprobado: 'bg-red-100 text-red-800',
  riesgo: 'bg-amber-100 text-amber-800',
  bien: 'bg-green-100 text-green-800',
}

export const textoEstado: Record<Estado, string> = {
  reprobado: 'Reprobado',
  riesgo: 'En riesgo',
  bien: 'Aprobado',
}

export function claseEstado(e: Estado | null): string {
  return e ? colorEstado[e] : 'bg-slate-100 text-slate-500'
}

// Texto de "¿cuánto necesita para aprobar?"
export function textoNecesita(n: Necesita | null, decimales: number): string {
  if (!n) return ''
  if (n.tipo === 'asegurado') return '✅ Aprobación asegurada'
  if (n.tipo === 'imposible') return '⛔ Ya no alcanza'
  // Sin decimales se redondea hacia arriba (si necesita 63.2, decirle 64 es lo seguro)
  const v = decimales === 0 ? String(Math.ceil(n.promedio - 1e-9)) : n.promedio.toFixed(1)
  return `${v} en ${n.restantes === 1 ? 'el periodo que falta' : `los ${n.restantes} que faltan`}`
}

export const nombreRedondeo = {
  truncar1: '1 decimal, truncado',
  redondear1: '1 decimal, redondeado',
  redondear0: 'entero, redondeado',
  truncar0: 'entero, truncado',
} as const
