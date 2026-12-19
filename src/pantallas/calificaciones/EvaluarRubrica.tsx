// ─────────────────────────────────────────────────────────────
// EvaluarRubrica.tsx — Ventana para calificar con rúbrica.
// Para cada criterio tocas el nivel que logró el alumno; la nota
// se calcula sola. "Guardar y siguiente" pasa al próximo alumno,
// así evalúas a todo el grupo sin cerrar la ventana.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Actividad, type Alumno, type EvalRubrica, type Nota, type Rubrica } from '../../db'
import { calcularRubrica, maxPuntos, notaDesdePct } from '../../rubricas/calculo'
import { borrarEvaluacion, descargarRubricasEvaluadas, guardarEvaluacion } from '../../rubricas/datos'
import { guardarNota } from '../../calificaciones/datos'
import { textoNota } from '../../calificaciones/calculo'
import Modal from './Modal'

type Props = {
  actividad: Actividad
  rubrica: Rubrica
  alumnos: Alumno[]
  inicio: number // posición del alumno con el que se abre
  notas: Map<string, Nota>
  nombreGrupo: string
  cerrar: () => void
}

export default function EvaluarRubrica(props: Props) {
  const { actividad, rubrica, alumnos, notas, cerrar } = props
  const [indice, setIndice] = useState(props.inicio)
  const evals = useLiveQuery(
    () => db.evalRubricas.where('actividadId').equals(actividad.id).toArray(),
    [actividad.id],
  )

  const alumno = alumnos[indice]
  const titulo = `📐 ${actividad.nombre} · ${rubrica.nombre}`
  if (!alumno) return null

  return (
    <Modal titulo={titulo} cerrar={cerrar} ancho="max-w-4xl">
      {evals === undefined ? (
        <p>⏳ Cargando…</p>
      ) : (
        // La "key" hace que el formulario empiece limpio con cada alumno
        <FormularioAlumno
          key={alumno.id}
          {...props}
          alumno={alumno}
          indice={indice}
          evaluacion={evals.find((e) => e.alumnoId === alumno.id)}
          nota={notas.get(`${actividad.id}-${alumno.id}`)}
          irA={(i) => (i >= alumnos.length ? cerrar() : setIndice(Math.max(0, i)))}
          evaluados={evals.length}
        />
      )}
    </Modal>
  )
}

