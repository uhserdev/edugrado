// ─────────────────────────────────────────────────────────────
// respaldo/datos.ts — Crear y restaurar el respaldo (etapa 27).
//
// CREAR: leemos TODAS las tablas de Dexie (menos "borrados", que es
// solo para la nube), más tus ajustes de localStorage, y lo
// entregamos como un archivo .json.
//
// RESTAURAR, dos formas:
//   • "reemplazar": lo que tienes queda IGUAL al respaldo (lo que no
//     viene en el respaldo se borra).
//   • "combinar": solo se agrega lo que te falta; nada se borra ni
//     se cambia. Sirve para recuperar algo que borraste por error.
// Los hooks de nube/registro.ts siguen activos: si tienes cuenta,
// lo restaurado se sube solo y llega a tus otros aparatos.
// ─────────────────────────────────────────────────────────────
import type { Table } from 'dexie'
import { db, hoy } from '../db'
import { entregarArchivo } from '../archivos'
import { llaveDe } from '../nube/registro'
import {
  VERSION_RESPALDO,
  esAjusteRespaldable,
  leerRespaldo,
  nombreArchivo,
  sinMarcas,
  type Respaldo,
} from './formato'

// Todas las tablas con datos tuyos (la de "borrados" es de la nube)
const tablasDeDatos = () => db.tables.filter((t) => t.name !== 'borrados')

// ── Blob ↔ texto (los PDF de la agenda) ─────────────────────

async function blobATexto(b: Blob): Promise<{ $blob: string; tipo: string }> {
  const bytes = new Uint8Array(await b.arrayBuffer())
  let bin = ''
  // De a pedazos: String.fromCharCode con millones de datos de golpe truena
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { $blob: btoa(bin), tipo: b.type }
}

function textoABlob(v: { $blob: string; tipo?: string }): Blob {
  const bin = atob(v.$blob)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: v.tipo || 'application/octet-stream' })
}

const esBlobEnTexto = (v: unknown): v is { $blob: string; tipo?: string } =>
  !!v && typeof v === 'object' && typeof (v as { $blob?: unknown }).$blob === 'string'

// ── Crear ────────────────────────────────────────────────────

export async function crearRespaldo(): Promise<Respaldo> {
  const tablas: Respaldo['tablas'] = {}
  // Una sola transacción de lectura: todo sale del MISMO momento
  const leidas = await db.transaction('r', tablasDeDatos(), () =>
    Promise.all(tablasDeDatos().map(async (t) => [t.name, await t.toArray()] as const)),
  )
  // Los Blob se convierten FUERA de la transacción (Dexie la cerraría al esperar otra cosa)
  for (const [nombre, filas] of leidas) {
    tablas[nombre] = []
    for (const fila of filas as Record<string, unknown>[]) {
      const limpia = sinMarcas(fila)
      for (const [k, v] of Object.entries(limpia)) if (v instanceof Blob) limpia[k] = await blobATexto(v)
      tablas[nombre].push(limpia)
    }
  }
  const ajustes: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!
    if (esAjusteRespaldable(k)) ajustes[k] = localStorage.getItem(k) ?? ''
  }
  return {
    app: 'EduGrado',
    tipo: 'respaldo',
    version: VERSION_RESPALDO,
    esquema: db.verno,
    creado: new Date().toISOString(),
    tablas,
    ajustes,
  }
}

// Recordamos cuándo fue el último (solo en este aparato)
const CLAVE_ULTIMO = 'edugrado-ultimo-respaldo'
export const ultimoRespaldo = (): number | null => Number(localStorage.getItem(CLAVE_ULTIMO)) || null

export async function descargarRespaldo() {
  const r = await crearRespaldo()
  const blob = new Blob([JSON.stringify(r)], { type: 'application/json' })
  await entregarArchivo(blob, nombreArchivo(hoy()))
  localStorage.setItem(CLAVE_ULTIMO, String(Date.now()))
}

// ── Abrir ────────────────────────────────────────────────────

export async function abrirRespaldo(archivo: File): Promise<Respaldo> {
  let x: unknown
  try {
    x = JSON.parse(await archivo.text())
  } catch {
    throw new Error('No se pudo leer el archivo. ¿Es el .json que descargaste de EduGrado?')
  }
  return leerRespaldo(x, db.verno)
}

// Cuántos registros tienes AHORA en cada tabla (para comparar)
export async function conteosActuales(): Promise<Record<string, number>> {
  const r: Record<string, number> = {}
  for (const t of tablasDeDatos()) r[t.name] = await t.count()
  return r
}

// ── Restaurar ────────────────────────────────────────────────

export type ModoRestaurar = 'reemplazar' | 'combinar'

export async function restaurar(r: Respaldo, modo: ModoRestaurar) {
  const tablas = tablasDeDatos()
  const ahora = Date.now()
  // Preparamos las filas ANTES de la transacción (convertir PDF tarda)
  const porTabla = new Map<Table, Record<string, unknown>[]>()
  for (const t of tablas) {
    const filas = (r.tablas[t.name] ?? []).map((f) => {
      const limpia = sinMarcas(f)
      for (const [k, v] of Object.entries(limpia)) if (esBlobEnTexto(v)) limpia[k] = textoABlob(v)
      // Agenda con su PDF: versión nueva del archivo, para que también suba a la nube
      if (t.name === 'agendas' && limpia.archivo instanceof Blob) {
        limpia.archivoVer = ahora
        limpia._tengo = ahora
      }
      return limpia
    })
    porTabla.set(t, filas)
  }

  let agregados = 0
  let borrados = 0
  await db.transaction('rw', tablas, async () => {
    for (const [t, filas] of porTabla) {
      const actuales = await t.toCollection().primaryKeys()
      const existe = new Set(actuales.map((k) => JSON.stringify(k)))
      if (modo === 'reemplazar') {
        // Una agenda que vino SIN su PDF (el respaldo se hizo en un aparato que aún
        // no lo bajaba): si aquí sí lo tienes, lo conservamos.
        if (t.name === 'agendas')
          for (const f of filas) {
            if (f.archivo) continue
            const local = (await t.get(f.id as number)) as Record<string, unknown> | undefined
            if (local?.archivo && local.archivoVer === f.archivoVer) Object.assign(f, { archivo: local.archivo, _tengo: local._tengo })
          }
        const vienen = new Set(filas.map((f) => JSON.stringify(llaveDe(t, f))))
        const sobran = actuales.filter((k) => !vienen.has(JSON.stringify(k)))
        await t.bulkDelete(sobran)
        await t.bulkPut(filas)
        borrados += sobran.length
        agregados += filas.length
      } else {
        const faltan = filas.filter((f) => !existe.has(JSON.stringify(llaveDe(t, f))))
        await t.bulkAdd(faltan)
        agregados += faltan.length
      }
    }
  })

  // Ajustes (datos de la escuela, observaciones…). Al combinar, solo los que no tienes.
  for (const [k, v] of Object.entries(r.ajustes))
    if (modo === 'reemplazar' || localStorage.getItem(k) == null) localStorage.setItem(k, v)

  return { agregados, borrados }
}
