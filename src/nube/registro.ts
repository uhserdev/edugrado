// ─────────────────────────────────────────────────────────────
// nube/registro.ts — Anota cada cambio que haces en Dexie.
//
// Usamos los "hooks" de Dexie: funciones que Dexie llama solas
// cada vez que se crea, cambia o borra un registro.
//   • Al crear o cambiar: ponemos _mod = hora del cambio y _pend = 1
//     ("pendiente de subir").
//   • Al borrar: lo anotamos en la tabla "borrados".
// Así, al sincronizar, sabemos exactamente qué subir.
//
// Los cambios que vienen DE la nube se guardan dentro de una
// transacción marcada con marcarNube(): esos no se anotan
// (si no, los volveríamos a subir sin fin).
// ─────────────────────────────────────────────────────────────
import type { Table, Transaction } from 'dexie'
import { db } from '../db'

// Tablas que viajan a la nube.
// Etapa 20: también "agendas" y "anotaciones". De la agenda solo viajan
// sus datos (nombre, páginas…); el archivo PDF va aparte, a Supabase
// Storage (ver nube/pdfs.ts).
export const TABLAS_SINC = [
  'grupos',
  'alumnos',
  'asistencias',
  'clases',
  'recordatorios',
  'configCalif',
  'periodos',
  'criterios',
  'actividades',
  'notas',
  'participaciones',
  'rubricas',
  'evalRubricas',
  'agendas',
  'anotaciones',
  'planeaciones', // etapa 22
  'contactos', // etapa 23
  'avisos',
  'plantillasAviso',
  'diario', // etapa 29
  'calendario', // etapa 33
  'evidencias', // etapa 35 (la foto completa va aparte: nube/fotos.ts)
] as const

// Campos que agregamos a cada registro sincronizado
export interface Marcas {
  _mod?: number // cuándo cambió por última vez (milisegundos)
  _pend?: 0 | 1 // 1 = falta subirlo a la nube
}

// Transacciones que escriben datos que llegaron de la nube
const deLaNube = new WeakSet<Transaction>()
export function marcarNube(tx: Transaction) {
  deLaNube.add(tx)
}

// Ids nuevos que no chocan entre dispositivos.
// Antes eran 1, 2, 3…: si tu teléfono y tu PC creaban un grupo a la vez,
// los dos serían el "1". Ahora usamos la hora en microsegundos + azar,
// ej. 1797724432857123. Siguen siendo números, así que nada más cambia.
let ultimoId = 0
export function nuevoId(): number {
  const base = Date.now() * 1000 + Math.floor(Math.random() * 1000)
  ultimoId = Math.max(ultimoId + 1, base)
  return ultimoId
}

// La llave de un registro. Casi siempre es "id", pero las anotaciones
// usan una llave doble: [agendaId, pagina] (etapa 20).
export function llaveDe(t: Table, fila: Record<string, unknown>): unknown {
  const ruta = t.schema.primKey.keyPath
  return Array.isArray(ruta) ? ruta.map((campo) => fila[campo]) : fila[ruta as string]
}

// Llave de un registro escrita como texto (para la nube), ej. "15" o "[15,2]"
export function claveTexto(t: Table, fila: Record<string, unknown>): string {
  return JSON.stringify(llaveDe(t, fila))
}

// Campos que se quedan SOLO en este aparato y nunca suben a la nube:
// el archivo PDF (va a Storage), la foto de una evidencia (etapa 35,
// también va a Storage) y los que empiezan con "_".
export const esCampoLocal = (campo: string) => campo === 'archivo' || campo === 'foto' || campo.startsWith('_')

// ¿Es la actualización de la base de datos (db.version(...).upgrade)?
// Ahí ponemos las marcas a mano, así que los hooks no deben hacer nada.
const enActualizacion = (tx: Transaction) => tx.idbtrans?.mode === 'versionchange'

// Avisar a quien escuche (la sincronización) que hubo un cambio local
const escuchas = new Set<() => void>()
export function alCambiarLocal(fn: () => void) {
  escuchas.add(fn)
  return () => escuchas.delete(fn)
}
const avisar = () => escuchas.forEach((fn) => fn())

for (const nombre of TABLAS_SINC) {
  const t = db.table(nombre)
  const idAutomatico = t.schema.primKey.auto // true si la tabla usa "++id"
  const esAgenda = nombre === 'agendas'

  t.hook('creating', function (llave, fila, tx) {
    if (deLaNube.has(tx) || enActualizacion(tx)) return
    const ahora = Date.now()
    fila._mod = ahora
    fila._pend = 1
    if (idAutomatico && llave === undefined) fila.id = nuevoId()
    // Etapa 20: una agenda nueva trae su PDF → versión nueva del archivo
    if (esAgenda && fila.archivo) fila.archivoVer = fila._tengo = ahora
    tx.on('complete', avisar)
  })

  t.hook('updating', function (cambios, _llave, _fila, tx) {
    if (deLaNube.has(tx) || enActualizacion(tx)) return
    tx.on('complete', avisar)
    const ahora = Date.now()
    // Etapa 20: si cambió el PDF (agregaste o quitaste una página), su versión también
    if (esAgenda && 'archivo' in (cambios as object)) {
      return { _mod: ahora, _pend: 1, archivoVer: ahora, _tengo: ahora }
    }
    return { _mod: ahora, _pend: 1 } // Dexie suma esto a los cambios
  })

  t.hook('deleting', function (_llave, fila, tx) {
    if (deLaNube.has(tx) || enActualizacion(tx)) return
    // Etapa 27: si borras algo que no existe (ej. los contactos de un alumno que
    // no tenía), Dexie llama aquí sin registro. No hay nada que anotar.
    if (!fila) return
    const clave = claveTexto(t, fila)
    const mod = Date.now()
    // Se anota cuando la transacción termina bien (si falla, no se borró nada)
    tx.on('complete', () => {
      db.borrados.put({ tabla: nombre, clave, mod }).then(avisar)
    })
  })
}
