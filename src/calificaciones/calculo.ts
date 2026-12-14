// ─────────────────────────────────────────────────────────────
// calculo.ts — Las MATEMÁTICAS de las calificaciones.
// Aquí no hay pantallas ni base de datos: solo funciones que
// reciben datos y devuelven números. Así es fácil revisarlas.
//
// Cómo se calcula (resumen):
// 1. Cada criterio da un porcentaje (0 a 1) por alumno:
//    · actividades  → promedio de sus actividades (NE = 0, EX = no cuenta)
//    · asistencia   → asistencias / clases (justificadas no cuentan)
//    · participación→ participaciones / meta (máximo 100 %)
// 2. Calificación del periodo = Σ (peso × porcentaje) ÷ Σ pesos usados × escala
//    Si un criterio aún no tiene datos, no cuenta (el resultado es "parcial").
// 3. Se redondea según la regla del grupo (ej. truncar a 1 decimal, como SEP).
// 4. Final = promedio de las calificaciones de periodo ya redondeadas
//    (las que aparecen en la boleta), y se vuelve a redondear.
// ─────────────────────────────────────────────────────────────
import type {
  Actividad,
  Asistencia,
  ConfigCalif,
  Criterio,
  Nota,
  Participacion,
  Periodo,
  Redondeo,
} from '../db'

export function configPorDefecto(grupoId: number): ConfigCalif {
  return {
    grupoId,
    escala: 10,
    minimo: 6,
    redondeo: 'truncar1',
    minimoReportable: 5,
    retardo: 1,
    margenRiesgo: 1,
  }
}

// ── Redondeo ────────────────────────────────────────────────
// El "+ 1e-9" evita errores de la computadora con decimales:
// 7.95 × 10 da 79.49999… y sin él se truncaría a 79 en vez de 79.5
export function redondear(valor: number, regla: Redondeo): number {
  const factor = regla.endsWith('1') ? 10 : 1
  const x = valor * factor
  const r = regla.startsWith('truncar') ? Math.floor(x + 1e-9) : Math.round(x + 1e-9)
  return r / factor
}

// Lo que se anota en la boleta: redondeado y sin bajar del mínimo reportable
export function reportable(valor: number, cfg: ConfigCalif): number {
  const r = redondear(valor, cfg.redondeo)
  return cfg.minimoReportable > 0 ? Math.max(r, cfg.minimoReportable) : r
}

export function formatear(valor: number | null | undefined, cfg: ConfigCalif): string {
  if (valor == null) return '—'
  const decimales = cfg.redondeo.endsWith('1') ? 1 : 0
  return valor.toFixed(decimales)
}

export type Estado = 'reprobado' | 'riesgo' | 'bien'

export function estadoDe(valor: number | null, cfg: ConfigCalif): Estado | null {
  if (valor == null) return null
  if (valor < cfg.minimo) return 'reprobado'
  if (valor < cfg.minimo + cfg.margenRiesgo) return 'riesgo'
  return 'bien'
}

// ── Notas: convertir lo que escribe el docente ──────────────
// "8.5" o "8,5" → número · "ne" → No entregó · "ex"/"j" → Exento
export type Captura = { valor?: number; marca?: 'NE' | 'EX' } | 'vacio' | 'error'

export function leerCaptura(texto: string, max: number): Captura {
  const t = texto.trim().toUpperCase()
  if (t === '') return 'vacio'
  if (t === 'NE' || t === 'N') return { marca: 'NE' }
  if (t === 'EX' || t === 'E' || t === 'J') return { marca: 'EX' }
  const n = Number(t.replace(',', '.'))
  if (!Number.isFinite(n) || n < 0 || n > max) return 'error'
  return { valor: n }
}

export function textoNota(n: Pick<Nota, 'valor' | 'marca'> | undefined): string {
  if (!n) return ''
  if (n.marca) return n.marca
  return n.valor == null ? '' : String(n.valor)
}

