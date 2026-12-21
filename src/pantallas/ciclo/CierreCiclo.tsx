// ─────────────────────────────────────────────────────────────
// CierreCiclo.tsx — Cerrar el ciclo escolar (etapa 28).
// Una sola pantalla con 4 pasos:
//   1. Descargar un respaldo (por si acaso).
//   2. Qué ciclo termina y de qué nivel es tu escuela.
//   3. Qué pasa con cada grupo: pasa de grado contigo, o solo se archiva.
//   4. Opciones (copiar cómo evalúas, qué hacer con el horario) y ¡cerrar!
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, hoy, type Alumno, type Grupo } from '../../db'
import type { Pantalla } from '../../App'
import {
  adivinarNivel,
  cicloEscolar,
  revisarDecisiones,
  siguienteGrado,
  type DecisionGrupo,
  type Nivel,
} from '../../ciclo/calculo'
import { cerrarCiclo, type ResultadoCierre } from '../../ciclo/datos'
import { descargarRespaldo } from '../../respaldo/datos'
import { Regresar } from '../../ui/navegacion'

type Props = { ir: (p: Pantalla) => void }

// Lee lo necesario y, ya que todo cargó, muestra el formulario
export default function CierreCiclo({ ir }: Props) {
  const datos = useLiveQuery(async () => {
    const grupos = (await db.grupos.orderBy('nombre').toArray()).filter(esActivo)
    const alumnos = await db.alumnos.toArray()
    return { grupos, alumnos }
  })
  const [resultado, setResultado] = useState<ResultadoCierre | null>(null)

  if (resultado) return <Listo r={resultado} ir={ir} />
  if (!datos) return <p className="p-6">⏳ Cargando…</p>
  return <Formulario grupos={datos.grupos} alumnos={datos.alumnos} ir={ir} terminar={setResultado} />
}

