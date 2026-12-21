// ─────────────────────────────────────────────────────────────
// calendario/datos.ts — Guardar y leer el calendario escolar (etapa 33).
// La tabla "calendario" está en TABLAS_SINC (nube/registro.ts): lo que
// captures aquí llega a tus otros aparatos y a las notificaciones push.
// ─────────────────────────────────────────────────────────────
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type EventoCalendario } from '../db'
import { faltantes } from './calculo'
import type { CalendarioOficial } from './sep'

// Todos los eventos, ordenados por fecha. undefined mientras carga.
export function useCalendario(): EventoCalendario[] | undefined {
  return useLiveQuery(() => db.calendario.orderBy('inicio').toArray())
}

// Precarga un calendario oficial. Solo agrega lo que te falta, así que
// no duplica nada aunque lo cargues dos veces, y respeta lo que ya
// cambiaste o agregaste tú. Devuelve cuántos eventos agregó.
export async function cargarOficial(cal: CalendarioOficial): Promise<number> {
  return db.transaction('rw', db.calendario, async () => {
    const tengo = await db.calendario.toArray()
    const nuevos = faltantes(cal.eventos, tengo)
    // "as" porque el id lo pone la base de datos (o la nube: nuevoId())
    await db.calendario.bulkAdd(nuevos as EventoCalendario[])
    return nuevos.length
  })
}

// Guarda un evento nuevo (sin id) o cambia uno que ya existe
export async function guardarEvento(e: Omit<EventoCalendario, 'id'> & { id?: number }) {
  const { id, ...campos } = { ...e, nombre: e.nombre.trim() }
  // "update" (no "put") para que la sincronización anote el cambio
  if (id != null) await db.calendario.update(id, campos)
  else await db.calendario.add(campos as EventoCalendario)
}

export async function borrarEvento(id: number) {
  await db.calendario.delete(id)
}

// Borra todos los eventos que vinieron de un calendario oficial (para
// volver a empezar). Los que agregaste tú no se tocan.
export async function quitarOficiales(): Promise<number> {
  const ids = (await db.calendario.toArray()).filter((e) => e.sep === 1).map((e) => e.id)
  await db.calendario.bulkDelete(ids)
  return ids.length
}