// ── Porcentaje de cada tipo de criterio ─────────────────────

export interface ResultadoCriterio {
  pct: number | null // 0 a 1, o null si aún no hay datos
  pendientes: number // actividades sin capturar
  ne: number // actividades "no entregó"
}

export function pctActividades(
  actividades: Actividad[],
  notaDe: (actividadId: number) => Nota | undefined,
  modo: Criterio['modo'],
): ResultadoCriterio {
  let sumaPct = 0
  let cuantas = 0
  let obtenidos = 0
  let posibles = 0
  let pendientes = 0
  let ne = 0
  for (const a of actividades) {
    if (a.max <= 0) continue
    const n = notaDe(a.id)
    if (!n || (n.valor == null && !n.marca)) {
      pendientes++ // sin capturar: no cuenta todavía
      continue
    }
    if (n.marca === 'EX') continue // exento: no cuenta ni a favor ni en contra
    const puntos = n.marca === 'NE' ? 0 : Math.min(Math.max(n.valor ?? 0, 0), a.max)
    if (n.marca === 'NE') ne++
    sumaPct += puntos / a.max
    cuantas++
    obtenidos += puntos
    posibles += a.max
  }
  let pct: number | null = null
  if (modo === 'puntos') pct = posibles > 0 ? obtenidos / posibles : null
  else pct = cuantas > 0 ? sumaPct / cuantas : null
  return { pct, pendientes, ne }
}

export function enPeriodo(fecha: string, p: Periodo): boolean {
  if (p.inicio && fecha < p.inicio) return false
  if (p.fin && fecha > p.fin) return false
  return true
}

export interface ResumenAsistencia {
  pct: number | null
  clases: number
  faltas: number
  retardos: number
}

export function pctAsistencia(registros: Asistencia[], retardo: number): ResumenAsistencia {
  let asistio = 0
  let clases = 0
  let faltas = 0
  let retardos = 0
  for (const r of registros) {
    if (r.estado === 'justificado') continue // falta justificada: no cuenta
    clases++
    if (r.estado === 'presente') asistio += 1
    if (r.estado === 'tarde') {
      asistio += retardo
      retardos++
    }
    if (r.estado === 'ausente') faltas++
  }
  return { pct: clases > 0 ? asistio / clases : null, clases, faltas, retardos }
}

export function pctParticipacion(suma: number, meta: number, grupoTieneDatos: boolean): number | null {
  if (!grupoTieneDatos) return null // el docente aún no la usa en este periodo
  if (meta <= 0) return null
  return Math.min(Math.max(suma / meta, 0), 1)
}

// ── Calificación de un periodo ──────────────────────────────

export interface Desglose {
  criterio: Criterio
  pct: number | null
  pendientes: number
  ne: number
}

export interface ResultadoPeriodo {
  bruto: number | null // sin redondear, en la escala del grupo
  valor: number | null // lo que va a la boleta
  parcial: boolean // faltan criterios sin datos
  desglose: Desglose[]
  ne: number
  pendientes: number
}

export function combinarCriterios(desglose: Desglose[], cfg: ConfigCalif): ResultadoPeriodo {
  let pesoTotal = 0
  let pesoUsado = 0
  let suma = 0
  let ne = 0
  let pendientes = 0
  for (const d of desglose) {
    pesoTotal += d.criterio.peso
    ne += d.ne
    pendientes += d.pendientes
    if (d.pct == null || d.criterio.peso <= 0) continue
    pesoUsado += d.criterio.peso
    suma += d.criterio.peso * d.pct
  }
  if (pesoUsado === 0) return { bruto: null, valor: null, parcial: true, desglose, ne, pendientes }
  const bruto = (suma / pesoUsado) * cfg.escala
  return {
    bruto,
    valor: reportable(bruto, cfg),
    parcial: pesoUsado < pesoTotal,
    desglose,
    ne,
    pendientes,
  }
}