function FormularioAlumno(
  props: Props & {
    alumno: Alumno
    indice: number
    evaluacion?: EvalRubrica
    nota?: Nota
    irA: (i: number) => void
    evaluados: number
  },
) {
  const { actividad, rubrica, alumnos, alumno, indice, evaluacion, nota, irA, nombreGrupo } = props
  const [elecciones, setElecciones] = useState<Record<string, string>>(() => ({ ...evaluacion?.elecciones }))
  const [comentario, setComentario] = useState(evaluacion?.comentario ?? '')
  const [cambiado, setCambiado] = useState(false)

  const res = calcularRubrica(rubrica, elecciones)
  const maximo = maxPuntos(rubrica)
  const valor = res.pct == null ? null : notaDesdePct(res.pct, actividad.max)

  function elegir(criterioId: string, nivelId: string) {
    setElecciones((e) => {
      const copia = { ...e }
      if (copia[criterioId] === nivelId) delete copia[criterioId] // tocar otra vez = quitar
      else copia[criterioId] = nivelId
      return copia
    })
    setCambiado(true)
  }

  async function guardar() {
    if (res.evaluados === 0) return
    await guardarEvaluacion(actividad, rubrica, alumno.id, elecciones, comentario)
    setCambiado(false)
  }

  // Al cambiar de alumno, si hubo cambios, se guardan primero
  async function mover(paso: number) {
    if (cambiado && res.evaluados > 0) await guardar()
    irA(indice + paso)
  }

  async function marcar(m: 'NE' | 'EX' | null) {
    await borrarEvaluacion(actividad.id, alumno.id)
    await guardarNota(actividad.grupoId, actividad.id, alumno.id, m ? { marca: m } : null)
    if (m) irA(indice + 1)
    else {
      setElecciones({})
      setComentario('')
      setCambiado(false)
    }
  }

  const notaActual = textoNota(nota)
  const boton = 'border rounded-lg px-3 py-1.5 text-sm bg-white'

  return (
    <div>
      {/* ── Alumno y navegación ── */}
      <div className="flex items-center gap-2 mb-3">
        <button className={boton} onClick={() => mover(-1)} disabled={indice === 0} aria-label="Alumno anterior">
          ◀
        </button>
        <div className="flex-1 text-center">
          <div className="font-semibold">{alumno.nombre}</div>
          <div className="text-xs text-slate-500">
            {indice + 1} de {alumnos.length} · {props.evaluados} evaluado(s)
            {notaActual && !evaluacion && ` · nota a mano: ${notaActual}`}
          </div>
        </div>
        <button className={boton} onClick={() => mover(1)} aria-label="Alumno siguiente">
          ▶
        </button>
      </div>

      {/* ── Un bloque por criterio con sus niveles ── */}
      <div className="space-y-3">
        {rubrica.criterios.map((c) => (
          <fieldset key={c.id} className="border rounded-xl p-2">
            <legend className="px-1 text-sm font-semibold">
              {c.nombre} <span className="font-normal text-slate-500">· {c.peso} %</span>
            </legend>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(auto-fit, minmax(140px, 1fr))` }}
            >
              {rubrica.niveles.map((n) => {
                const activo = elecciones[c.id] === n.id
                return (
                  <button
                    key={n.id}
                    onClick={() => elegir(c.id, n.id)}
                    aria-pressed={activo}
                    className={`text-left rounded-lg border p-2 text-xs transition ${
                      activo ? 'bg-green-600 text-white border-green-700' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-sm">
                      {n.nombre} <span className="font-normal opacity-75">({n.puntos})</span>
                    </div>
                    {c.descripciones[n.id] && <div className="mt-0.5">{c.descripciones[n.id]}</div>}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>

      <label className="block text-sm mt-3">
        Comentario para el alumno (opcional)
        <textarea
          className="w-full border rounded-lg p-2 text-sm"
          rows={2}
          value={comentario}
          onChange={(e) => {
            setComentario(e.target.value)
            setCambiado(true)
          }}
        />
      </label>

      {/* ── Resultado y botones ── */}
      <div className="sticky bottom-0 bg-white pt-3 mt-3 border-t">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <div className="flex-1">
            <span className="text-2xl font-bold">{valor ?? '—'}</span>
            <span className="text-slate-500"> / {actividad.max}</span>
            {res.pct != null && <span className="text-sm text-slate-500"> · {Math.round(res.pct * 100)} %</span>}
            {!res.completo && res.evaluados > 0 && (
              <span className="block text-xs text-amber-700">
                Faltan {res.total - res.evaluados} criterio(s): la nota se calcula solo con los elegidos.
              </span>
            )}
          </div>
          <span className="text-xs text-slate-500">Nivel más alto = {maximo} pts</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="bg-blue-600 text-white rounded-lg px-4 py-2 disabled:opacity-50"
            disabled={res.evaluados === 0}
            onClick={async () => {
              await guardar()
              irA(indice + 1)
            }}
          >
            {indice === alumnos.length - 1 ? 'Guardar y cerrar' : 'Guardar y siguiente ▶'}
          </button>
          <button className={boton} disabled={res.evaluados === 0 || !cambiado} onClick={guardar}>
            {cambiado ? 'Guardar' : '✓ Guardado'}
          </button>
          <button className={boton} onClick={() => marcar('NE')} title="No entregó (cuenta 0)">
            NE
          </button>
          <button className={boton} onClick={() => marcar('EX')} title="Exento (no cuenta)">
            EX
          </button>
          {(evaluacion || nota) && (
            <button className="text-sm text-red-600 px-2" onClick={() => marcar(null)}>
              Borrar
            </button>
          )}
          {evaluacion && (
            <button
              className={`${boton} ml-auto`}
              onClick={() => descargarRubricasEvaluadas(rubrica, actividad, nombreGrupo, [alumno])}
            >
              📄 PDF
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
