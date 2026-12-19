// ─────────────────────────────────────────────────────────────
// datos.ts — Guardar y leer rúbricas y evaluaciones en Dexie.
// Regla importante: cada vez que evalúas con rúbrica, también se
// guarda la nota normal (tabla "notas"). Así promedios, boletas
// y alertas funcionan igual que con una nota escrita a mano.
// ─────────────────────────────────────────────────────────────
import { db, hoy, type Actividad, type Alumno, type Rubrica } from '../db'
import { guardarNota } from '../calificaciones/datos'
import { entregarArchivo } from '../archivos'
import { calcularRubrica, notaDesdePct } from './calculo'

export type RubricaNueva = Omit<Rubrica, 'id' | 'creada'>

export async function crearRubrica(r: RubricaNueva): Promise<number> {
  return db.rubricas.add({ ...r, creada: hoy() })
}

// Guarda los cambios y vuelve a calcular las notas que ya usaban esta rúbrica
export async function guardarRubrica(r: Rubrica) {
  await db.rubricas.put(r)
  return recalcularNotas(r)
}

export async function duplicarRubrica(r: Rubrica): Promise<number> {
  const { id: _id, ...resto } = r
  return crearRubrica({ ...structuredClone(resto), nombre: `${r.nombre} (copia)` })
}

// Cuántas actividades y evaluaciones usan la rúbrica (para avisar antes de borrar)
export async function usoRubrica(rubricaId: number) {
  const evaluaciones = await db.evalRubricas.where('rubricaId').equals(rubricaId).count()
  const actividades = await db.actividades.filter((a) => a.rubricaId === rubricaId).count()
  return { actividades, evaluaciones }
}

// Borrar una rúbrica: las actividades se quedan SIN rúbrica, pero
// sus notas se conservan (ya están guardadas como notas normales).
export async function borrarRubrica(rubricaId: number) {
  await db.transaction('rw', db.rubricas, db.evalRubricas, db.actividades, async () => {
    await db.evalRubricas.where('rubricaId').equals(rubricaId).delete()
    await db.actividades
      .filter((a) => a.rubricaId === rubricaId)
      .modify((a) => {
        delete a.rubricaId
      })
    await db.rubricas.delete(rubricaId)
  })
}

// Guarda la evaluación de un alumno y su nota (las dos juntas o ninguna)
export async function guardarEvaluacion(
  actividad: Actividad,
  rubrica: Rubrica,
  alumnoId: number,
  elecciones: Record<string, string>,
  comentario: string,
) {
  const res = calcularRubrica(rubrica, elecciones)
  await db.transaction('rw', db.evalRubricas, db.notas, async () => {
    const previa = await db.evalRubricas.where({ actividadId: actividad.id, alumnoId }).first()
    const nueva = {
      grupoId: actividad.grupoId,
      actividadId: actividad.id,
      alumnoId,
      rubricaId: rubrica.id,
      elecciones,
      comentario: comentario.trim(),
    }
    if (previa) await db.evalRubricas.put({ ...nueva, id: previa.id })
    else await db.evalRubricas.add(nueva)
    const nota = res.pct == null ? null : { valor: notaDesdePct(res.pct, actividad.max) }
    await guardarNota(actividad.grupoId, actividad.id, alumnoId, nota)
  })
}

// Quita la evaluación con rúbrica (por ejemplo, si marcas NE o EX)
export async function borrarEvaluacion(actividadId: number, alumnoId: number) {
  await db.evalRubricas.where({ actividadId, alumnoId }).delete()
}

// Si editas la rúbrica (pesos, puntos…), las notas ya guardadas se
// recalculan con los mismos niveles elegidos. Devuelve cuántas cambió.
export async function recalcularNotas(r: Rubrica): Promise<number> {
  const evals = await db.evalRubricas.where('rubricaId').equals(r.id).toArray()
  let cambios = 0
  for (const e of evals) {
    const act = await db.actividades.get(e.actividadId)
    if (!act) continue
    const res = calcularRubrica(r, e.elecciones)
    if (res.pct == null) continue
    const valor = notaDesdePct(res.pct, act.max)
    const nota = await db.notas.where({ actividadId: act.id, alumnoId: e.alumnoId }).first()
    if (nota?.valor === valor && !nota.marca) continue
    await guardarNota(act.grupoId, act.id, e.alumnoId, { valor })
    cambios++
  }
  return cambios
}

// ── PDF (con carga diferida, igual que las boletas) ─────────

// Rúbrica en blanco para imprimir y dar a los alumnos
export async function descargarRubricaEnBlanco(r: Rubrica) {
  const { crearPdfRubrica } = await import('../reportes/rubrica')
  const blob = await crearPdfRubrica(r, [])
  await entregarArchivo(blob, `Rúbrica ${r.nombre}.pdf`)
}

// Rúbrica evaluada: una hoja por alumno con sus niveles marcados
export async function descargarRubricasEvaluadas(
  r: Rubrica,
  actividad: Actividad,
  nombreGrupo: string,
  alumnos: Alumno[],
) {
  const evals = await db.evalRubricas.where('actividadId').equals(actividad.id).toArray()
  const porAlumno = new Map(evals.map((e) => [e.alumnoId, e]))
  const hojas = alumnos
    .filter((a) => porAlumno.has(a.id))
    .map((a) => ({ alumno: a, evaluacion: porAlumno.get(a.id)! }))
  if (hojas.length === 0) return false
  const { crearPdfRubrica } = await import('../reportes/rubrica')
  const blob = await crearPdfRubrica(r, hojas, { actividad, grupo: nombreGrupo })
  const nombre = hojas.length === 1 ? `${actividad.nombre} ${hojas[0].alumno.nombre}` : `${actividad.nombre} ${nombreGrupo}`
  await entregarArchivo(blob, `Rúbrica ${nombre}.pdf`)
  return true
}