// ── Calificación final y "¿cuánto necesita?" ────────────────

export interface ResultadoFinal {
  valor: number | null
  parcial: boolean // aún faltan periodos
  necesita: Necesita | null
}

export type Necesita =
  | { tipo: 'asegurado' }
  | { tipo: 'imposible'; promedio: number }
  | { tipo: 'necesita'; promedio: number; restantes: number }

export function calcularFinal(valoresPeriodo: (number | null)[], cfg: ConfigCalif): ResultadoFinal {
  const con = valoresPeriodo.filter((v): v is number => v != null)
  if (con.length === 0) return { valor: null, parcial: true, necesita: null }
  const promedio = con.reduce((a, b) => a + b, 0) / con.length
  const valor = reportable(promedio, cfg)
  const restantes = valoresPeriodo.length - con.length
  return {
    valor,
    parcial: restantes > 0,
    necesita: restantes > 0 ? cuantoNecesita(con, restantes, cfg) : null,
  }
}

// Qué promedio necesita en los periodos que faltan para llegar al mínimo.
// Ej.: 3 trimestres, mínimo 6, lleva 5 → necesita (6×3 − 5) ÷ 2 = 6.5
export function cuantoNecesita(hechos: number[], restantes: number, cfg: ConfigCalif): Necesita {
  const total = hechos.length + restantes
  const falta = cfg.minimo * total - hechos.reduce((a, b) => a + b, 0)
  const promedio = falta / restantes
  const piso = cfg.minimoReportable > 0 ? cfg.minimoReportable : 0
  if (promedio <= piso) return { tipo: 'asegurado' }
  // Se redondea HACIA ARRIBA a la décima: si necesita 6.43, decirle 6.5 es lo seguro
  const seguro = Math.ceil(promedio * 10 - 1e-9) / 10
  if (seguro > cfg.escala) return { tipo: 'imposible', promedio: seguro }
  return { tipo: 'necesita', promedio: seguro, restantes }
}

// ── Todo junto: el resultado de un grupo ─────────────────────

export interface DatosGrupo {
  cfg: ConfigCalif
  periodos: Periodo[]
  criterios: Criterio[]
  actividades: Actividad[]
  notas: Nota[]
  asistencias: Asistencia[]
  participaciones: Participacion[]
}

export interface ResultadoAlumno {
  alumnoId: number
  periodos: Map<number, ResultadoPeriodo> // por periodoId
  final: ResultadoFinal
  asistencia: ResumenAsistencia // de todo el curso
  participaciones: Map<number, number> // suma por periodoId
}

