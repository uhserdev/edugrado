// ─────────────────────────────────────────────────────────────
// VerEvidencia.tsx — Una evidencia en grande (etapa 35): la foto
// completa, sus datos, y botones para editarla, marcarla como
// destacada, descargar la foto o borrarla.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Download, Pencil, Star, Trash2 } from 'lucide-react'
import type { Actividad, Evidencia } from '../../db'
import { borrarEvidencia, cambiarEvidencia, obtenerFoto, useFoto } from '../../portafolio/datos'
import { nombreFoto } from '../../portafolio/calculo'
import { entregarArchivo } from '../../archivos'
import { Boton, Mensaje } from '../../ui/controles'
import Modal from '../calificaciones/Modal'

type Props = { evidencia: Evidencia; alumno: string; actividades: Actividad[]; cerrar: () => void }

const fechaLarga = (f: string) =>
  new Date(f + 'T12:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export default function VerEvidencia({ evidencia: e, alumno, actividades, cerrar }: Props) {
  const foto = useFoto(e)
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState(e.titulo)
  const [comentario, setComentario] = useState(e.comentario)
  const [fecha, setFecha] = useState(e.fecha)
  const [aviso, setAviso] = useState('')
  const actividad = actividades.find((a) => a.id === e.actividadId)

  async function descargar() {
    const blob = await obtenerFoto(e)
    if (!blob) return setAviso('La foto completa no está en este aparato y no se pudo bajar de la nube. Revisa tu internet.')
    await entregarArchivo(blob, nombreFoto(alumno, e))
  }

  async function guardar(ev: React.FormEvent) {
    ev.preventDefault()
    await cambiarEvidencia(e.id, { titulo: titulo.trim() || 'Evidencia', comentario: comentario.trim(), fecha })
    setEditando(false)
  }

  async function borrar() {
    if (!confirm(`¿Borrar "${e.titulo}" del portafolio de ${alumno}? La foto se borra también de la nube.`)) return
    await borrarEvidencia(e.id)
    cerrar()
  }

  return (
    <Modal titulo={alumno} cerrar={cerrar} ancho="max-w-2xl">
      <div className="space-y-3">
        <div className="flex justify-center rounded-xl bg-slate-100">
          <img
            src={foto.url}
            alt={e.titulo}
            className={`max-h-[60vh] w-auto rounded-xl object-contain ${foto.completa ? '' : 'blur-[1px]'}`}
            style={{ aspectRatio: `${e.ancho} / ${e.alto}` }}
          />
        </div>
        {!foto.completa && !foto.cargando && (
          <p className="text-xs text-slate-500">
            Es la vista previa. La foto completa está en el aparato donde la tomaste; llegará cuando ese aparato
            sincronice y tengas internet.
          </p>
        )}

        {editando ? (
          <form onSubmit={guardar} className="space-y-2">
            <input className="w-full rounded-lg border px-3 py-2" aria-label="Título" value={titulo} maxLength={120} onChange={(x) => setTitulo(x.target.value)} />
            <input type="date" className="rounded-lg border px-3 py-2" aria-label="Fecha" value={fecha} onChange={(x) => setFecha(x.target.value)} />
            <textarea className="h-20 w-full rounded-lg border px-3 py-2" aria-label="Comentario" value={comentario} maxLength={1000} onChange={(x) => setComentario(x.target.value)} />
            <div className="flex gap-2">
              <Boton type="submit">Guardar</Boton>
              <Boton type="button" variante="secundario" onClick={() => setEditando(false)}>
                Cancelar
              </Boton>
            </div>
          </form>
        ) : (
          <div>
            <h4 className="text-lg font-semibold">{e.titulo}</h4>
            <p className="text-sm text-slate-500">
              {fechaLarga(e.fecha)}
              {actividad && ` · Actividad: ${actividad.nombre}`}
            </p>
            {e.comentario && <p className="mt-2 whitespace-pre-line">{e.comentario}</p>}
          </div>
        )}

        {aviso && <Mensaje tono="error">{aviso}</Mensaje>}

        {!editando && (
          <div className="flex flex-wrap gap-2">
            <Boton variante={e.destacada ? 'principal' : 'secundario'} onClick={() => cambiarEvidencia(e.id, { destacada: e.destacada ? 0 : 1 })} aria-pressed={!!e.destacada}>
              <Star size={17} className={e.destacada ? 'fill-lapiz text-lapiz' : ''} /> {e.destacada ? 'Destacada' : 'Destacar'}
            </Boton>
            <Boton variante="secundario" onClick={() => setEditando(true)}>
              <Pencil size={17} /> Editar
            </Boton>
            <Boton variante="secundario" onClick={descargar}>
              <Download size={17} /> Descargar foto
            </Boton>
            <Boton variante="peligro" onClick={borrar}>
              <Trash2 size={17} /> Borrar
            </Boton>
          </div>
        )}
      </div>
    </Modal>
  )
}
