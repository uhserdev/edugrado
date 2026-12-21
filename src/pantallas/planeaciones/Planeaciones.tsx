// ─────────────────────────────────────────────────────────────
// Planeaciones.tsx — Tus planeaciones de la semana (etapa 22).
// Pestaña de la Agenda. Para cada día muestra las clases de tu
// horario: las que ya tienen planeación y las que faltan
// ("＋ Planear"). También las planeaciones "sueltas" (sin clase).
// Etapa 33: los días sin clase del calendario escolar se marcan.
// ─────────────────────────────────────────────────────────────
import { Copy, Package } from 'lucide-react'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, hoy, type Planeacion } from '../../db'
import type { Pantalla } from '../../App'
import { sumarDias } from '../../inicio/resumen'
import { avance, datosDeClase, diasDeSemana, lunesDe, nombreSemana, organizarDia, tituloDe } from '../../planeaciones/calculo'
import { descargarPlaneaciones } from '../../planeaciones/datos'
import CopiarSemana from './CopiarSemana'
import { useCalendario } from '../../calendario/datos'
import { diaLibre } from '../../calendario/calculo'
import { FONDO } from '../../calendario/colores'

type Props = { ir: (p: Pantalla) => void }

const COLOR_AVANCE = { vacia: 'border-slate-300', parcial: 'border-amber-400', completa: 'border-green-500' }

