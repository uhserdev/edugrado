// ─────────────────────────────────────────────────────────────
// nube/fotos.ts — Las fotos del portafolio en Supabase Storage
// (etapa 35). Se parece a nube/pdfs.ts, pero más sencillo:
//
//  • Una foto NUNCA cambia (si quieres otra, borras la evidencia y
//    tomas una nueva). Por eso no hay "versiones": la ruta es fija:
//
//        evidencias/<tu id de usuario>/<id de la evidencia>.jpg
//
//  • SUBIR: las fotos de este aparato que aún no están arriba (_subida ≠ 1).
//  • BAJAR: NO bajamos todas. Tus otros aparatos ven la miniatura (viaja
//    con el registro) y la foto completa se descarga solo cuando la abres
//    (o cuando haces el PDF). Así un teléfono no se llena con fotos de
//    todos tus grupos.
//  • BORRAR: si borras una evidencia, también su foto de la nube.
// ─────────────────────────────────────────────────────────────
import { db } from '../db'
import { supabase } from './cliente'
import { marcarNube } from './registro'

const BUCKET = 'evidencias'
const ruta = (usuario: string, id: number) => `${usuario}/${id}.jpg`

// 1) SUBIR las fotos nuevas de este aparato
export async function subirFotos(usuario: string, progreso: (texto: string) => void) {
  // Solo leemos las llaves primero: las fotos pesan y no queremos cargarlas todas a la vez
  const ids = await db.evidencias.filter((e) => !!e.foto && e._subida !== 1).primaryKeys()
  for (const [i, id] of ids.entries()) {
    const e = await db.evidencias.get(id)
    if (!e?.foto) continue
    progreso(`Subiendo foto ${i + 1} de ${ids.length}…`)
    const { error } = await supabase!.storage
      .from(BUCKET)
      .upload(ruta(usuario, id), new Blob([e.foto], { type: 'image/jpeg' }), { upsert: true })
    if (error) throw error
    await soloAqui(id, { _subida: 1 })
  }
}

// 2) BAJAR una foto cuando la necesitas. Devuelve null si no se pudo
// (sin internet, o el otro aparato todavía no la sube).
export async function bajarFoto(usuario: string, id: number): Promise<Blob | null> {
  const { data, error } = await supabase!.storage.from(BUCKET).download(ruta(usuario, id))
  if (error || !data) {
    console.warn('La foto aún no está en la nube', error)
    return null
  }
  // La guardamos aquí para no volver a bajarla (y para verla sin internet)
  await soloAqui(id, { foto: data, _subida: 1 })
  return data
}

// 3) Cuando borras evidencias, quitamos sus fotos de la nube
export async function borrarFotos(usuario: string, ids: number[]) {
  const { error } = await supabase!.storage.from(BUCKET).remove(ids.map((id) => ruta(usuario, id)))
  if (error) throw error
}

// Cambios que son "solo de este aparato": marcarNube = los hooks no
// lo cuentan como edición tuya (no se vuelve a subir el registro).
async function soloAqui(id: number, cambios: { foto?: Blob; _subida?: 0 | 1 }) {
  await db.transaction('rw', db.evidencias, async (tx) => {
    marcarNube(tx)
    if (await db.evidencias.get(id)) await db.evidencias.update(id, cambios)
  })
}

// Los errores de Storage vienen en inglés: traducimos los más comunes
export function traducirErrorFoto(m: string): string {
  if (/bucket not found/i.test(m))
    return 'Falta crear el espacio "evidencias" en Supabase (docs/PASOS.md, etapa 35.3).'
  if (/row-level security|unauthorized|403/i.test(m))
    return 'Supabase no dio permiso para guardar la foto: revisa las políticas de la etapa 35.3.'
  if (/exceeded the maximum|too large|413/i.test(m)) return 'Una foto es demasiado grande (máximo 5 MB).'
  if (/quota|storage limit/i.test(m)) return 'Se llenó tu espacio de Supabase (el plan gratis trae 1 GB).'
  return m
}
