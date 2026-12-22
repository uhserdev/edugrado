// ─────────────────────────────────────────────────────────────
// AgregarEvidencia.tsx — Ventana para guardar fotos de UN alumno
// (etapa 35). Puedes tomar la foto con la cámara o elegir varias de
// la galería: cada foto queda como una evidencia con los mismos datos.
// ─────────────────────────────────────────────────────────────
import { useId, useRef, useState } from 'react'
import { Camera, Images, Star } from 'lucide-react'
import { hoy, type Actividad, type Alumno } from '../../db'
import { agregarEvidencias } from '../../portafolio/datos'
import { Boton, Mensaje } from '../../ui/controles'
import Modal from '../calificaciones/Modal'

type Props = {
  grupoId: number
  alumnos: Alumno[]
  alumnoId?: number
  actividades: Actividad[]
  titulos: string[] // títulos que ya usaste (sugerencias)
  cerrar: (guardadas: number) => void
}

export default function AgregarEvidencia({ grupoId, alumnos, alumnoId, actividades, titulos, cerrar }: Props) {
  const [alumno, setAlumno] = useState<number | ''>(alumnoId ?? '')
  const [titulo, setTitulo] = useState('')
  const [fecha, setFecha] = useState(hoy())
  const [actividadId, setActividadId] = useState<number | ''>('')
  const [comentario, setComentario] = useState('')
  const [destacada, setDestacada] = useState(false)
  const [fotos, setFotos] = useState<File[]>([])
  const [avance, setAvance] = useState<string | null>(null)
  const [error, setError] = useState('')
  const camara = useRef<HTMLInputElement>(null)
  const galeria = useRef<HTMLInputElement>(null)
  const idLista = useId()

  // Las vistas previas: una URL temporal por foto elegida
  const [previas, setPrevias] = useState<string[]>([])
  function elegir(lista: FileList | null) {
    if (!lista?.length) return
    const nuevas = [...lista].filter((f) => f.type.startsWith('image/'))
    setFotos((v) => [...v, ...nuevas])
    setPrevias((v) => [...v, ...nuevas.map((f) => URL.createObjectURL(f))])
  }
  function quitar(i: number) {
    URL.revokeObjectURL(previas[i])
    setFotos(fotos.filter((_, j) => j !== i))
    setPrevias(previas.filter((_, j) => j !== i))
  }
  function salir(n: number) {
    previas.forEach((u) => URL.revokeObjectURL(u))
    cerrar(n)
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (alumno === '') return setError('Elige al alumno.')
    if (!fotos.length) return setError('Toma o elige al menos una foto.')
    const act = actividades.find((a) => a.id === actividadId)
    try {
      const n = await agregarEvidencias(
        alumno,
        {
          grupoId,
          fecha: fecha || hoy(),
          titulo: titulo.trim() || act?.nombre || 'Evidencia',
          comentario,
          actividadId: act?.id,
          destacada: destacada ? 1 : 0,
        },
        fotos,
        (hechas, total) => setAvance(`Guardando foto ${Math.min(hechas + 1, total)} de ${total}…`),
      )
      salir(n)
    } catch (err) {
      setAvance(null)
      setError(`No se pudo guardar: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const campo = 'w-full rounded-lg border px-3 py-2'
  return (
    <Modal titulo="Agregar evidencia" cerrar={() => salir(0)} ancho="max-w-lg">
      <form onSubmit={guardar} className="space-y-3">
        <label className="block text-sm font-semibold text-slate-700">
          Alumno
          <select className={`${campo} mt-1 bg-white font-normal`} value={alumno} onChange={(e) => setAlumno(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Elige…</option>
            {alumnos.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </label>

        {actividades.length > 0 && (
          <label className="block text-sm font-semibold text-slate-700">
            Actividad de calificaciones <span className="font-normal text-slate-500">(opcional)</span>
            <select
              className={`${campo} mt-1 bg-white font-normal`}
              value={actividadId}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : ''
                setActividadId(id)
                const act = actividades.find((a) => a.id === id)
                if (act && !titulo.trim()) {
                  setTitulo(act.nombre)
                  setFecha(act.fecha || fecha)
                }
              }}
            >
              <option value="">(ninguna)</option>
              {actividades.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="block text-sm font-semibold text-slate-700">
            Título
            <input
              className={`${campo} mt-1 font-normal`}
              list={idLista}
              value={titulo}
              maxLength={120}
              placeholder="Maqueta del sistema solar"
              onChange={(e) => setTitulo(e.target.value)}
            />
            <datalist id={idLista}>
              {titulos.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Fecha
            <input type="date" className={`${campo} mt-1 font-normal`} value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>

        <label className="block text-sm font-semibold text-slate-700">
          Comentario <span className="font-normal text-slate-500">(opcional)</span>
          <textarea
            className={`${campo} mt-1 h-20 font-normal`}
            value={comentario}
            maxLength={1000}
            placeholder="Trabajó con mucho cuidado; le faltó rotular los planetas."
            onChange={(e) => setComentario(e.target.value)}
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={destacada} onChange={(e) => setDestacada(e.target.checked)} />
          <Star size={16} className="text-lapiz" /> Destacada (de sus mejores trabajos)
        </label>

        {/* Dos entradas de archivo escondidas: "capture" abre directo la cámara del teléfono */}
        <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { elegir(e.target.files); e.target.value = '' }} />
        <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={(e) => { elegir(e.target.files); e.target.value = '' }} />
        <div className="flex flex-wrap gap-2">
          <Boton type="button" variante="secundario" onClick={() => camara.current?.click()}>
            <Camera size={17} /> Tomar foto
          </Boton>
          <Boton type="button" variante="secundario" onClick={() => galeria.current?.click()}>
            <Images size={17} /> Elegir de la galería
          </Boton>
        </div>

        {previas.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {previas.map((u, i) => (
              <li key={u} className="relative">
                <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                <button
                  type="button"
                  aria-label={`Quitar foto ${i + 1}`}
                  className="absolute right-1 top-1 h-6 w-6 rounded-full bg-black/60 text-white"
                  onClick={() => quitar(i)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {fotos.length > 1 && <p className="text-xs text-slate-500">Cada foto se guarda como una evidencia con estos mismos datos.</p>}

        {error && <Mensaje tono="error">{error}</Mensaje>}
        {avance && <Mensaje>{avance}</Mensaje>}
        <Boton type="submit" ancho disabled={!!avance}>
          Guardar {fotos.length > 1 ? `${fotos.length} fotos` : ''}
        </Boton>
      </form>
    </Modal>
  )
}
