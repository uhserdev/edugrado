// ─────────────────────────────────────────────────────────────
// planeaciones/datos.ts — Guardar, copiar, borrar y descargar
// planeaciones (etapa 22). Aquí sí tocamos la base de datos.
// La sincronización con la nube es automática: la tabla está en
// TABLAS_SINC (nube/registro.ts), así que no hay nada extra que hacer.
// ─────────────────────────────────────────────────────────────
import { db, type Clase, type Planeacion } from '../db'
import { entregarArchivo } from '../archivos'
import { leerEncabezado } from '../reportes/encabezado'
import { datosDeClase, tituloDe } from './calculo'

export type DatosPlaneacion = Omit<Planeacion, 'id'>

// Crea (sin id) o actualiza (con id). Devuelve el id.
export async function guardarPlaneacion(datos: DatosPlaneacion, id?: number): Promise<number> {
  if (id != null) {
    await db.planeaciones.update(id, datos)
    return id
  }
  return db.planeaciones.add(datos as Planeacion)
}

// Copia una planeación a otra fecha (y opcionalmente a otra clase).
// La copia empieza como "no impartida" y sin observaciones.
export async function duplicarPlaneacion(p: Planeacion, fecha: string, clase?: Clase): Promise<number> {
  const { id: _viejo, ...resto } = p
  const copia: DatosPlaneacion = { ...resto, fecha, impartida: 0, observaciones: '' }
  if (clase) Object.assign(copia, datosDeClase(clase))
  return db.planeaciones.add(copia as Planeacion)
}

// Etapa 26: guarda de golpe las copias de una semana (ver copiarSemana
// en calculo.ts). En una "transacción": se guardan todas o ninguna.
export async function guardarCopias(nuevas: DatosPlaneacion[]): Promise<number> {
  await db.transaction('rw', db.planeaciones, async () => {
    for (const p of nuevas) await db.planeaciones.add(p as Planeacion)
  })
  return nuevas.length
}

export async function borrarPlaneacion(id: number) {
  await db.planeaciones.delete(id)
}

// Descarga una o varias planeaciones en un PDF (una por hoja).
// pdf-lib se carga solo cuando hace falta (import diferido).
export async function descargarPlaneaciones(planes: Planeacion[], nombreArchivo?: string) {
  if (planes.length === 0) return
  const { crearPdfPlaneaciones } = await import('../reportes/planeacion')
  const grupos = new Map((await db.grupos.toArray()).map((g) => [g.id, g.nombre]))
  const blob = await crearPdfPlaneaciones(planes, grupos, leerEncabezado())
  const nombre = nombreArchivo ?? `Planeación ${tituloDe(planes[0])} ${planes[0].fecha}`
  await entregarArchivo(blob, `${nombre}.pdf`)
}
