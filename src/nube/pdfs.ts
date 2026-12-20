// ─────────────────────────────────────────────────────────────
// nube/pdfs.ts — Los archivos PDF de la agenda en Supabase Storage
// (etapa 20).
//
// Los DATOS de cada agenda (nombre, páginas…) y tus anotaciones viajan
// como cualquier otro registro (sync.ts). El ARCHIVO PDF es pesado, así
// que va aparte, a un "bucket" (una carpeta en la nube) llamado "agendas":
//
//     agendas/<tu id de usuario>/<id de la agenda>/<versión>.pdf
//
// Cada vez que el PDF cambia (agregas o quitas una página) tiene una
// versión nueva (archivoVer = la hora del cambio). Cada aparato recuerda:
//   _tengo   → qué versión tiene guardada aquí
//   _subido  → qué versión sabe que ya está en la nube
// Con eso decidimos:
//   SUBIR  si _tengo = archivoVer pero _subido ≠ archivoVer
//   BAJAR  si _tengo ≠ archivoVer (otro aparato hizo una versión nueva)
//
// Sigue siendo offline-first: el PDF vive en Dexie; la nube es una copia.
// ─────────────────────────────────────────────────────────────
import { db, type AgendaPdf } from '../db'
import { supabase } from './cliente'
import { marcarNube } from './registro'

const BUCKET = 'agendas'
const ruta = (usuario: string, id: number, ver: number) => `${usuario}/${id}/${ver}.pdf`

// Avisa a la pantalla qué estamos haciendo (ej. 'Subiendo "Agenda 2026"…')
type Progreso = (texto: string) => void

// 1) SUBIR los PDF nuevos o cambiados de este aparato
export async function subirPdfs(usuario: string, progreso: Progreso) {
  const lista = await db.agendas
    .filter((a) => !!a.archivo && !!a.archivoVer && a._tengo === a.archivoVer && a._subido !== a.archivoVer)
    .toArray()
  for (const a of lista) {
    progreso(`Subiendo "${a.nombre}"…`)
    const ver = a.archivoVer!
    const { error } = await supabase!.storage
      .from(BUCKET)
      // Lo "envolvemos" para asegurar que la nube lo reciba como PDF
      .upload(ruta(usuario, a.id, ver), new Blob([a.archivo!], { type: 'application/pdf' }), { upsert: true })
    if (error) throw error
    await anotar(a.id, ver, { _subido: ver })
    // La versión anterior ya no sirve: la quitamos para no gastar espacio
    if (a._subido && a._subido !== ver) {
      await supabase!.storage.from(BUCKET).remove([ruta(usuario, a.id, a._subido)])
    }
  }
}

// 2) BAJAR los PDF que otro aparato creó o cambió
export async function bajarPdfs(usuario: string, progreso: Progreso) {
  const lista = await db.agendas.filter((a) => !!a.archivoVer && a._tengo !== a.archivoVer).toArray()
  for (const a of lista) {
    progreso(`Descargando "${a.nombre}"…`)
    const ver = a.archivoVer!
    const { data, error } = await supabase!.storage.from(BUCKET).download(ruta(usuario, a.id, ver))
    if (error) {
      // Puede que el otro aparato todavía no termine de subirlo: lo intentamos la próxima vez
      console.warn(`PDF "${a.nombre}" aún no está en la nube`, error)
      continue
    }
    await anotar(a.id, ver, { archivo: data, _tengo: ver, _subido: ver })
  }
}

// 3) Cuando borras una agenda, borramos también sus PDF de la nube
export async function borrarPdfs(usuario: string, ids: number[]) {
  for (const id of ids) {
    const carpeta = `${usuario}/${id}`
    const { data, error } = await supabase!.storage.from(BUCKET).list(carpeta)
    if (error) throw error
    if (data.length) {
      const { error: e2 } = await supabase!.storage.from(BUCKET).remove(data.map((f) => `${carpeta}/${f.name}`))
      if (e2) throw e2
    }
  }
}

// Guarda cambios "solo de este aparato" sin que cuenten como edición tuya
// (marcarNube = los hooks no ponen _pend = 1). Solo si la versión sigue
// siendo la misma: si cambió mientras subía/bajaba, lo dejamos para luego.
async function anotar(id: number, ver: number, cambios: Partial<AgendaPdf>) {
  await db.transaction('rw', db.agendas, async (tx) => {
    marcarNube(tx)
    const ahora = await db.agendas.get(id)
    if (ahora?.archivoVer === ver) await db.agendas.update(id, cambios)
  })
}

// Los errores de Storage vienen en inglés: traducimos los más comunes
export function traducirErrorPdf(m: string): string {
  if (/bucket not found/i.test(m))
    return 'Falta crear el espacio "agendas" en Supabase (docs/PASOS.md, etapa 20.2).'
  if (/row-level security|unauthorized|403/i.test(m))
    return 'Supabase no dio permiso para guardar el PDF: revisa las políticas de la etapa 20.2.'
  if (/exceeded the maximum|too large|413/i.test(m)) return 'Un PDF es demasiado grande (máximo 50 MB).'
  return m
}
