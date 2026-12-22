// ─────────────────────────────────────────────────────────────
// Portafolio.tsx — Portafolio de evidencias (etapa 35).
// Fotos de los trabajos de tus alumnos, con título, fecha y comentario.
//   • Sin alumnoId: todo el grupo, en dos vistas: "Por alumno" (quién
//     tiene cuántas, para no olvidar a nadie) y "Galería" (todas, por mes).
//   • Con alumnoId: el portafolio de ese alumno, incluidos sus ciclos
//     anteriores, y el botón para hacer su PDF.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, FileDown, ImagePlus, LayoutGrid, Star, Users } from 'lucide-react'
import { db, type Evidencia } from '../../db'
import type { Pantalla } from '../../App'
import { idsDelAlumno } from '../../diario/calculo'
import { conMenos, cuentaPorAlumno, porMes, titulosUsados } from '../../portafolio/calculo'
import { obtenerFoto } from '../../portafolio/datos'
import { crearPdfPortafolio } from '../../reportes/portafolio'
import { leerEncabezado } from '../../reportes/encabezado'
import { entregarArchivo } from '../../archivos'
import { Boton, Mensaje } from '../../ui/controles'
import { Pestanas, Regresar, TituloPantalla } from '../../ui/navegacion'
import AgregarEvidencia from './AgregarEvidencia'
import FotosDelGrupo from './FotosDelGrupo'
import VerEvidencia from './VerEvidencia'

type Props = { grupoId: number; alumnoId?: number; volver?: Pantalla; ir: (p: Pantalla) => void }

