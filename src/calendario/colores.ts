// Colores de cada tipo de día sin clase (etapa 33). Se usan en el
// calendario, en el panel Hoy, en Pasar lista y en las planeaciones.
import type { DiaLibre } from './calculo'

type Tipo = DiaLibre['tipo']

// Fondo suave + texto oscuro (celdas y etiquetas)
export const FONDO: Record<Tipo, string> = {
  ciclo: 'bg-blue-50 text-blue-900',
  vacaciones: 'bg-emerald-100 text-emerald-900',
  festivo: 'bg-red-100 text-red-900',
  cte: 'bg-violet-100 text-violet-900',
  descarga: 'bg-amber-100 text-amber-900',
  suspension: 'bg-orange-100 text-orange-900',
  otro: 'bg-sky-100 text-sky-900',
  fuera: 'bg-slate-100 text-slate-400',
}

// Puntito de color (leyenda y listas)
export const PUNTO: Record<Tipo, string> = {
  ciclo: 'bg-tinta',
  vacaciones: 'bg-emerald-500',
  festivo: 'bg-red-500',
  cte: 'bg-violet-500',
  descarga: 'bg-amber-500',
  suspension: 'bg-orange-500',
  otro: 'bg-sky-500',
  fuera: 'bg-slate-300',
}
