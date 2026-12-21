// ─────────────────────────────────────────────────────────────
// calendario/calculo.ts — Las "cuentas" del calendario escolar (etapa 33).
// Funciones puras: reciben la lista de eventos del calendario y una
// fecha, y contestan "¿hay clases?", "¿cuántos días de clase quedan?"…
// No tocan la base de datos, así que se pueden probar fácilmente.
//
// Reglas:
//  · Un día NO tiene clases si cae dentro de un evento (vacaciones,
//    festivo, Consejo Técnico, descarga, suspensión u otro).
//  · Si capturaste el ciclo (primer y último día de clases), lo que
//    quede FUERA de todos los ciclos también es día sin clase.
//  · Sábados y domingos no se marcan aquí: de eso se encarga tu horario
//    (si no tienes clases el sábado, simplemente no aparecen).
// ─────────────────────────────────────────────────────────────
import type { EventoCalendario, TipoCalendario } from '../db'
import { sumarDias } from '../inicio/resumen'

// Nombre corto de cada tipo (para listas, leyendas y el formulario)
export const NOMBRE_TIPO: Record<TipoCalendario, string> = {
  ciclo: 'Ciclo escolar',
  vacaciones: 'Vacaciones',
  festivo: 'Día festivo',
  cte: 'Consejo Técnico',
  descarga: 'Sin alumnos',
  suspension: 'Suspensión',
  otro: 'Otro',
}

// Lo que contestamos cuando un día no tiene clases
export interface DiaLibre {
  tipo: TipoCalendario | 'fuera' // 'fuera' = fuera del ciclo escolar
  nombre: string // "Consejo Técnico Escolar", "Vacaciones de invierno"…
  evento?: EventoCalendario // el evento que lo causa (para editarlo)
}

// Si un día cae en varios eventos, gana el más "específico":
// un festivo dentro de vacaciones se muestra como festivo.
const PRIORIDAD: Record<TipoCalendario, number> = {
  suspension: 6,
  festivo: 5,
  cte: 4,
  descarga: 3,
  otro: 2,
  vacaciones: 1,
  ciclo: 0,
}

// ¿Esta fecha tiene clases? Devuelve null si SÍ hay clases, o el motivo si no.
export function diaLibre(fecha: string, eventos: EventoCalendario[]): DiaLibre | null {
  let mejor: EventoCalendario | null = null
  for (const e of eventos) {
    if (e.tipo === 'ciclo' || fecha < e.inicio || fecha > e.fin) continue
    if (!mejor || PRIORIDAD[e.tipo] > PRIORIDAD[mejor.tipo]) mejor = e
  }
  if (mejor) return { tipo: mejor.tipo, nombre: mejor.nombre, evento: mejor }
  // Fuera del ciclo: solo si capturaste al menos un ciclo
  const ciclos = eventos.filter((e) => e.tipo === 'ciclo')
  if (ciclos.length && !ciclos.some((c) => fecha >= c.inicio && fecha <= c.fin))
    return { tipo: 'fuera', nombre: 'Fuera del ciclo escolar' }
  return null
}

// Día de la semana de una fecha "AAAA-MM-DD": 0 = domingo … 6 = sábado
export function diaDeSemana(fecha: string): number {
  return new Date(fecha + 'T12:00').getDay()
}

// Todas las fechas de "desde" a "hasta" (las dos incluidas)
export function fechasEntre(desde: string, hasta: string): string[] {
  const lista: string[] = []
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) lista.push(f)
  return lista
}

// Días DE CLASE entre dos fechas: los días de la semana indicados
// (por omisión lunes a viernes) que no son días sin clase.
export function diasDeClase(
  desde: string,
  hasta: string,
  eventos: EventoCalendario[],
  diasSemana: Set<number> = new Set([1, 2, 3, 4, 5]),
): string[] {
  return fechasEntre(desde, hasta).filter((f) => diasSemana.has(diaDeSemana(f)) && !diaLibre(f, eventos))
}

// ── El ciclo escolar ─────────────────────────────────────────

export interface ResumenCiclo {
  ciclo: EventoCalendario
  total: number // días de clase de todo el ciclo
  dados: number // ya transcurridos (incluye hoy si hoy hay clase)
  restantes: number
}

// El ciclo que contiene "hoy" (o, si estamos en vacaciones de verano,
// el próximo que empieza). null si no capturaste ninguno.
export function cicloActual(eventos: EventoCalendario[], hoy: string): EventoCalendario | null {
  const ciclos = eventos.filter((e) => e.tipo === 'ciclo').sort((a, b) => a.inicio.localeCompare(b.inicio))
  return ciclos.find((c) => hoy >= c.inicio && hoy <= c.fin) ?? ciclos.find((c) => c.inicio > hoy) ?? null
}