export default function Planeaciones({ ir }: Props) {
  const [lunes, setLunes] = useState(() => lunesDe(hoy()))
  const [grupoId, setGrupoId] = useState<number | undefined>()
  const [copiando, setCopiando] = useState(false) // etapa 26: ventana "Copiar semana"
  const [copiadas, setCopiadas] = useState<string | null>(null) // mensaje tras copiar
  const sabado = sumarDias(lunes, 5)

  const clases = useLiveQuery(() => db.clases.toArray())
  const grupos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())
  const calendario = useCalendario() // etapa 33: días sin clase
  const planes = useLiveQuery(() => db.planeaciones.where('fecha').between(lunes, sabado, true, true).toArray(), [lunes])

  if (!clases || !grupos || !planes || !calendario) return <p className="p-4">⏳ Cargando…</p>

  // Filtro por grupo (opcional)
  const misClases = grupoId == null ? clases : clases.filter((c) => c.grupoId === grupoId)
  const misPlanes = grupoId == null ? planes : planes.filter((p) => p.grupoId === grupoId)
  const nombreGrupo = (id?: number) => grupos.find((g) => g.id === id)?.nombre
  const fechaHoy = hoy()
  const volver: Pantalla = { tipo: 'agenda', pestana: 'planeaciones' }
  const abrir = (p: Planeacion) => ir({ tipo: 'planeacion', id: p.id, volver })
  const nueva = (base: Partial<Planeacion> & { fecha: string }) => ir({ tipo: 'planeacion', base, volver })

  // Etapa 33: un día sin clase no muestra las clases del horario (solo lo que ya planeaste ahí)
  const dias = diasDeSemana(lunes).map((fecha) => {
    const libre = diaLibre(fecha, calendario)
    const dia = organizarDia(libre ? [] : misClases, misPlanes, fecha)
    return { fecha, libre, ...dia }
  })
  const conSabado = dias[5].filas.length + dias[5].sueltas.length > 0 // el sábado solo aparece si tiene algo
  const totalClases = dias.reduce((n, d) => n + d.filas.length, 0)
  const planeadas = dias.reduce((n, d) => n + d.filas.filter((f) => f.plan).length, 0)

  // Para el PDF: en orden de fecha y hora
  const ordenadas = [...misPlanes].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || (a.horaInicio ?? '99').localeCompare(b.horaInicio ?? '99'),
  )

  // La tarjeta de una planeación
  const tarjeta = (p: Planeacion, mostrarClase: boolean) => (
    <button
      key={p.id}
      onClick={() => abrir(p)}
      className={`w-full text-left bg-white rounded-lg p-2 border-l-4 shadow-sm ${COLOR_AVANCE[avance(p)]}`}
    >
      <div className="flex items-center gap-2">
        <span className="font-medium flex-1 truncate">📝 {tituloDe(p)}</span>
        {p.impartida === 1 && <span className="text-xs text-green-700 shrink-0">✓ Impartida</span>}
        {avance(p) !== 'completa' && (
          <span className="text-xs text-amber-700 shrink-0">{avance(p) === 'vacia' ? 'Sin llenar' : 'Incompleta'}</span>
        )}
      </div>
      {mostrarClase && (
        <div className="text-xs text-slate-500">
          {[p.horaInicio, p.materia, nombreGrupo(p.grupoId)].filter(Boolean).join(' · ')}
        </div>
      )}
    </button>
  )

  const boton = 'inline-flex items-center gap-1.5 text-sm font-semibold ring-1 ring-slate-300 rounded-lg px-3 py-1.5 bg-white hover:bg-slate-50'

  return (
    <div>
      {/* Barra: semana, filtro y PDF */}
      <div className="bg-white rounded-xl shadow p-3 mb-4 flex flex-wrap items-center gap-2">
        <button className={boton} aria-label="Semana anterior" onClick={() => setLunes(sumarDias(lunes, -7))}>
          ◀
        </button>
        <span className="font-semibold min-w-32 text-center">{nombreSemana(lunes)}</span>
        <button className={boton} aria-label="Semana siguiente" onClick={() => setLunes(sumarDias(lunes, 7))}>
          ▶
        </button>
        {lunes !== lunesDe(fechaHoy) && (
          <button className="text-sm text-blue-700" onClick={() => setLunes(lunesDe(fechaHoy))}>
            Esta semana
          </button>
        )}
        <select
          className="border rounded-lg px-2 py-1 bg-white ml-auto"
          value={grupoId ?? ''}
          onChange={(e) => setGrupoId(e.target.value ? Number(e.target.value) : undefined)}
        >
          <option value="">Todos los grupos</option>
          {grupos.filter((g) => esActivo(g) || g.id === grupoId).map((g) => (
            <option key={g.id} value={g.id}>
              {g.nombre}
            </option>
          ))}
        </select>
        <button
          className={`${boton} disabled:opacity-50`}
          disabled={ordenadas.length === 0}
          onClick={() => descargarPlaneaciones(ordenadas, `Planeaciones ${nombreSemana(lunes)}`)}
        >
          📄 PDF de la semana
        </button>
        <button
          className={`${boton} disabled:opacity-50`}
          disabled={misPlanes.length === 0}
          title="Copiar las planeaciones de esta semana a otra"
          onClick={() => setCopiando(true)}
        >
          <Copy size={16} /> Copiar semana
        </button>
        <button className={boton} onClick={() => ir({ tipo: 'compartir', volver })}>
          <Package size={16} /> Compartir
        </button>
      </div>

      {copiando && (
        <CopiarSemana
          lunes={lunes}
          origen={misPlanes}
          grupo={nombreGrupo(grupoId)}
          cerrar={() => setCopiando(false)}
          listo={(destino) => {
            setCopiando(false)
            setCopiadas(`✅ Listo: copiaste la semana de ${nombreSemana(lunes)}. Ahora estás viendo la semana de destino.`)
            setLunes(destino)
          }}
        />
      )}
      {copiadas && (
        <p className="text-sm bg-green-50 border border-green-200 rounded-lg p-2 mb-3 flex gap-2">
          <span className="flex-1">{copiadas}</span>
          <button aria-label="Cerrar mensaje" onClick={() => setCopiadas(null)}>
            ×
          </button>
        </p>
      )}

      {totalClases > 0 && (
        <p className="text-sm text-slate-600 mb-3">
          Planeaste <b>{planeadas}</b> de <b>{totalClases}</b> clases de esta semana.
        </p>
      )}
      {clases.length === 0 && (
        <p className="text-sm text-slate-600 mb-3">
          💡 Si armas tu <b>Horario</b> (pestaña 🕘), aquí aparecerán tus clases de cada día listas para planear.
        </p>
      )}

      {/* Un renglón (teléfono) o una columna (PC) por día */}
      <div className={`grid gap-3 md:grid-cols-3 ${conSabado ? 'lg:grid-cols-6' : 'lg:grid-cols-5'}`}>
        {dias.map(({ fecha, filas, sueltas, libre }, i) => {
          if (i === 5 && !conSabado) return null
          const esHoy = fecha === fechaHoy
          const titulo = new Date(fecha + 'T12:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric' })
          return (
            <section key={fecha} className={`rounded-xl p-2 ${esHoy ? 'bg-blue-50 ring-2 ring-blue-300' : 'bg-slate-100'}`}>
              <h3 className="font-semibold text-sm mb-2 first-letter:uppercase">
                {titulo} {esHoy && <span className="text-blue-700">· hoy</span>}
              </h3>
              {libre && (
                <p className={`mb-2 rounded-lg px-2 py-1 text-xs font-semibold ${FONDO[libre.tipo]}`}>Sin clases · {libre.nombre}</p>
              )}
              <div className="space-y-2">
                {filas.map(({ clase: c, plan }) => (
                  <div key={c.id}>
                    <div className="text-xs text-slate-600 flex items-center gap-1 mb-1">
                      <span className="inline-block w-2 h-2 rounded-full" style={{ background: c.color }} />
                      {c.inicio} · {c.titulo}
                      {nombreGrupo(c.grupoId) && ` · ${nombreGrupo(c.grupoId)}`}
                    </div>
                    {plan ? (
                      tarjeta(plan, false)
                    ) : (
                      <button
                        className="w-full text-sm text-blue-700 border border-dashed border-blue-300 rounded-lg py-1 bg-white/60"
                        onClick={() => nueva({ fecha, ...datosDeClase(c) })}
                      >
                        ＋ Planear
                      </button>
                    )}
                  </div>
                ))}
                {sueltas.map((p) => tarjeta(p, true))}
                <button
                  className="w-full text-xs text-slate-500 hover:text-blue-700 py-1"
                  onClick={() => nueva({ fecha, grupoId })}
                >
                  ＋ Otra planeación
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
