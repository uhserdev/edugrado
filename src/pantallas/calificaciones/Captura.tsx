// ─────────────────────────────────────────────────────────────
// Captura.tsx — Tabla rápida para capturar calificaciones.
// Filas = alumnos, columnas = actividades del periodo.
// Teclado: Enter/↓ siguiente alumno · ↑ anterior · ←/→ otra actividad
// Se puede escribir: un número, NE (no entregó = 0) o EX (exento, no cuenta).
// En tablet/teléfono: toca una celda y usa los botones NE · EX · Máx.
// Etapa 17: si la actividad tiene rúbrica (📐), la celda es un botón
// que abre la ventana para evaluar con la rúbrica.
// ─────────────────────────────────────────────────────────────
import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Actividad, type Nota, type Rubrica } from '../../db'
import { estadoDe, formatear, leerCaptura, textoNota } from '../../calificaciones/calculo'
import { borrarActividad, guardarNota, type CalifListo } from '../../calificaciones/datos'
import { claseEstado } from './colores'
import Modal from './Modal'
import EvaluarRubrica from './EvaluarRubrica'
import { borrarEvaluacion, descargarRubricasEvaluadas, recalcularNotas } from '../../rubricas/datos'

type Props = { calif: CalifListo; periodoId: number; verAlumno: (id: number) => void }