export function calcularGrupo(alumnoIds: number[], d: DatosGrupo): Map<number, ResultadoAlumno> {
  // Índices para buscar rápido (en vez de recorrer listas una y otra vez)
  const notas = new Map<string, Nota>()
  for (const n of d.notas) notas.set(`${n.actividadId}-${n.alumnoId}`, n)

  const asistenciaDe = new Map<number, Asistencia[]>()
  for (const a of d.asistencias) {
    const lista = asistenciaDe.get(a.alumnoId) ?? []
    lista.push(a)
    asistenciaDe.set(a.alumnoId, lista)
  }

  const partic = new Map<string, number>() // "periodoId-alumnoId" → suma
  const periodosConPartic = new Set<number>()
  for (const p of d.participaciones) {
    const k = `${p.periodoId}-${p.alumnoId}`
    partic.set(k, (partic.get(k) ?? 0) + p.valor)
    periodosConPartic.add(p.periodoId)
  }

  const periodos = [...d.periodos].sort((a, b) => a.orden - b.orden)
  const criterios = [...d.criterios].sort((a, b) => a.orden - b.orden)

  const resultado = new Map<number, ResultadoAlumno>()
  for (const alumnoId of alumnoIds) {
    const propias = asistenciaDe.get(alumnoId) ?? []
    const porPeriodo = new Map<number, ResultadoPeriodo>()
    const sumasPartic = new Map<number, number>()

    for (const p of periodos) {
      const sumaP = partic.get(`${p.id}-${alumnoId}`) ?? 0
      sumasPartic.set(p.id, sumaP)
      const desglose: Desglose[] = criterios.map((c) => {
        if (c.tipo === 'asistencia') {
          // Sin fechas no sabemos qué clases son de este periodo (salvo si hay uno solo)
          if (!p.inicio && !p.fin && periodos.length > 1)
            return { criterio: c, pct: null, pendientes: 0, ne: 0 }
          const r = pctAsistencia(
            propias.filter((a) => enPeriodo(a.fecha, p)),
            d.cfg.retardo,
          )
          return { criterio: c, pct: r.pct, pendientes: 0, ne: 0 }
        }
        if (c.tipo === 'participacion') {
          const pct = pctParticipacion(sumaP, c.meta, periodosConPartic.has(p.id))
          return { criterio: c, pct, pendientes: 0, ne: 0 }
        }
        const acts = d.actividades.filter((a) => a.periodoId === p.id && a.criterioId === c.id)
        const r = pctActividades(acts, (id) => notas.get(`${id}-${alumnoId}`), c.modo)
        return { criterio: c, ...r }
      })
      porPeriodo.set(p.id, combinarCriterios(desglose, d.cfg))
    }

    resultado.set(alumnoId, {
      alumnoId,
      periodos: porPeriodo,
      final: calcularFinal(
        periodos.map((p) => porPeriodo.get(p.id)?.valor ?? null),
        d.cfg,
      ),
      asistencia: pctAsistencia(propias, d.cfg.retardo),
      participaciones: sumasPartic,
    })
  }
  return resultado
}

// ── Alertas: ¿quién necesita ayuda y por qué? ───────────────

export interface Alerta {
  nivel: 'alto' | 'medio'
  texto: string
}

export function alertasDe(r: ResultadoAlumno, periodos: Periodo[], cfg: ConfigCalif): Alerta[] {
  const alertas: Alerta[] = []
  const orden = [...periodos].sort((a, b) => a.orden - b.orden)
  const valores = orden
    .map((p) => ({ p, v: r.periodos.get(p.id)?.valor ?? null }))
    .filter((x): x is { p: Periodo; v: number } => x.v != null)

  const estado = estadoDe(r.final.valor, cfg)
  if (estado === 'reprobado')
    alertas.push({ nivel: 'alto', texto: `Promedio reprobatorio (${formatear(r.final.valor, cfg)})` })
  else if (estado === 'riesgo')
    alertas.push({ nivel: 'medio', texto: `Promedio cerca del mínimo (${formatear(r.final.valor, cfg)})` })

  if (r.final.necesita?.tipo === 'imposible')
    alertas.push({ nivel: 'alto', texto: 'Ya no alcanza el mínimo con los periodos restantes' })

  if (r.asistencia.pct != null && r.asistencia.clases >= 5) {
    const pct = Math.round(r.asistencia.pct * 100)
    if (pct < 80) alertas.push({ nivel: pct < 70 ? 'alto' : 'medio', texto: `Asistencia baja (${pct} %)` })
  }

  // Trabajos sin entregar en el periodo más reciente con calificaciones
  const ultimo = valores.at(-1)
  if (ultimo) {
    const res = r.periodos.get(ultimo.p.id)
    if (res && res.ne >= 3)
      alertas.push({
        nivel: res.ne >= 5 ? 'alto' : 'medio',
        texto: `${res.ne} trabajos sin entregar en ${ultimo.p.nombre}`,
      })
  }

  if (valores.length >= 2) {
    const [a, b] = valores.slice(-2)
    if (a.v - b.v >= cfg.margenRiesgo)
      alertas.push({ nivel: 'medio', texto: `Bajó de ${formatear(a.v, cfg)} a ${formatear(b.v, cfg)}` })
  }
  return alertas
}
