// ─────────────────────────────────────────────────────────────
// portafolio/datos.ts — Guardar, leer y borrar evidencias (etapa 35).
// La tabla "evidencias" está en TABLAS_SINC: el registro (con la
// miniatura) viaja a tus otros aparatos como cualquier otro. La foto
// completa va aparte (nube/fotos.ts).
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { db, type Evidencia } from '../db'
import { supabase } from '../nube/cliente'
import { bajarFoto } from '../nube/fotos'
import { usuarioNube } from '../nube/sync'
import { prepararFoto } from './fotos'

// Lo que escribes en el formulario (todo menos la foto)
export type DatosEvidencia = Pick<Evidencia, 'grupoId' | 'fecha' | 'titulo' | 'comentario' | 'actividadId' | 'destacada'>

// Agrega una evidencia por cada foto. "progreso" avisa "2 de 5".
export async function agregarEvidencias(
  alumnoId: number,
  datos: DatosEvidencia,
  archivos: Blob[],
  progreso?: (hechas: number, total: number) => void,
): Promise<number> {
  let n = 0
  for (const archivo of archivos) {
    progreso?.(n, archivos.length)
    // Primero procesamos la foto (tarda un poquito) y LUEGO guardamos:
    // así nunca queda una evidencia a medias.
    const f = await prepararFoto(archivo)
    await db.evidencias.add({
      ...datos,
      titulo: datos.titulo.trim(),
      comentario: datos.comentario.trim(),
      alumnoId,
      ...f,
    } as Evidencia)
    n++
  }
  progreso?.(n, archivos.length)
  return n
}

export type CambiosEvidencia = Partial<Pick<Evidencia, 'titulo' | 'comentario' | 'fecha' | 'actividadId' | 'destacada'>>

// "update" (no "put"): así no tocamos la foto y la sincronización anota el cambio
export const cambiarEvidencia = (id: number, c: CambiosEvidencia) => db.evidencias.update(id, c)

export const borrarEvidencia = (id: number) => db.evidencias.delete(id)

// La foto completa: la de este aparato o, si no está, la bajamos de la nube.
// null = no se pudo (sin internet, sin cuenta o aún no la suben).
export async function obtenerFoto(e: Evidencia): Promise<Blob | null> {
  if (e.foto) return e.foto
  const actual = await db.evidencias.get(e.id) // quizá ya llegó mientras tanto
  if (actual?.foto) return actual.foto
  const usuario = usuarioNube()
  if (!supabase || !usuario || !navigator.onLine) return null
  return bajarFoto(usuario, e.id)
}

// Hook para mostrar la foto completa. Mientras carga (o si no se puede)
// usa la miniatura, así nunca se ve un cuadro vacío.
export function useFoto(e: Evidencia | undefined): { url: string; completa: boolean; cargando: boolean } {
  const [estado, setEstado] = useState<{ id?: number; url?: string; listo: boolean }>({ listo: false })
  useEffect(() => {
    if (!e) return
    let url: string | undefined
    let vigente = true
    obtenerFoto(e).then((blob) => {
      if (!vigente) return
      if (blob) url = URL.createObjectURL(blob)
      setEstado({ id: e.id, url, listo: true })
    })
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url) // libera la memoria de la foto
    }
    // Solo cuando cambia de evidencia (o le llega su foto): no en cada
    // redibujo, que crearía y tiraría la misma foto una y otra vez
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e?.id, !!e?.foto])
  if (!e) return { url: '', completa: false, cargando: false }
  const mia = estado.id === e.id
  return {
    url: (mia && estado.url) || e.miniatura,
    completa: mia && !!estado.url,
    cargando: !mia || !estado.listo,
  }
}
