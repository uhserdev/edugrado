// ─────────────────────────────────────────────────────────────
// datos.ts — Lee de la base de datos todo lo que necesita la
// pantalla de calificaciones y lo pasa por calculo.ts.
// También tiene las plantillas para configurar un grupo rápido.
// ─────────────────────────────────────────────────────────────
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Criterio, type Periodo } from '../db'
import { calcularGrupo, configPorDefecto, type DatosGrupo, type ResultadoAlumno } from './calculo'

// Un "hook" propio: junta varias consultas en vivo en una sola.
// Si cambia cualquier nota, asistencia o criterio, todo se recalcula solo.
export function useCalif(grupoId: number) {
  const grupo = useLiveQuery(() => db.grupos.get(grupoId), [grupoId])
  const alumnos = useLiveQuery(
    () => db.alumnos.where('grupoId').equals(grupoId).sortBy('nombre'),
    [grupoId],
  )
  const datos = useLiveQuery(async (): Promise<DatosGrupo | null> => {
    const cfg = await db.configCalif.get(grupoId)
    if (!cfg) return null
    const [periodos, criterios, actividades, notas, asistencias, participaciones] =
      await Promise.all([
        db.periodos.where('grupoId').equals(grupoId).sortBy('orden'),
        db.criterios.where('grupoId').equals(grupoId).sortBy('orden'),
        db.actividades.where('grupoId').equals(grupoId).sortBy('fecha'),
        db.notas.where('grupoId').equals(grupoId).toArray(),
        db.asistencias.where('grupoId').equals(grupoId).toArray(),
        db.participaciones.where('grupoId').equals(grupoId).toArray(),
      ])
    return { cfg, periodos, criterios, actividades, notas, asistencias, participaciones }
  }, [grupoId])

  // useMemo: solo recalcula cuando cambian los datos (no en cada dibujo)
  const resultados = useMemo(
    () => (datos && alumnos ? calcularGrupo(alumnos.map((a) => a.id), datos) : null),
    [datos, alumnos],
  )

  const cargando = grupo === undefined || alumnos === undefined || datos === undefined
  return { cargando, grupo, alumnos: alumnos ?? [], datos, resultados }
}

// ── Plantillas ──────────────────────────────────────────────

export const plantillasPeriodos: { nombre: string; periodos: string[] }[] = [
  { nombre: '3 trimestres (SEP básica)', periodos: ['Trimestre 1', 'Trimestre 2', 'Trimestre 3'] },
  { nombre: '5 bimestres', periodos: ['Bimestre 1', 'Bimestre 2', 'Bimestre 3', 'Bimestre 4', 'Bimestre 5'] },
  { nombre: '3 parciales (semestre)', periodos: ['Parcial 1', 'Parcial 2', 'Parcial 3'] },
  { nombre: '2 semestres', periodos: ['Semestre 1', 'Semestre 2'] },
  { nombre: '1 solo periodo', periodos: ['Curso'] },
]

type CriterioNuevo = Omit<Criterio, 'id' | 'grupoId' | 'orden'>

export const colores = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0891b2', '#db2777', '#4b5563']

export const plantillasCriterios: { nombre: string; criterios: CriterioNuevo[] }[] = [
  {
    nombre: 'Equilibrada',
    criterios: [
      { nombre: 'Examen', peso: 40, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[0] },
      { nombre: 'Tareas', peso: 20, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[1] },
      { nombre: 'Trabajos en clase', peso: 20, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[2] },
      { nombre: 'Participación', peso: 10, tipo: 'participacion', modo: 'promedio', meta: 10, color: colores[3] },
      { nombre: 'Asistencia', peso: 10, tipo: 'asistencia', modo: 'promedio', meta: 0, color: colores[5] },
    ],
  },
  {
    nombre: 'Por proyectos (NEM)',
    criterios: [
      { nombre: 'Proyecto', peso: 40, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[3] },
      { nombre: 'Evidencias / portafolio', peso: 30, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[1] },
      { nombre: 'Examen', peso: 20, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[0] },
      { nombre: 'Participación', peso: 10, tipo: 'participacion', modo: 'promedio', meta: 10, color: colores[2] },
    ],
  },
  {
    nombre: 'Examen fuerte',
    criterios: [
      { nombre: 'Examen', peso: 60, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[0] },
      { nombre: 'Tareas', peso: 30, tipo: 'actividades', modo: 'promedio', meta: 0, color: colores[1] },
      { nombre: 'Asistencia', peso: 10, tipo: 'asistencia', modo: 'promedio', meta: 0, color: colores[5] },
    ],
  },
]