export default function Captura({ calif, periodoId, verAlumno }: Props) {
  const { datos, alumnos, resultados } = calif
  const { cfg } = datos
  const grupoId = cfg.grupoId
  const foco = useRef<{ fila: number; col: number } | null>(null)
  const [editando, setEditando] = useState<Actividad | null>(null)
  const [evaluando, setEvaluando] = useState<{ actividad: Actividad; fila: number } | null>(null)

  // Rúbricas de la biblioteca (etapa 17), por id
  const listaRubricas = useLiveQuery(() => db.rubricas.orderBy('nombre').toArray())
  const rubricas = useMemo(() => new Map((listaRubricas ?? []).map((r) => [r.id, r])), [listaRubricas])
  const rubricaDe = (a: Actividad) => (a.rubricaId != null ? rubricas.get(a.rubricaId) : undefined)

  const criteriosAct = datos.criterios.filter((c) => c.tipo === 'actividades')
  const colorDe = new Map(datos.criterios.map((c) => [c.id, c.color]))
  const nombreCrit = new Map(datos.criterios.map((c) => [c.id, c.nombre]))

  // Actividades del periodo, agrupadas por criterio y luego por fecha
  const ordenCrit = new Map(datos.criterios.map((c) => [c.id, c.orden]))
  const actividades = datos.actividades
    .filter((a) => a.periodoId === periodoId)
    .sort(
      (a, b) =>
        (ordenCrit.get(a.criterioId) ?? 0) - (ordenCrit.get(b.criterioId) ?? 0) ||
        a.fecha.localeCompare(b.fecha) ||
        a.id - b.id,
    )

  const notas = useMemo(() => {
    const m = new Map<string, Nota>()
    for (const n of datos.notas) m.set(`${n.actividadId}-${n.alumnoId}`, n)
    return m
  }, [datos.notas])

  // ── Mover el cursor entre celdas ──
  function enfocar(fila: number, col: number): boolean {
    const el = document.getElementById(`c-${fila}-${col}`) as HTMLInputElement | HTMLButtonElement | null
    el?.focus()
    return el != null
  }

  async function guardar(act: Actividad, alumnoId: number, input: HTMLInputElement, anterior: string) {
    if (input.value.trim().toUpperCase() === anterior.toUpperCase()) return
    const c = leerCaptura(input.value, act.max)
    if (c === 'error') {
      input.classList.add('ring-2', 'ring-red-500')
      input.title = `Escribe un número de 0 a ${act.max}, NE o EX`
      return
    }
    input.classList.remove('ring-2', 'ring-red-500')
    await guardarNota(grupoId, act.id, alumnoId, c === 'vacio' ? null : c)
  }

  function teclas(e: React.KeyboardEvent<HTMLInputElement>, fila: number, col: number, anterior: string) {
    const ultimaFila = alumnos.length - 1
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      const destino = fila < ultimaFila ? [fila + 1, col] : [0, col + 1] // al terminar la columna, pasa a la siguiente
      // Si ya no hay más celdas, salimos de la celda para que se guarde
      if (!enfocar(destino[0], destino[1])) e.currentTarget.blur()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      enfocar(fila - 1, col)
    } else if (e.key === 'ArrowRight' && e.currentTarget.selectionEnd === e.currentTarget.value.length) {
      enfocar(fila, col + 1)
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      enfocar(fila, col - 1)
    } else if (e.key === 'Escape') {
      e.currentTarget.value = anterior
      e.currentTarget.blur()
    }
  }

  // Celdas con rúbrica: son botones. Enter/Espacio abre la rúbrica; las flechas mueven.
  function teclasBoton(e: React.KeyboardEvent<HTMLButtonElement>, fila: number, col: number) {
    const mov: Record<string, [number, number]> = {
      ArrowDown: [fila + 1, col],
      ArrowUp: [fila - 1, col],
      ArrowRight: [fila, col + 1],
      ArrowLeft: [fila, col - 1],
    }
    const destino = mov[e.key]
    if (destino) {
      e.preventDefault()
      enfocar(destino[0], destino[1])
    }
  }

  // Botones NE / EX / Máx / Borrar para la celda con el cursor (útil en tablet)
  async function marcar(tipo: 'NE' | 'EX' | 'MAX' | 'BORRAR') {
    const f = foco.current
    if (!f) return
    const act = actividades[f.col]
    const al = alumnos[f.fila]
    if (!act || !al) return
    // Si tenía evaluación con rúbrica, la quitamos: ahora manda la nota a mano
    if (act.rubricaId != null) await borrarEvaluacion(act.id, al.id)
    const nota =
      tipo === 'BORRAR' ? null : tipo === 'MAX' ? { valor: act.max } : { marca: tipo }
    await guardarNota(grupoId, act.id, al.id, nota)
    // Pasa al siguiente alumno (espera un instante a que la tabla se redibuje)
    setTimeout(() => enfocar(Math.min(f.fila + 1, alumnos.length - 1), f.col), 30)
  }

  // Promedio del grupo en cada actividad (cuánto les fue a todos)
  function promedioActividad(act: Actividad): string {
    let suma = 0
    let n = 0
    for (const al of alumnos) {
      const nota = notas.get(`${act.id}-${al.id}`)
      if (!nota || nota.marca === 'EX' || (nota.valor == null && !nota.marca)) continue
      suma += nota.marca === 'NE' ? 0 : (nota.valor ?? 0)
      n++
    }
    return n ? (suma / n).toFixed(1) : '—'
  }

  const boton = 'border rounded-lg px-3 py-1 text-sm bg-white active:bg-slate-100'

  return (
    <div>
      <NuevaActividad
        grupoId={grupoId}
        periodoId={periodoId}
        criterios={criteriosAct}
        maxPorDefecto={cfg.escala}
        rubricas={listaRubricas ?? []}
      />

      {actividades.length === 0 ? (
        <p className="text-slate-500 mt-4">
          Aún no hay actividades en este periodo. Crea la primera arriba (ej. “Examen 1”, “Tarea 3”).
          <br />
          La asistencia y la participación se califican solas, no necesitas capturarlas aquí.
        </p>
      ) : (
        <>
          <div className="sticky top-0 z-20 bg-slate-50 py-2 flex flex-wrap items-center gap-2 print:hidden">
            {/* onMouseDown + preventDefault: el botón NO le quita el cursor a la celda */}
            {(['NE', 'EX', 'MAX', 'BORRAR'] as const).map((t) => (
              <button
                key={t}
                className={boton}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => marcar(t)}
              >
                {t === 'MAX' ? 'Máx' : t === 'BORRAR' ? '⌫ Borrar' : t}
              </button>
            ))}
            <span className="text-xs text-slate-500">
              NE = no entregó (cuenta 0) · EX = exento (no cuenta) · Enter = siguiente
            </span>
          </div>

          <div className="overflow-x-auto bg-white rounded-xl shadow">
            <table className="text-sm border-collapse">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white text-left p-2 min-w-40 border-b">Alumno</th>
                  {actividades.map((a) => (
                    <th
                      key={a.id}
                      className="p-1 border-b border-l align-bottom min-w-16 cursor-pointer hover:bg-slate-50"
                      style={{ borderTop: `4px solid ${colorDe.get(a.criterioId) ?? '#94a3b8'}` }}
                      onClick={() => setEditando(a)}
                      title={`${nombreCrit.get(a.criterioId)} · toca para editar`}
                    >
                      <div className="font-medium leading-tight max-w-24 mx-auto break-words">
                        {rubricaDe(a) && <span title={`Rúbrica: ${rubricaDe(a)!.nombre}`}>📐 </span>}
                        {a.nombre}
                      </div>
                      <div className="text-xs text-slate-500 font-normal">/{a.max}</div>
                    </th>
                  ))}
                  <th className="p-2 border-b border-l bg-slate-50">Prom.</th>
                </tr>
              </thead>
              <tbody>
                {alumnos.map((al, fila) => {
                  const res = resultados.get(al.id)?.periodos.get(periodoId)
                  return (
                    <tr key={al.id} className="even:bg-slate-50/60">
                      <td className="sticky left-0 z-10 bg-white p-2 border-b whitespace-nowrap">
                        <button className="text-left hover:underline" onClick={() => verAlumno(al.id)}>
                          {al.nombre}
                        </button>
                      </td>
                      {actividades.map((a, col) => {
                        const texto = textoNota(notas.get(`${a.id}-${al.id}`))
                        if (rubricaDe(a))
                          return (
                            <td key={a.id} className="border-b border-l p-0.5">
                              <button
                                id={`c-${fila}-${col}`}
                                aria-label={`${al.nombre} · ${a.nombre} · evaluar con rúbrica`}
                                className={`w-full min-w-14 text-center rounded px-1 py-1.5 outline-none focus:ring-2 focus:ring-blue-500 hover:bg-blue-50 ${
                                  texto === 'NE' ? 'text-red-600 font-semibold' : texto === 'EX' ? 'text-slate-400' : ''
                                }`}
                                onFocus={() => (foco.current = { fila, col })}
                                onKeyDown={(e) => teclasBoton(e, fila, col)}
                                onClick={() => setEvaluando({ actividad: a, fila })}
                              >
                                {texto || <span className="text-blue-400">📐</span>}
                              </button>
                            </td>
                          )
                        return (
                          <td key={a.id} className="border-b border-l p-0.5">
                            <input
                              // la "key" cambia si cambia la nota → la celda se refresca sola
                              key={`${a.id}-${al.id}-${texto}`}
                              id={`c-${fila}-${col}`}
                              defaultValue={texto}
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label={`${al.nombre} · ${a.nombre}`}
                              className={`w-full min-w-14 text-center rounded px-1 py-1.5 outline-none focus:ring-2 focus:ring-blue-500 ${
                                texto === 'NE' ? 'text-red-600 font-semibold' : texto === 'EX' ? 'text-slate-400' : ''
                              }`}
                              onFocus={(e) => {
                                e.target.select()
                                foco.current = { fila, col }
                              }}
                              onBlur={(e) => guardar(a, al.id, e.target, texto)}
                              onKeyDown={(e) => teclas(e, fila, col, texto)}
                            />
                          </td>
                        )
                      })}
                      <td className="border-b border-l p-1 text-center">
                        <span
                          className={`inline-block rounded px-2 py-0.5 font-semibold ${claseEstado(estadoDe(res?.valor ?? null, cfg))}`}
                          title={res?.parcial ? 'Parcial: aún faltan criterios por calificar' : ''}
                        >
                          {formatear(res?.valor, cfg)}
                          {res?.parcial && res.valor != null ? '*' : ''}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="text-xs text-slate-500">
                  <td className="sticky left-0 bg-white p-2">Promedio del grupo</td>
                  {actividades.map((a) => (
                    <td key={a.id} className="text-center border-l p-1">
                      {promedioActividad(a)}
                    </td>
                  ))}
                  <td className="border-l" />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="text-xs text-slate-500 mt-2">
            * Promedio parcial: algún criterio aún no tiene calificaciones, así que se calcula solo con lo que ya hay.
          </p>
        </>
      )}

      {evaluando && rubricaDe(evaluando.actividad) && (
        <EvaluarRubrica
          actividad={evaluando.actividad}
          rubrica={rubricaDe(evaluando.actividad)!}
          alumnos={alumnos}
          inicio={evaluando.fila}
          notas={notas}
          nombreGrupo={calif.grupo?.nombre ?? ''}
          cerrar={() => setEvaluando(null)}
        />
      )}

      {editando && (
        <EditarActividad
          actividad={editando}
          rubricas={listaRubricas ?? []}
          evaluar={() => {
            setEditando(null)
            setEvaluando({ actividad: editando, fila: 0 })
          }}
          pdfGrupo={() => {
            const r = rubricaDe(editando)
            return r ? descargarRubricasEvaluadas(r, editando, calif.grupo?.nombre ?? '', alumnos) : Promise.resolve(false)
          }}
          criterios={criteriosAct}
          alumnoIds={alumnos.map((a) => a.id)}
          notas={notas}
          cerrar={() => setEditando(null)}
        />
      )}
    </div>
  )
}

// ── Formulario: nueva actividad ──────────────────────────────
function NuevaActividad(props: {
  grupoId: number
  periodoId: number
  criterios: { id: number; nombre: string }[]
  maxPorDefecto: number
  rubricas: Rubrica[]
}) {
  const { grupoId, periodoId, criterios, maxPorDefecto, rubricas } = props
  const [rubricaId, setRubricaId] = useState<number | ''>('')
  const [nombre, setNombre] = useState('')
  const [criterioId, setCriterioId] = useState<number | ''>('')
  const [max, setMax] = useState(String(maxPorDefecto))
  const [fecha, setFecha] = useState(hoy())

  const critElegido = criterioId === '' ? criterios[0]?.id : criterioId

  async function crear(e: React.FormEvent) {
    e.preventDefault()
    const m = Number(max)
    if (!nombre.trim() || !critElegido || !(m > 0)) return
    await db.actividades.add({
      grupoId,
      periodoId,
      criterioId: critElegido,
      nombre: nombre.trim(),
      fecha,
      max: m,
      rubricaId: rubricaId === '' ? undefined : rubricaId,
    })
    setNombre('')
  }

  if (criterios.length === 0)
    return (
      <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">
        No tienes criterios de tipo “actividades”. Agrégalos en ⚙️ Configurar.
      </p>
    )

  return (
    <form onSubmit={crear} className="flex flex-wrap gap-2 items-end bg-white rounded-xl shadow p-3 print:hidden">
      <label className="flex-1 min-w-40 text-sm">
        Nueva actividad
        <input
          className="w-full border rounded-lg px-3 py-2"
          placeholder="Ej. Examen 1"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
      </label>
      <label className="text-sm">
        Criterio
        <select
          className="block border rounded-lg px-2 py-2 bg-white"
          value={critElegido}
          onChange={(e) => setCriterioId(Number(e.target.value))}
        >
          {criterios.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm w-20">
        Vale
        <input
          className="w-full border rounded-lg px-2 py-2"
          type="number"
          min="1"
          step="any"
          value={max}
          onChange={(e) => setMax(e.target.value)}
        />
      </label>
      <label className="text-sm">
        Fecha
        <input
          className="block border rounded-lg px-2 py-2"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
      </label>
      {rubricas.length > 0 && (
        <label className="text-sm">
          Rúbrica
          <select
            className="block border rounded-lg px-2 py-2 bg-white max-w-44"
            value={rubricaId}
            onChange={(e) => setRubricaId(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">Sin rúbrica</option>
            {rubricas.map((r) => (
              <option key={r.id} value={r.id}>
                📐 {r.nombre}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="bg-blue-600 text-white rounded-lg px-4 py-2">Agregar</button>
    </form>
  )
}

// ── Ventana: editar o borrar una actividad ───────────────────
function EditarActividad(props: {
  actividad: Actividad
  rubricas: Rubrica[]
  evaluar: () => void
  pdfGrupo: () => Promise<boolean>
  criterios: { id: number; nombre: string }[]
  alumnoIds: number[]
  notas: Map<string, Nota>
  cerrar: () => void
}) {
  const { actividad: a, rubricas, evaluar, pdfGrupo, criterios, alumnoIds, notas, cerrar } = props
  const [rubricaId, setRubricaId] = useState<number | ''>(a.rubricaId ?? '')
  const [sinEvaluaciones, setSinEvaluaciones] = useState(false)
  const [nombre, setNombre] = useState(a.nombre)
  const [criterioId, setCriterioId] = useState(a.criterioId)
  const [max, setMax] = useState(String(a.max))
  const [fecha, setFecha] = useState(a.fecha)

  const vacios = alumnoIds.filter((id) => {
    const n = notas.get(`${a.id}-${id}`)
    return !n || (n.valor == null && !n.marca)
  })

  async function guardarCambios() {
    const m = Number(max)
    if (!nombre.trim() || !(m > 0)) return
    // Si bajas el máximo, las notas mayores se ajustan al nuevo máximo
    if (m < a.max) {
      const altas = await db.notas.where('actividadId').equals(a.id).filter((n) => (n.valor ?? 0) > m).toArray()
      await db.notas.bulkPut(altas.map((n) => ({ ...n, valor: m })))
    }
    const nuevaRubrica = rubricaId === '' ? undefined : rubricaId
    if (nuevaRubrica !== a.rubricaId) {
      // Cambiar de rúbrica: las evaluaciones viejas ya no sirven (las notas SÍ se quedan)
      const viejas = await db.evalRubricas.where('actividadId').equals(a.id).count()
      if (viejas > 0 && !confirm(`Hay ${viejas} alumno(s) evaluados con la rúbrica anterior. Sus notas se quedan, pero se borra el detalle de la rúbrica. ¿Continuar?`))
        return
      await db.evalRubricas.where('actividadId').equals(a.id).delete()
    }
    await db.actividades.update(a.id, { nombre: nombre.trim(), criterioId, max: m, fecha, rubricaId: nuevaRubrica })
    // Con rúbrica, si cambió lo que vale la actividad, se recalculan sus notas
    const r = rubricas.find((x) => x.id === nuevaRubrica)
    if (r && m !== a.max && nuevaRubrica === a.rubricaId) await recalcularNotas(r)
    cerrar()
  }

  async function llenarVacios(nota: { valor?: number; marca?: 'NE' | 'EX' }) {
    await db.notas.bulkAdd(vacios.map((alumnoId) => ({ grupoId: a.grupoId, actividadId: a.id, alumnoId, ...nota })))
    cerrar()
  }

  async function borrar() {
    if (confirm(`¿Borrar “${a.nombre}” y todas sus calificaciones?`)) {
      await borrarActividad(a.id)
      cerrar()
    }
  }

  const campo = 'w-full border rounded-lg px-3 py-2'
  return (
    <Modal titulo="Editar actividad" cerrar={cerrar}>
      <div className="space-y-3">
        <label className="block text-sm">
          Nombre
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-sm col-span-1">
            Vale
            <input className={campo} type="number" min="1" step="any" value={max} onChange={(e) => setMax(e.target.value)} />
          </label>
          <label className="text-sm col-span-2">
            Fecha
            <input className={campo} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>
        <label className="block text-sm">
          Criterio
          <select className={`${campo} bg-white`} value={criterioId} onChange={(e) => setCriterioId(Number(e.target.value))}>
            {criterios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Rúbrica (opcional)
          <select
            className={`${campo} bg-white`}
            value={rubricaId}
            onChange={(e) => setRubricaId(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">Sin rúbrica (capturar número)</option>
            {rubricas.map((r) => (
              <option key={r.id} value={r.id}>
                📐 {r.nombre}
              </option>
            ))}
          </select>
          {rubricas.length === 0 && (
            <span className="text-xs text-slate-500">Crea rúbricas en 📐 Rúbricas (arriba).</span>
          )}
        </label>
        <button className="w-full bg-blue-600 text-white rounded-lg py-2" onClick={guardarCambios}>
          Guardar
        </button>

        {a.rubricaId != null && rubricaId === a.rubricaId && (
          <div className="border-t pt-3 flex gap-2">
            <button className="flex-1 border rounded-lg py-2 text-sm" onClick={evaluar}>
              📐 Evaluar con rúbrica
            </button>
            <button
              className="flex-1 border rounded-lg py-2 text-sm"
              onClick={async () => setSinEvaluaciones(!(await pdfGrupo()))}
            >
              📄 PDF del grupo
            </button>
          </div>
        )}
        {sinEvaluaciones && <p className="text-xs text-amber-700">Aún no hay alumnos evaluados con la rúbrica.</p>}

        {vacios.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-sm text-slate-600 mb-2">{vacios.length} alumno(s) sin calificación en esta actividad:</p>
            <div className="flex gap-2">
              <button className="flex-1 border rounded-lg py-2 text-sm" onClick={() => llenarVacios({ marca: 'NE' })}>
                Marcar como NE
              </button>
              <button className="flex-1 border rounded-lg py-2 text-sm" onClick={() => llenarVacios({ valor: a.max })}>
                Poner {a.max} (máximo)
              </button>
            </div>
          </div>
        )}

        <button className="w-full text-red-600 text-sm py-2" onClick={borrar}>
          Borrar actividad
        </button>
      </div>
    </Modal>
  )
}
