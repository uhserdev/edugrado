// ─────────────────────────────────────────────────────────────
// asistencia/datos.ts — Quitar una lista completa (etapa 33, mejora).
// Sirve cuando pasaste lista por error en un día sin clase (festivo,
// vacaciones, Consejo Técnico…) o en una fecha equivocada.
// Como las asistencias se sincronizan, borrarlas también las borra de
// tus otros aparatos (la sincronización anota cada borrado).
// ─────────────────────────────────────────────────────────────
import { db, type Asistencia } from '../db'

// Borra TODAS las marcas de un grupo en una fecha. Devuelve lo que borró,
// para poder deshacerlo (restaurarLista) si te equivocaste.
export async function quitarLista(grupoId: number, fecha: string): Promise<Asistencia[]> {
  return db.transaction('rw', db.asistencias, async () => {
    const marcas = await db.asistencias.where({ grupoId, fecha }).toArray()
    // bulkDelete con los ids (y no .delete() de la búsqueda) para que la
    // sincronización vea cada borrado
    await db.asistencias.bulkDelete(marcas.map((m) => m.id))
    return marcas
  })
}

// Deshacer: vuelve a poner las marcas (con ids nuevos, como si las pasaras otra vez)
export async function restaurarLista(marcas: Asistencia[]) {
  await db.asistencias.bulkAdd(marcas.map(({ id: _id, ...m }) => m as Asistencia))
}