export async function crearConfiguracion(
  grupoId: number,
  escala: number,
  periodos: string[],
  criterios: CriterioNuevo[],
) {
  const cfg = configPorDefecto(grupoId)
  if (escala === 100) {
    cfg.escala = 100
    cfg.minimo = 60
    cfg.minimoReportable = 50
    cfg.margenRiesgo = 10
    cfg.redondeo = 'redondear0'
  }
  // Una "transacción": o se guarda todo, o nada (si algo falla)
  await db.transaction('rw', db.configCalif, db.periodos, db.criterios, async () => {
    await db.configCalif.put(cfg)
    await db.periodos.bulkAdd(periodos.map((nombre, i) => ({ grupoId, nombre, orden: i + 1 })))
    await db.criterios.bulkAdd(criterios.map((c, i) => ({ ...c, grupoId, orden: i + 1 })))
  })
}

// Borrar un periodo también borra sus actividades, notas y participaciones
export async function borrarPeriodo(p: Periodo) {
  await db.transaction('rw', [db.periodos, db.actividades, db.notas, db.participaciones, db.evalRubricas], async () => {
    const acts = await db.actividades.where('periodoId').equals(p.id).primaryKeys()
    await db.notas.where('actividadId').anyOf(acts).delete()
    await db.evalRubricas.where('actividadId').anyOf(acts).delete()
    await db.actividades.bulkDelete(acts)
    await db.participaciones.where('periodoId').equals(p.id).delete()
    await db.periodos.delete(p.id)
  })
}

export async function borrarCriterio(c: Criterio) {
  await db.transaction('rw', [db.criterios, db.actividades, db.notas, db.evalRubricas], async () => {
    const acts = await db.actividades.where('criterioId').equals(c.id).primaryKeys()
    await db.notas.where('actividadId').anyOf(acts).delete()
    await db.evalRubricas.where('actividadId').anyOf(acts).delete()
    await db.actividades.bulkDelete(acts)
    await db.criterios.delete(c.id)
  })
}

export async function borrarActividad(id: number) {
  await db.transaction('rw', db.actividades, db.notas, db.evalRubricas, async () => {
    await db.notas.where('actividadId').equals(id).delete()
    await db.evalRubricas.where('actividadId').equals(id).delete() // etapa 17
    await db.actividades.delete(id)
  })
}

// Guarda (o borra) la nota de un alumno en una actividad
export async function guardarNota(
  grupoId: number,
  actividadId: number,
  alumnoId: number,
  nota: { valor?: number; marca?: 'NE' | 'EX' } | null,
) {
  const previa = await db.notas.where({ actividadId, alumnoId }).first()
  if (!nota) {
    if (previa) await db.notas.delete(previa.id)
    return
  }
  // put() reemplaza el registro completo (así una "NE" vieja no se queda pegada)
  const nueva = { grupoId, actividadId, alumnoId, valor: nota.valor, marca: nota.marca }
  if (previa) await db.notas.put({ ...nueva, id: previa.id })
  else await db.notas.add(nueva)
}

// Periodo "actual": el que contiene la fecha de hoy, o el último con actividades
export function periodoInicial(periodos: Periodo[], conActividades: Set<number>, hoy: string) {
  const porFecha = periodos.find((p) => p.inicio && p.fin && hoy >= p.inicio && hoy <= p.fin)
  if (porFecha) return porFecha.id
  const usados = periodos.filter((p) => conActividades.has(p.id))
  return (usados.at(-1) ?? periodos[0])?.id
}

// Tipos de ayuda para las pantallas
export type Calif = ReturnType<typeof useCalif>
// "Listo" = ya tiene configuración y resultados calculados
export type CalifListo = Calif & { datos: DatosGrupo; resultados: Map<number, ResultadoAlumno> }
