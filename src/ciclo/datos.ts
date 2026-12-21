// ─────────────────────────────────────────────────────────────
// ciclo/datos.ts — Cerrar el ciclo escolar (etapa 28).
//
// Nada se borra: los grupos viejos se ARCHIVAN (archivado = 1) con
// todas sus listas, calificaciones, avisos y diario. Para los grupos
// que pasan de grado contigo se crea un grupo NUEVO con los mismos
// alumnos (registros nuevos que recuerdan al viejo con "anteriorId").
// Así el ciclo pasado queda intacto para consultar, y el nuevo
// empieza limpio.
//
// Todo pasa en UNA transacción: o se hace completo, o no se hace nada.
// ─────────────────────────────────────────────────────────────
import { db, type Clase, type Criterio, type Periodo } from '../db'
import { nuevoId } from '../nube/registro'
import type { DecisionGrupo } from './calculo'

export interface OpcionesCierre {
  ciclo: string // "2025-2026": el ciclo que termina
  decisiones: DecisionGrupo[]
  copiarEvaluacion: boolean // copiar criterios, periodos y configuración al grupo nuevo
  horario: 'mover' | 'quitar' // clases del horario: al grupo nuevo, o quitarlas
}

export interface ResultadoCierre {
  archivados: number
  nuevos: number
  alumnos: number
  clasesMovidas: number
  clasesQuitadas: number
}

export async function cerrarCiclo(o: OpcionesCierre): Promise<ResultadoCierre> {
  const r: ResultadoCierre = { archivados: 0, nuevos: 0, alumnos: 0, clasesMovidas: 0, clasesQuitadas: 0 }
  const tablas = [db.grupos, db.alumnos, db.contactos, db.configCalif, db.criterios, db.periodos, db.clases]
  await db.transaction('rw', tablas, async () => {
    for (const d of o.decisiones) {
      if (!d.cerrar) continue
      const viejo = await db.grupos.get(d.grupoId)
      if (!viejo || viejo.archivado) continue

      // 1) El grupo nuevo, con los alumnos que pasan
      let nuevoGrupo: number | undefined
      if (d.pasa) {
        nuevoGrupo = nuevoId()
        await db.grupos.add({ id: nuevoGrupo, nombre: d.destino.trim() })
        r.nuevos++
        const quedan = new Set(d.quedan)
        const alumnos = (await db.alumnos.where('grupoId').equals(d.grupoId).toArray()).filter((a) => !quedan.has(a.id))
        for (const a of alumnos) {
          const id = nuevoId()
          await db.alumnos.add({ id, grupoId: nuevoGrupo, nombre: a.nombre, anteriorId: a.id })
          // Sus papás siguen siendo sus papás: copiamos los contactos
          const c = await db.contactos.get(a.id)
          if (c) await db.contactos.put({ alumnoId: id, grupoId: nuevoGrupo, tutores: structuredClone(c.tutores) })
          r.alumnos++
        }

        // 2) Cómo evalúas (opcional): mismos criterios y periodos, sin actividades ni fechas
        if (o.copiarEvaluacion) {
          const cfg = await db.configCalif.get(d.grupoId)
          if (cfg) await db.configCalif.put({ ...cfg, grupoId: nuevoGrupo })
          const criterios: Criterio[] = await db.criterios.where('grupoId').equals(d.grupoId).toArray()
          for (const c of criterios) await db.criterios.add({ ...c, id: nuevoId(), grupoId: nuevoGrupo })
          const periodos: Periodo[] = await db.periodos.where('grupoId').equals(d.grupoId).toArray()
          // Las fechas eran del ciclo pasado: las quitamos (las pones de nuevo en ⚙️ Configurar)
          for (const p of periodos)
            await db.periodos.add({ id: nuevoId(), grupoId: nuevoGrupo, nombre: p.nombre, orden: p.orden })
        }
      }

      // 3) El horario: que el grupo viejo no siga apareciendo en "Hoy" ni en los avisos
      const clases: Clase[] = await db.clases.toArray()
      for (const c of clases.filter((c) => c.grupoId === d.grupoId)) {
        if (nuevoGrupo && o.horario === 'mover') {
          await db.clases.update(c.id, { grupoId: nuevoGrupo })
          r.clasesMovidas++
        } else {
          await db.clases.delete(c.id)
          r.clasesQuitadas++
        }
      }

      // 4) Archivar el grupo viejo (con TODO su historial)
      await db.grupos.update(d.grupoId, { archivado: 1, ciclo: o.ciclo.trim(), siguienteId: nuevoGrupo })
      r.archivados++
    }
  })
  return r
}

// Regresar un grupo archivado al ciclo actual (por si te equivocaste).
// No borra el grupo nuevo que se haya creado: ese lo decides tú.
export async function reactivarGrupo(id: number) {
  await db.grupos.update(id, { archivado: 0 })
}