export default function Portafolio({ grupoId, alumnoId, volver, ir }: Props) {
  const datos = useLiveQuery(async () => {
    const [grupo, todos, actividades] = await Promise.all([
      db.grupos.get(grupoId),
      db.alumnos.toArray(),
      db.actividades.where('grupoId').equals(grupoId).sortBy('fecha'),
    ])
    // De un alumno: también lo de sus ciclos anteriores (etapa 28)
    const evidencias = alumnoId
      ? await db.evidencias.where('alumnoId').anyOf(idsDelAlumno(alumnoId, todos)).toArray()
      : await db.evidencias.where('grupoId').equals(grupoId).toArray()
    return { grupo, todos, actividades, evidencias }
  }, [grupoId, alumnoId])

  const [vista, setVista] = useState<'alumnos' | 'galeria'>('alumnos')
  const [soloDestacadas, setSoloDestacadas] = useState(false)
  const [agregar, setAgregar] = useState(false)
  const [delGrupo, setDelGrupo] = useState(false)
  const [viendo, setViendo] = useState<number | null>(null)
  const [aviso, setAviso] = useState<{ tono: 'ok' | 'error' | 'info'; texto: string } | null>(null)

  if (!datos) return <p className="p-6">Cargando…</p>
  const { grupo, todos, actividades, evidencias } = datos
  const alumnos = todos.filter((a) => a.grupoId === grupoId).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const alumno = todos.find((a) => a.id === alumnoId)
  const nombreDe = (id: number) => todos.find((a) => a.id === id)?.nombre ?? '(alumno borrado)'
  const aqui: Pantalla = { tipo: 'portafolio', grupoId, alumnoId, volver }
  const titulos = titulosUsados(evidencias)
  const visibles = soloDestacadas ? evidencias.filter((e) => e.destacada) : evidencias
  const cuenta = cuentaPorAlumno(evidencias)
  const sinNada = conMenos(alumnos, cuenta, 0)
  const viendoEv = evidencias.find((e) => e.id === viendo)

  async function pdf() {
    if (!alumno) return
    const lista = [...visibles].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id)
    if (!lista.length) return
    setAviso({ tono: 'info', texto: `Preparando el PDF con ${lista.length} fotos…` })
    try {
      let faltaron = 0
      const blob = await crearPdfPortafolio(
        {
          alumno: alumno.nombre,
          grupo: grupo?.nombre ?? '',
          evidencias: lista,
          foto: async (e) => {
            const f = await obtenerFoto(e)
            if (!f) faltaron++
            return f
          },
        },
        leerEncabezado(),
      )
      await entregarArchivo(blob, `Portafolio ${alumno.nombre}.pdf`)
      setAviso(
        faltaron
          ? { tono: 'info', texto: `PDF listo. ${faltaron} foto(s) salieron en baja calidad porque la foto completa aún no llega a este aparato.` }
          : { tono: 'ok', texto: 'PDF listo.' },
      )
    } catch (e) {
      setAviso({ tono: 'error', texto: `No se pudo crear el PDF: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  // Una miniatura de la galería
  const cuadro = (e: Evidencia, conNombre: boolean) => (
    <li key={e.id}>
      <button className="group block w-full text-left" onClick={() => setViendo(e.id)}>
        <span className="relative block overflow-hidden rounded-lg bg-slate-100">
          <img src={e.miniatura} alt={e.titulo} loading="lazy" className="aspect-square w-full object-cover transition-transform group-hover:scale-105" />
          {e.destacada === 1 && (
            <span className="absolute right-1 top-1 rounded-full bg-white/90 p-1" title="Destacada">
              <Star size={13} className="fill-lapiz text-lapiz" />
            </span>
          )}
        </span>
        <span className="mt-1 block truncate text-sm font-medium">{e.titulo}</span>
        <span className="block truncate text-xs text-slate-500">
          {conNombre ? nombreDe(e.alumnoId) : new Date(e.fecha + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
        </span>
      </button>
    </li>
  )

  const galeria = (conNombre: boolean) =>
    visibles.length === 0 ? (
      <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
        {soloDestacadas ? 'No hay evidencias destacadas.' : 'Aún no hay evidencias. Toca “Agregar fotos” para empezar.'}
      </p>
    ) : (
      porMes(visibles).map(([mes, lista]) => (
        <section key={mes} className="mb-5">
          <h3 className="mb-2 text-xs font-semibold uppercase text-slate-600">
            {mes} · {lista.length}
          </h3>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">{lista.map((e) => cuadro(e, conNombre))}</ul>
        </section>
      ))
    )

  const filtroDestacadas = (
    <label className="mb-3 inline-flex items-center gap-2 text-sm">
      <input type="checkbox" checked={soloDestacadas} onChange={(e) => setSoloDestacadas(e.target.checked)} />
      Solo destacadas
    </label>
  )

  return (
    <section>
      <Regresar texto={volver ? 'Volver' : 'Grupos'} onClick={() => ir(volver ?? { tipo: 'grupos' })} />
      <TituloPantalla
        detalle={alumno ? `${alumno.nombre} · ${grupo?.nombre ?? ''} · ${evidencias.length} evidencias` : `${grupo?.nombre ?? ''} · ${evidencias.length} evidencias`}
        acciones={
          <>
            <Boton onClick={() => setAgregar(true)}>
              <ImagePlus size={17} /> Agregar fotos
            </Boton>
            {!alumno && alumnos.length > 0 && (
              <Boton variante="secundario" onClick={() => setDelGrupo(true)}>
                <Camera size={17} /> Fotos de todo el grupo
              </Boton>
            )}
            {alumno && (
              <Boton variante="secundario" onClick={pdf} disabled={visibles.length === 0}>
                <FileDown size={17} /> PDF{soloDestacadas ? ' (destacadas)' : ''}
              </Boton>
            )}
          </>
        }
      >
        Portafolio de evidencias
      </TituloPantalla>

      {aviso && (
        <div className="mb-3">
          <Mensaje tono={aviso.tono}>{aviso.texto}</Mensaje>
        </div>
      )}

      {alumno ? (
        <>
          {filtroDestacadas}
          {galeria(false)}
          {alumno.grupoId === grupoId && (
            <button className="text-sm font-semibold text-blue-700" onClick={() => ir({ tipo: 'portafolio', grupoId, volver })}>
              Ver el portafolio de todo el grupo
            </button>
          )}
        </>
      ) : (
        <>
          <Pestanas
            opciones={[
              { id: 'alumnos' as const, texto: 'Por alumno', icono: <Users size={17} /> },
              { id: 'galeria' as const, texto: 'Galería', icono: <LayoutGrid size={17} /> },
            ]}
            activa={vista}
            elegir={setVista}
          />
          {vista === 'galeria' ? (
            <>
              {filtroDestacadas}
              {galeria(true)}
            </>
          ) : alumnos.length === 0 ? (
            <p className="text-slate-600">Este grupo aún no tiene alumnos.</p>
          ) : (
            <>
              {evidencias.length > 0 && sinNada.length > 0 && (
                <div className="mb-3">
                  <Mensaje>
                    {sinNada.length === 1 ? 'A 1 alumno aún no le has' : `A ${sinNada.length} alumnos aún no les has`} guardado evidencias:{' '}
                    {sinNada.slice(0, 5).map((a) => a.nombre).join(', ')}
                    {sinNada.length > 5 && '…'}
                  </Mensaje>
                </div>
              )}
              <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow">
                {alumnos.map((a) => {
                  const suyas = evidencias.filter((e) => e.alumnoId === a.id).sort((x, y) => y.fecha.localeCompare(x.fecha))
                  return (
                    <li key={a.id}>
                      <button
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
                        onClick={() => ir({ tipo: 'portafolio', grupoId, alumnoId: a.id, volver: aqui })}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{a.nombre}</span>
                          <span className={`text-xs ${suyas.length ? 'text-slate-500' : 'text-amber-700'}`}>
                            {suyas.length === 0 ? 'Sin evidencias' : `${suyas.length} ${suyas.length === 1 ? 'evidencia' : 'evidencias'}`}
                          </span>
                        </span>
                        <span className="flex gap-1">
                          {suyas.slice(0, 4).map((e) => (
                            <img key={e.id} src={e.miniatura} alt="" className="h-10 w-10 rounded-md object-cover" />
                          ))}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      )}

      {agregar && (
        <AgregarEvidencia
          grupoId={alumno?.grupoId ?? grupoId}
          alumnos={alumno ? [alumno] : alumnos}
          alumnoId={alumno?.id}
          actividades={actividades}
          titulos={titulos}
          cerrar={(n) => {
            setAgregar(false)
            if (n) setAviso({ tono: 'ok', texto: n === 1 ? 'Evidencia guardada.' : `${n} evidencias guardadas.` })
          }}
        />
      )}
      {delGrupo && (
        <FotosDelGrupo grupoId={grupoId} alumnos={alumnos} actividades={actividades} evidencias={evidencias} titulos={titulos} cerrar={() => setDelGrupo(false)} />
      )}
      {viendoEv && <VerEvidencia evidencia={viendoEv} alumno={nombreDe(viendoEv.alumnoId)} actividades={actividades} cerrar={() => setViendo(null)} />}
    </section>
  )
}
