// ─────────────────────────────────────────────────────────────
// resumen.ts — Las "cuentas" del panel de inicio (etapa 21).
// Son funciones puras: reciben datos y devuelven el resumen, sin
// tocar la base de datos ni la pantalla. Así son fáciles de probar.
// ─────────────────────────────────────────────────────────────
import type { Alumno, Asistencia, Clase, Grupo, Recordatorio } from '../db'
import { alertasDe, calcularGrupo, type DatosGrupo } from '../calificaciones/calculo'
import { fechaLarga } from '../calendario/calculo'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

// "Buenos días" hasta las 12, "Buenas tardes" hasta las 19, luego "Buenas noches"
export function saludo(hora: string): string {
  if (hora < '12:00') return 'Buenos días'
  if (hora < '19:00') return 'Buenas tardes'
  return 'Buenas noches'
}

// ── Clases de hoy ───────────────────────────────────────────

export type EstadoClase = 'terminada' | 'ahora' | 'siguiente' | 'despues'

export interface ClaseHoy {
  clase: Clase
  estado: EstadoClase
  listaHecha: boolean // ¿ya pasaste lista a su grupo hoy?
}

// Ordena las clases de un día y les pone su estado según la hora.
// "gruposConLista" = ids de los grupos a los que ya pasaste lista hoy.
export function clasesDeHoy(clases: Clase[], dia: number, ahora: string, gruposConLista: Set<number>): ClaseHoy[] {
  const delDia = clases.filter((c) => c.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio))
  let yaHaySiguiente = false
  return delDia.map((clase) => {
    let estado: EstadoClase
    if (ahora >= clase.fin) estado = 'terminada'
    else if (ahora >= clase.inicio) estado = 'ahora'
    else if (!yaHaySiguiente) {
      estado = 'siguiente'
      yaHaySiguiente = true
    } else estado = 'despues'
    return { clase, estado, listaHecha: clase.grupoId != null && gruposConLista.has(clase.grupoId) }
  })
}

// Si hoy no hay clases: ¿cuál es la próxima?
// "fecha" = hoy ("AAAA-MM-DD"). Etapa 33: "libre" dice si una fecha es día
// sin clase (vacaciones, festivo…); esos días se saltan. Busca hasta 60 días.
export function proximaClase(
  clases: Clase[],
  fecha: string,
  libre: (fecha: string) => boolean = () => false,
): { clase: Clase; diaNombre: string } | null {
  if (clases.length === 0) return null
  for (let i = 1; i <= 60; i++) {
    const f = sumarDias(fecha, i)
    const dia = new Date(f + 'T12:00').getDay()
    const delDia = clases.filter((c) => c.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio))
    if (delDia.length === 0 || libre(f)) continue
    const diaNombre =
      i === 1
        ? 'mañana'
        : i < 7
          ? DIAS[dia]
          : `el ${fechaLarga(f)}`
    return { clase: delDia[0], diaNombre }
  }
  return null
}

// ── Pasar lista pendiente ───────────────────────────────────

// Grupos que hoy YA tuvieron clase (empezó) y todavía no tienen lista.
// Un grupo con dos clases en el día aparece una sola vez.
export function listasPendientes(hoyClases: ClaseHoy[], grupos: Grupo[]): Grupo[] {
  const ids = new Set<number>()
  for (const c of hoyClases)
    if (c.clase.grupoId != null && !c.listaHecha && (c.estado === 'ahora' || c.estado === 'terminada'))
      ids.add(c.clase.grupoId)
  return grupos.filter((g) => ids.has(g.id))
}

// ── Faltaron hoy (etapa 26) ─────────────────────────────────

export interface FaltasGrupo {
  grupo: Grupo
  alumnos: { alumno: Alumno; avisado: boolean }[] // avisado = ya le mandaste aviso hoy
}

// Quién tiene "ausente" hoy, agrupado por grupo (en el orden de "grupos").
//   asistenciasHoy: las asistencias de HOY (de todos los grupos)
//   avisadosHoy: ids de los alumnos a cuyos papás ya avisaste hoy
export function faltasDeHoy(
  asistenciasHoy: Asistencia[],
  alumnos: Alumno[],
  grupos: Grupo[],
  avisadosHoy: Set<number>,
): FaltasGrupo[] {
  const ausentes = new Set(asistenciasHoy.filter((a) => a.estado === 'ausente').map((a) => a.alumnoId))
  const resultado: FaltasGrupo[] = []
  for (const grupo of grupos) {
    const lista = alumnos
      .filter((a) => a.grupoId === grupo.id && ausentes.has(a.id))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((alumno) => ({ alumno, avisado: avisadosHoy.has(alumno.id) }))
    if (lista.length) resultado.push({ grupo, alumnos: lista })
  }
  return resultado
}

// ── Recordatorios ───────────────────────────────────────────

// Suma días a una fecha "AAAA-MM-DD" (hora local, sin líos de zona horaria)
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(fecha + 'T12:00')
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ResumenRecordatorios {
  atrasados: Recordatorio[]
  hoy: Recordatorio[]
  proximos: Recordatorio[] // de mañana a 7 días
}

export function resumenRecordatorios(todos: Recordatorio[], hoy: string): ResumenRecordatorios {
  const limite = sumarDias(hoy, 7)
  const pendientes = todos
    .filter((r) => !r.hecho)
    .sort((a, b) => (a.fecha + (a.hora ?? '')).localeCompare(b.fecha + (b.hora ?? '')))
  return {
    atrasados: pendientes.filter((r) => r.fecha < hoy),
    hoy: pendientes.filter((r) => r.fecha === hoy),
    proximos: pendientes.filter((r) => r.fecha > hoy && r.fecha <= limite),
  }
}

// ── Alertas de calificaciones ───────────────────────────────

export interface AlertasGrupo {
  grupo: Grupo
  altas: number // alumnos con al menos una alerta roja
  medias: number // alumnos solo con alertas amarillas
  nombres: string[] // los más urgentes primero (máximo 3)
}

// Usa el MISMO motor de la pestaña 🚨 Alertas (calculo.ts), grupo por grupo.
export function alertasPorGrupo(
  grupo: Grupo,
  alumnos: { id: number; nombre: string }[],
  datos: DatosGrupo,
): AlertasGrupo | null {
  const resultados = calcularGrupo(alumnos.map((a) => a.id), datos)
  const conAlerta = alumnos
    .map((a) => {
      const alertas = alertasDe(resultados.get(a.id)!, datos.periodos, datos.cfg)
      const altas = alertas.filter((x) => x.nivel === 'alto').length
      return { nombre: a.nombre, alertas: alertas.length, altas }
    })
    .filter((x) => x.alertas > 0)
    .sort((x, y) => y.altas * 10 + y.alertas - (x.altas * 10 + x.alertas))
  if (conAlerta.length === 0) return null
  const altas = conAlerta.filter((x) => x.altas > 0).length
  return {
    grupo,
    altas,
    medias: conAlerta.length - altas,
    nombres: conAlerta.slice(0, 3).map((x) => x.nombre),
  }
}