function Formulario({
  grupos,
  alumnos,
  ir,
  terminar,
}: {
  grupos: Grupo[]
  alumnos: Alumno[]
  ir: (p: Pantalla) => void
  terminar: (r: ResultadoCierre) => void
}) {
  const [ciclo, setCiclo] = useState(() => cicloEscolar(hoy()))
  const [nivel, setNivel] = useState<Nivel>(() => adivinarNivel(grupos.map((g) => g.nombre)))
  const [respaldado, setRespaldado] = useState(false)
  const [copiarEvaluacion, setCopiarEvaluacion] = useState(true)
  const [horario, setHorario] = useState<'mover' | 'quitar'>('mover')
  const [abierto, setAbierto] = useState<number | null>(null) // grupo con la lista de alumnos abierta
  const [ocupado, setOcupado] = useState(false)

  // Una decisión por grupo. Al cambiar el nivel, se recalculan las sugerencias.
  const sugerir = (n: Nivel): DecisionGrupo[] =>
    grupos.map((g) => {
      const s = siguienteGrado(g.nombre, n)
      return { grupoId: g.id, cerrar: true, pasa: !s.egresa, destino: s.egresa ? '' : s.nombre, quedan: [] }
    })
  const [decisiones, setDecisiones] = useState<DecisionGrupo[]>(() => sugerir(nivel))

  const cambiar = (grupoId: number, c: Partial<DecisionGrupo>) =>
    setDecisiones((ds) => ds.map((d) => (d.grupoId === grupoId ? { ...d, ...c } : d)))

  function cambiarNivel(n: Nivel) {
    setNivel(n)
    setDecisiones(sugerir(n))
  }

  if (grupos.length === 0)
    return (
      <section className="bg-white rounded-xl shadow p-6 text-center space-y-3">
        <p>No tienes grupos activos que cerrar.</p>
        <button className="text-blue-700" onClick={() => ir({ tipo: 'grupos' })}>
          ← Grupos
        </button>
      </section>
    )

  const siguen = grupos.filter((g) => !decisiones.find((d) => d.grupoId === g.id)?.cerrar).map((g) => g.nombre)
  const problemas = revisarDecisiones(decisiones, siguen)
  const aCerrar = decisiones.filter((d) => d.cerrar)
  const pasan = aCerrar.filter((d) => d.pasa)

  async function cerrar() {
    const texto =
      `Se archivarán ${aCerrar.length} grupo(s) del ciclo ${ciclo}` +
      (pasan.length ? ` y se crearán ${pasan.length} grupo(s) nuevo(s): ${pasan.map((d) => d.destino.trim()).join(', ')}` : '') +
      '.\n\nLos grupos archivados se pueden consultar (y reactivar) en 👥 Grupos → Ciclos anteriores. ¿Cerrar el ciclo?'
    if (!confirm(texto)) return
    setOcupado(true)
    try {
      terminar(await cerrarCiclo({ ciclo, decisiones, copiarEvaluacion, horario }))
    } catch (e) {
      alert('No se pudo cerrar el ciclo (no se cambió nada): ' + (e as Error).message)
      setOcupado(false)
    }
  }

  const paso = 'bg-white rounded-xl shadow p-4 space-y-2'
  return (
    <section className="space-y-4">
      <div>
        <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />
        <h2 className="text-2xl font-bold text-slate-900">Cerrar ciclo escolar</h2>
      </div>
      <p className="text-sm text-slate-600">
        Al cerrar, tus grupos actuales se <b>archivan</b> con todo su historial (listas, calificaciones, avisos, diario):
        no se borra nada y los puedes consultar cuando quieras. Los grupos que <b>pasan de grado contigo</b> empiezan el
        ciclo nuevo limpios, con los mismos alumnos y los contactos de sus papás.
      </p>

      <div className={paso}>
        <h3 className="font-semibold">1. Por si acaso: un respaldo</h3>
        <p className="text-sm text-slate-600">Descarga una copia de todo como está hoy (etapa 27).</p>
        <button
          className="border border-blue-600 text-blue-700 rounded-lg px-3 py-1"
          onClick={() =>
            descargarRespaldo()
              .then(() => setRespaldado(true))
              .catch((e) => alert('No se pudo crear el respaldo: ' + e.message))
          }
        >
          {respaldado ? '✅ Respaldo descargado' : '⬇️ Descargar respaldo'}
        </button>
      </div>

      <div className={paso}>
        <h3 className="font-semibold">2. El ciclo que termina</h3>
        <div className="flex flex-wrap gap-3 text-sm">
          <label>
            Ciclo{' '}
            <input className="border rounded-lg px-2 py-1 w-32" value={ciclo} onChange={(e) => setCiclo(e.target.value)} />
          </label>
          <label>
            Nivel{' '}
            <select className="border rounded-lg px-2 py-1" value={nivel} onChange={(e) => cambiarNivel(e.target.value as Nivel)}>
              <option value="primaria">Primaria (1° a 6°)</option>
              <option value="secundaria">Secundaria (1° a 3°)</option>
              <option value="otro">Otro (sin último grado)</option>
            </select>
          </label>
        </div>
        <p className="text-xs text-slate-500">El nivel sirve para saber qué grupos egresan (6° de primaria, 3° de secundaria).</p>
      </div>

      <div className={paso}>
        <h3 className="font-semibold">3. ¿Qué pasa con cada grupo?</h3>
        <ul className="space-y-3">
          {grupos.map((g) => {
            const d = decisiones.find((x) => x.grupoId === g.id)!
            const suyos = alumnos.filter((a) => a.grupoId === g.id).sort((a, b) => a.nombre.localeCompare(b.nombre))
            const quedan = new Set(d.quedan)
            return (
              <li key={g.id} className={`border rounded-xl p-3 space-y-2 ${d.cerrar ? '' : 'opacity-60'}`}>
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={d.cerrar} onChange={(e) => cambiar(g.id, { cerrar: e.target.checked })} />
                  {g.nombre}
                  <span className="text-xs text-slate-500 font-normal">({suyos.length} alumnos)</span>
                </label>
                {!d.cerrar ? (
                  <p className="text-xs text-slate-500">Este grupo sigue igual en el ciclo nuevo (no se toca).</p>
                ) : (
                  <div className="space-y-2 text-sm pl-6">
                    <label className="flex items-center gap-2 flex-wrap">
                      <input type="radio" checked={d.pasa} onChange={() => cambiar(g.id, { pasa: true, destino: d.destino || siguienteGrado(g.nombre, 'otro').nombre })} />
                      Pasa de grado conmigo, como
                      <input
                        className="border rounded-lg px-2 py-0.5 w-32"
                        aria-label={`Nombre nuevo de ${g.nombre}`}
                        value={d.destino}
                        disabled={!d.pasa}
                        onChange={(e) => cambiar(g.id, { destino: e.target.value })}
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" checked={!d.pasa} onChange={() => cambiar(g.id, { pasa: false })} />
                      Solo archivar (egresa, o ya no seré su docente)
                    </label>
                    {d.pasa && suyos.length > 0 && (
                      <div>
                        <button className="text-blue-700 text-xs" onClick={() => setAbierto(abierto === g.id ? null : g.id)}>
                          {abierto === g.id ? '▾' : '▸'} Pasan {suyos.length - quedan.size} de {suyos.length} alumnos
                          {quedan.size > 0 && ` (se quedan ${quedan.size})`}
                        </button>
                        {abierto === g.id && (
                          <ul className="mt-1 grid sm:grid-cols-2 gap-x-3">
                            {suyos.map((a) => (
                              <li key={a.id}>
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={!quedan.has(a.id)}
                                    onChange={(e) =>
                                      cambiar(g.id, {
                                        quedan: e.target.checked ? d.quedan.filter((x) => x !== a.id) : [...d.quedan, a.id],
                                      })
                                    }
                                  />
                                  {a.nombre}
                                </label>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-slate-500">
          Desmarca a quien no pasa (baja, cambio de escuela, repite). Sus datos se quedan en el grupo archivado.
        </p>
      </div>

      <div className={paso}>
        <h3 className="font-semibold">4. Opciones para los grupos nuevos</h3>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={copiarEvaluacion} onChange={(e) => setCopiarEvaluacion(e.target.checked)} />
          <span>
            Copiar cómo evalúo (criterios con sus porcentajes, periodos y redondeo). Sin actividades ni calificaciones; las
            fechas de los periodos se ponen de nuevo.
          </span>
        </label>
        <p className="text-sm font-medium pt-1">Las clases de estos grupos en mi horario:</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" checked={horario === 'mover'} onChange={() => setHorario('mover')} />
          <span>Pasarlas al grupo nuevo (mismo día y hora). Los grupos que solo se archivan pierden sus clases.</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" checked={horario === 'quitar'} onChange={() => setHorario('quitar')} />
          <span>Quitarlas del horario (voy a armar mi horario nuevo).</span>
        </label>
        <p className="text-xs text-slate-500">Las clases que no son de estos grupos no se tocan.</p>
      </div>

      {problemas.length > 0 && (
        <ul className="text-sm bg-amber-50 border border-amber-200 rounded-lg p-2">
          {problemas.map((p) => (
            <li key={p}>⚠️ {p}</li>
          ))}
        </ul>
      )}
      <button
        className="w-full bg-blue-600 text-white rounded-lg py-3 font-medium disabled:opacity-50"
        disabled={problemas.length > 0 || ocupado}
        onClick={() => void cerrar()}
      >
        {ocupado ? '⏳ Cerrando…' : `🎓 Cerrar el ciclo ${ciclo}`}
      </button>
    </section>
  )
}

function Listo({ r, ir }: { r: ResultadoCierre; ir: (p: Pantalla) => void }) {
  return (
    <section className="bg-white rounded-xl shadow p-6 space-y-3 text-center">
      <div className="text-4xl">🎉</div>
      <h2 className="text-lg font-semibold">¡Ciclo cerrado!</h2>
      <p className="text-sm text-slate-600">
        Archivaste {r.archivados} grupo(s)
        {r.nuevos > 0 && ` y creaste ${r.nuevos} grupo(s) nuevo(s) con ${r.alumnos} alumno(s)`}.
        {r.clasesMovidas > 0 && ` ${r.clasesMovidas} clase(s) del horario pasaron a los grupos nuevos.`}
        {r.clasesQuitadas > 0 && ` Se quitaron ${r.clasesQuitadas} clase(s) del horario.`}
      </p>
      <p className="text-sm text-slate-600">
        El ciclo pasado está en <b>👥 Grupos → 📦 Ciclos anteriores</b>. Revisa las fechas de tus periodos en ⚙️
        Configurar de cada grupo nuevo.
      </p>
      <button className="bg-blue-600 text-white rounded-lg px-4 py-2" onClick={() => ir({ tipo: 'grupos' })}>
        👥 Ir a mis grupos
      </button>
    </section>
  )
}
