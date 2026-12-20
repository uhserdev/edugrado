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

// Tablas que viajan a la nube. Los PDF de la agenda (agendas y
// anotaciones) se quedan en el dispositivo: son archivos pesados.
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

// Llave de un registro escrita como texto (para la nube)
export function claveTexto(t: Table, fila: Record<string, unknown>): string {
  return JSON.stringify(fila[t.schema.primKey.keyPath as string])
}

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

  t.hook('creating', function (llave, fila, tx) {
    if (deLaNube.has(tx)) return
    fila._mod = Date.now()
    fila._pend = 1
    if (idAutomatico && llave === undefined) fila.id = nuevoId()
    tx.on('complete', avisar)
  })

  t.hook('updating', function (_cambios, _llave, _fila, tx) {
    if (deLaNube.has(tx)) return
    tx.on('complete', avisar)
    return { _mod: Date.now(), _pend: 1 } // Dexie suma esto a los cambios
  })

  t.hook('deleting', function (_llave, fila, tx) {
    if (deLaNube.has(tx)) return
    const clave = claveTexto(t, fila)
    const mod = Date.now()
    // Se anota cuando la transacción termina bien (si falla, no se borró nada)
    tx.on('complete', () => {
      db.borrados.put({ tabla: nombre, clave, mod }).then(avisar)
    })
  })
}
