// ─────────────────────────────────────────────────────────────
// FotosDelGrupo.tsx — Tomar la foto del MISMO trabajo a todo el grupo
// (etapa 35). Ej.: todos entregaron su mapa; eliges "Mapa de México"
// una vez y vas tocando 📷 junto a cada alumno. Cada foto se guarda en
// cuanto la tomas (si se va la luz, no pierdes las anteriores).
// ─────────────────────────────────────────────────────────────
import { useRef, useState } from 'react'
import { Camera, Check } from 'lucide-react'
import { hoy, type Actividad, type Alumno, type Evidencia } from '../../db'
import { agregarEvidencias } from '../../portafolio/datos'
import { yaTienen } from '../../portafolio/calculo'
import { Boton, Mensaje } from '../../ui/controles'
import Modal from '../calificaciones/Modal'

type Props = {
  grupoId: number
  alumnos: Alumno[]
  actividades: Actividad[]
  evidencias: Evidencia[] // las del grupo (para marcar quién ya tiene)
  titulos: string[]
  cerrar: () => void
}

export default function FotosDelGrupo({ grupoId, alumnos, actividades, evidencias, titulos, cerrar }: Props) {
  const [paso, setPaso] = useState<'trabajo' | 'fotos'>('trabajo')
  const [titulo, setTitulo] = useState('')
  const [actividadId, setActividadId] = useState<number | ''>('')
  const [fecha, setFecha] = useState(hoy())
  const [guardando, setGuardando] = useState<number | null>(null) // alumno en proceso
  const [error, setError] = useState('')
  const entrada = useRef<HTMLInputElement>(null)
  const para = useRef<number | null>(null) // a qué alumno va la próxima foto

  const act = actividades.find((a) => a.id === actividadId)
  const trabajo = { actividadId: act?.id, titulo: titulo.trim() || act?.nombre || '' }
  const tienen = yaTienen(evidencias, trabajo)
  const faltan = alumnos.filter((a) => !tienen.has(a.id)).length

  function fotoPara(alumnoId: number) {
    para.current = alumnoId
    entrada.current?.click()
  }

  async function recibir(archivos: FileList | null) {
    const alumnoId = para.current
    if (!archivos?.length || alumnoId == null) return
    setGuardando(alumnoId)
    setError('')
    try {
      await agregarEvidencias(alumnoId, { grupoId, fecha: fecha || hoy(), titulo: trabajo.titulo, comentario: '', actividadId: act?.id, destacada: 0 }, [...archivos])
    } catch (e) {
      setError(`No se pudo guardar la foto: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setGuardando(null)
    }
  }

  // ── Paso 1: ¿de qué trabajo son las fotos? ──
  if (paso === 'trabajo') {
    const campo = 'mt-1 w-full rounded-lg border px-3 py-2 font-normal'
    return (
      <Modal titulo="Fotos de todo el grupo" cerrar={cerrar}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (trabajo.titulo) setPaso('fotos')
          }}
        >
          <p className="text-sm text-slate-600">Elige el trabajo y luego toma la foto de cada alumno, uno tras otro.</p>
          {actividades.length > 0 && (
            <label className="block text-sm font-semibold text-slate-700">
              Actividad de calificaciones <span className="font-normal text-slate-500">(opcional)</span>
              <select
                className={`${campo} bg-white`}
                value={actividadId}
                onChange={(e) => {
                  const id = e.target.value ? Number(e.target.value) : ''
                  setActividadId(id)
                  const a = actividades.find((x) => x.id === id)
                  if (a) {
                    setTitulo(a.nombre)
                    if (a.fecha) setFecha(a.fecha)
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
          <label className="block text-sm font-semibold text-slate-700">
            Título del trabajo
            <input className={campo} list="titulos-grupo" value={titulo} maxLength={120} placeholder="Mapa de México" onChange={(e) => setTitulo(e.target.value)} />
            <datalist id="titulos-grupo">
              {titulos.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            Fecha
            <input type="date" className={campo} value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <Boton type="submit" ancho disabled={!trabajo.titulo}>
            Empezar
          </Boton>
        </form>
      </Modal>
    )
  }

  // ── Paso 2: la lista con un botón de cámara por alumno ──
  return (
    <Modal titulo={trabajo.titulo} cerrar={cerrar} ancho="max-w-lg">
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          void recibir(e.target.files)
          e.target.value = ''
        }}
      />
      <p className="mb-2 text-sm text-slate-600">
        {faltan === 0 ? '¡Listo! Todos tienen foto de este trabajo.' : `Faltan ${faltan} de ${alumnos.length}.`}{' '}
        <button className="font-semibold text-blue-700" onClick={() => setPaso('trabajo')}>
          Cambiar trabajo
        </button>
      </p>
      {error && <Mensaje tono="error">{error}</Mensaje>}
      <ul className="divide-y divide-slate-100">
        {alumnos.map((a) => {
          const ya = tienen.has(a.id)
          return (
            <li key={a.id} className="flex items-center gap-3 py-2">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${ya ? 'bg-green-100 text-green-800' : 'bg-slate-100'}`}>
                {ya && <Check size={15} />}
              </span>
              <span className="min-w-0 flex-1 truncate">{a.nombre}</span>
              <Boton
                variante={ya ? 'tenue' : 'secundario'}
                className="px-3 py-1.5 text-sm"
                disabled={guardando != null}
                onClick={() => fotoPara(a.id)}
                aria-label={`Tomar foto de ${a.nombre}`}
              >
                <Camera size={16} /> {guardando === a.id ? 'Guardando…' : ya ? 'Otra' : 'Foto'}
              </Boton>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