export function resumenCiclo(eventos: EventoCalendario[], hoy: string): ResumenCiclo | null {
  const ciclo = cicloActual(eventos, hoy)
  if (!ciclo) return null
  const dias = diasDeClase(ciclo.inicio, ciclo.fin, eventos)
  const dados = dias.filter((f) => f <= hoy).length
  return { ciclo, total: dias.length, dados, restantes: dias.length - dados }
}

// ── Lo que viene ─────────────────────────────────────────────

// Los días sin clase de los próximos "dias" días (sin contar el ciclo).
// Incluye los que ya empezaron y aún no terminan (ej. estás de vacaciones).
export function proximosLibres(eventos: EventoCalendario[], hoy: string, dias = 30): EventoCalendario[] {
  const limite = sumarDias(hoy, dias)
  return eventos
    .filter((e) => e.tipo !== 'ciclo' && e.fin >= hoy && e.inicio <= limite)
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || PRIORIDAD[b.tipo] - PRIORIDAD[a.tipo])
}

// El próximo día CON clases a partir de mañana (busca hasta 120 días).
// Sirve para "Regresas a clases el jueves 7 de enero".
export function regresoAClases(
  eventos: EventoCalendario[],
  hoy: string,
  diasSemana: Set<number> = new Set([1, 2, 3, 4, 5]),
): string | null {
  for (let i = 1; i <= 120; i++) {
    const f = sumarDias(hoy, i)
    if (diasSemana.has(diaDeSemana(f)) && !diaLibre(f, eventos)) return f
  }
  return null
}

// ── Asistencia: días en que faltó pasar lista ───────────────

// Días de clase del grupo (según tu horario y el calendario) entre
// "desde" y "hasta" en los que NO hay ninguna lista.
//   diasConClase: días de la semana en que el grupo tiene clase (1 = lunes)
//   conLista: fechas en que sí pasaste lista
export function diasSinLista(
  desde: string,
  hasta: string,
  eventos: EventoCalendario[],
  diasConClase: Set<number>,
  conLista: Set<string>,
): string[] {
  if (!diasConClase.size || desde > hasta) return []
  return diasDeClase(desde, hasta, eventos, diasConClase).filter((f) => !conLista.has(f))
}

// ── Para mostrar ─────────────────────────────────────────────

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

// "16 sep" · "21 dic – 5 ene" · "22 mar – 2 abr 2027" (con año si se pide)
export function rangoTexto(inicio: string, fin: string, conAnio = false): string {
  const f = (x: string, anio: boolean) => `${Number(x.slice(8))} ${MESES[Number(x.slice(5, 7)) - 1]}${anio ? ` ${x.slice(0, 4)}` : ''}`
  if (inicio === fin) return f(inicio, conAnio)
  const mismoAnio = inicio.slice(0, 4) === fin.slice(0, 4)
  return `${f(inicio, conAnio && !mismoAnio)} – ${f(fin, conAnio)}`
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "2027-01-07" → "jueves 7 de enero" (sin la coma que pone toLocaleDateString)
export function fechaLarga(f: string): string {
  return `${DIAS[diaDeSemana(f)]} ${Number(f.slice(8))} de ${MESES_LARGOS[Number(f.slice(5, 7)) - 1]}`
}

// Cuántos días dura un evento (para "3 días")
export function duracion(e: Pick<EventoCalendario, 'inicio' | 'fin'>): number {
  return fechasEntre(e.inicio, e.fin).length
}

// ¿Dos eventos son "el mismo"? (para no duplicar al precargar)
export const mismoEvento = (a: Omit<EventoCalendario, 'id'>, b: Omit<EventoCalendario, 'id'>) =>
  a.tipo === b.tipo && a.inicio === b.inicio && a.fin === b.fin

// De los eventos "nuevos", solo los que aún no tienes
export function faltantes(
  nuevos: Omit<EventoCalendario, 'id'>[],
  tengo: Omit<EventoCalendario, 'id'>[],
): Omit<EventoCalendario, 'id'>[] {
  return nuevos.filter((n) => !tengo.some((t) => mismoEvento(n, t)))
}

// Revisa un evento antes de guardarlo. Devuelve el error o null.
export function validarEvento(e: Pick<EventoCalendario, 'nombre' | 'inicio' | 'fin'>): string | null {
  if (!e.nombre.trim()) return 'Escribe un nombre (ej. “Consejo Técnico”).'
  if (!/^\d{4}-\d\d-\d\d$/.test(e.inicio) || !/^\d{4}-\d\d-\d\d$/.test(e.fin)) return 'Elige las fechas.'
  if (e.fin < e.inicio) return 'La fecha final no puede ser antes de la inicial.'
  if (duracion(e) > 400) return 'Ese rango es demasiado largo.'
  return null
}
