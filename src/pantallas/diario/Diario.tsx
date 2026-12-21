// ─────────────────────────────────────────────────────────────
// Diario.tsx — Diario de seguimiento (etapa 29).
// Anotaciones con fecha sobre tus alumnos: logros, conducta o
// cualquier nota. Se ven aquí, en la ficha del alumno, se pueden
// mandar en un aviso a sus papás y salir en su boleta.
//   • Sin alumnoId: todo el grupo (con filtros).
//   • Con alumnoId: solo ese alumno, incluidos sus ciclos anteriores.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type EntradaDiario, type TipoDiario } from '../../db'
import type { Pantalla } from '../../App'
import { FRASES, LISTA_TIPOS, TIPOS, contarTipos, idsDelAlumno, plantillaPara, porFecha } from '../../diario/calculo'
import { agregarEntradas, borrarEntrada, cambiarEntrada, type Borrador } from '../../diario/datos'
import { Regresar } from '../../ui/navegacion'

type Props = { grupoId: number; alumnoId?: number; volver?: Pantalla; ir: (p: Pantalla) => void }

const fechaLarga = (f: string) =>
  new Date(f + 'T12:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export default function Diario({ grupoId, alumnoId, volver, ir }: Props) {
  const datos = useLiveQuery(async () => {
    const [grupos, alumnos] = await Promise.all([db.grupos.toArray(), db.alumnos.toArray()])
    // De un alumno: también lo de sus ciclos anteriores (etapa 28)
    const entradas = alumnoId
      ? await db.diario.where('alumnoId').anyOf(idsDelAlumno(alumnoId, alumnos)).toArray()
      : await db.diario.where('grupoId').equals(grupoId).toArray()
    return { grupos, alumnos, entradas }
  }, [grupoId, alumnoId])

  const [borrador, setBorrador] = useState<Borrador>({ tipo: 'logro', texto: '', fecha: hoy(), enBoleta: false })
  const [elegidos, setElegidos] = useState<Set<number>>(new Set(alumnoId ? [alumnoId] : []))
  const [filtroAlumno, setFiltroAlumno] = useState<number | ''>('')
  const [filtroTipo, setFiltroTipo] = useState<TipoDiario | ''>('')
  const [editando, setEditando] = useState<{ id: number; texto: string } | null>(null)
  const [guardado, setGuardado] = useState('')

  if (!datos) return <p className="p-6">⏳ Cargando…</p>
  const grupo = datos.grupos.find((g) => g.id === grupoId)
  const delGrupo = datos.alumnos.filter((a) => a.grupoId === grupoId).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const alumno = datos.alumnos.find((a) => a.id === alumnoId)
  const nombreDe = (id: number) => datos.alumnos.find((a) => a.id === id)?.nombre ?? '(alumno borrado)'
  const grupoDe = (id: number) => datos.grupos.find((g) => g.id === id)
  const aqui: Pantalla = { tipo: 'diario', grupoId, alumnoId, volver }

  const lista = datos.entradas.filter(
    (e) => (filtroAlumno === '' || e.alumnoId === filtroAlumno) && (filtroTipo === '' || e.tipo === filtroTipo),
  )
  const cuenta = contarTipos(lista)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    const para = delGrupo.filter((a) => elegidos.has(a.id))
    if (!borrador.texto.trim() || para.length === 0) return
    await agregarEntradas(para, {
      tipo: borrador.tipo,
      texto: borrador.texto,
      fecha: borrador.fecha || hoy(),
      enBoleta: borrador.enBoleta ? 1 : 0,
    })
    setGuardado(`✅ Guardado${para.length > 1 ? ` para ${para.length} alumnos` : ''}.`)
    setBorrador({ ...borrador, texto: '' })
    if (!alumnoId) setElegidos(new Set()) // en el grupo: listo para el siguiente alumno
    setTimeout(() => setGuardado(''), 2500)
  }

  function alternar(id: number) {
    const s = new Set(elegidos)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setElegidos(s)
  }

  const avisar = (e: EntradaDiario) => {
    // Si la anotación es de un ciclo anterior, avisamos con el alumno de ahora
    const actual = alumno ?? datos.alumnos.find((a) => a.id === e.alumnoId)
    if (!actual) return
    ir({ tipo: 'avisos', grupoId: actual.grupoId, pestana: 'enviar', alumnoId: actual.id, plantilla: plantillaPara(e.tipo), volver: aqui })
  }

  return (
    <section className="space-y-4">
      <div>
        <Regresar texto={volver ? 'Volver' : 'Grupos'} onClick={() => ir(volver ?? { tipo: 'grupos' })} />
        <h2 className="text-2xl font-bold text-slate-900">Diario {alumno ? `de ${alumno.nombre}` : `de ${grupo?.nombre ?? ''}`}</h2>
        <p className="text-sm text-slate-500">
          {alumno
            ? `${grupo?.nombre ?? ''} · logros, conducta y notas con fecha. Lo marcado 🧾 sale en su boleta.`
            : 'Anota logros, conducta o lo que quieras recordar de tus alumnos. Lo marcado 🧾 sale en su boleta.'}
        </p>
      </div>

      {/* ── Nueva anotación ── */}
      {grupo && !grupo.archivado ? (
        <form onSubmit={guardar} className="bg-white rounded-xl shadow p-4 space-y-3">
          {!alumnoId && (
            <div>
              <p className="text-sm text-slate-600 mb-1">¿De quién? (puedes elegir varios)</p>
              <div className="flex flex-wrap gap-1">
                {delGrupo.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    aria-pressed={elegidos.has(a.id)}
                    className={`text-sm rounded-full px-3 py-1 border ${elegidos.has(a.id) ? 'bg-tinta text-white border-tinta' : 'bg-white'}`}
                    onClick={() => alternar(a.id)}
                  >
                    {a.nombre}
                  </button>
                ))}
                {delGrupo.length === 0 && <span className="text-sm text-slate-500">Este grupo no tiene alumnos.</span>}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            {LISTA_TIPOS.map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={borrador.tipo === t}
                className={`flex-1 rounded-lg py-1 text-sm border ${borrador.tipo === t ? TIPOS[t].clase + ' border-transparent font-semibold' : 'bg-white'}`}
                onClick={() => setBorrador({ ...borrador, tipo: t })}
              >
                {TIPOS[t].icono} {TIPOS[t].nombre}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {FRASES[borrador.tipo].map((f) => (
              <button
                type="button"
                key={f}
                className="text-xs rounded-full px-2 py-0.5 bg-slate-100"
                onClick={() => setBorrador({ ...borrador, texto: f })}
              >
                {f}
              </button>
            ))}
          </div>
          <textarea
            className="w-full border rounded-lg px-3 py-2"
            rows={2}
            placeholder="¿Qué pasó? Ej. Explicó el ejercicio a sus compañeros"
            value={borrador.texto}
            onChange={(e) => setBorrador({ ...borrador, texto: e.target.value })}
          />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <input
              type="date"
              aria-label="Fecha"
              className="border rounded-lg px-2 py-1"
              value={borrador.fecha}
              onChange={(e) => setBorrador({ ...borrador, fecha: e.target.value })}
            />
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={borrador.enBoleta}
                onChange={(e) => setBorrador({ ...borrador, enBoleta: e.target.checked })}
              />
              🧾 Incluir en la boleta
            </label>
            <div className="flex-1" />
            {guardado && <span className="text-green-700">{guardado}</span>}
            <button
              className="bg-tinta text-white rounded-lg px-4 py-1.5 disabled:opacity-50"
              disabled={!borrador.texto.trim() || elegidos.size === 0}
            >
              Guardar
            </button>
          </div>
        </form>
      ) : (
        <p className="text-sm bg-slate-100 rounded-lg p-2">📦 Este grupo es de un ciclo anterior: aquí solo se consulta.</p>
      )}

      {/* ── Resumen y filtros ── */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {LISTA_TIPOS.map((t) => (
          <span key={t} className={`rounded-full px-2 py-0.5 ${TIPOS[t].clase}`}>
            {TIPOS[t].icono} {cuenta[t]}
          </span>
        ))}
        <div className="flex-1" />
        {!alumnoId && (
          <select
            aria-label="Filtrar por alumno"
            className="border rounded-lg px-2 py-1 bg-white"
            value={filtroAlumno}
            onChange={(e) => setFiltroAlumno(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Todos los alumnos</option>
            {delGrupo.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Filtrar por tipo"
          className="border rounded-lg px-2 py-1 bg-white"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value as TipoDiario | '')}
        >
          <option value="">Todo</option>
          {LISTA_TIPOS.map((t) => (
            <option key={t} value={t}>
              {TIPOS[t].icono} {TIPOS[t].nombre}
            </option>
          ))}
        </select>
        {alumno && (
          <button
            className="bg-blue-600 text-white rounded-lg px-3 py-1"
            onClick={() =>
              ir({ tipo: 'avisos', grupoId: alumno.grupoId, pestana: 'enviar', alumnoId: alumno.id, plantilla: 'seguimiento', volver: aqui })
            }
          >
            ✉️ Avisar a sus papás
          </button>
        )}
      </div>

      {/* ── Las anotaciones, por fecha ── */}
      {lista.length === 0 ? (
        <p className="text-slate-500 text-sm">Todavía no hay anotaciones{filtroAlumno !== '' || filtroTipo !== '' ? ' con ese filtro' : ''}.</p>
      ) : (
        porFecha(lista).map(([fecha, es]) => (
          <div key={fecha}>
            <p className="text-xs font-semibold text-slate-500 uppercase mb-1 first-letter:uppercase">{fechaLarga(fecha)}</p>
            <ul className="bg-white rounded-xl shadow divide-y">
              {es.map((e) => {
                const g = grupoDe(e.grupoId)
                const deOtroCiclo = e.grupoId !== grupoId
                return (
                  <li key={e.id} className="p-3 flex flex-wrap items-start gap-2">
                    <span className={`shrink-0 text-xs rounded-full px-2 py-0.5 ${TIPOS[e.tipo].clase}`}>
                      {TIPOS[e.tipo].icono} {TIPOS[e.tipo].nombre}
                    </span>
                    <div className="flex-1 min-w-48">
                      {!alumnoId && (
                        <button
                          className="font-medium text-left hover:underline"
                          onClick={() => ir({ tipo: 'diario', grupoId, alumnoId: e.alumnoId, volver: aqui })}
                        >
                          {nombreDe(e.alumnoId)}
                        </button>
                      )}
                      {deOtroCiclo && (
                        <span className="text-xs text-slate-500">
                          {' '}
                          ({g?.nombre}
                          {g?.ciclo ? `, ciclo ${g.ciclo}` : ''})
                        </span>
                      )}
                      {editando?.id === e.id ? (
                        <div className="flex gap-2 mt-1">
                          <input
                            className="flex-1 border rounded-lg px-2 py-1"
                            aria-label="Editar anotación"
                            value={editando.texto}
                            onChange={(x) => setEditando({ id: e.id, texto: x.target.value })}
                          />
                          <button
                            className="text-sm bg-tinta text-white rounded-lg px-2"
                            onClick={() => {
                              if (editando.texto.trim()) void cambiarEntrada(e.id, { texto: editando.texto.trim() })
                              setEditando(null)
                            }}
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{e.texto}</p>
                      )}
                    </div>
                    <div className="flex gap-1 text-sm">
                      <button
                        title={e.enBoleta ? 'Sale en la boleta (toca para quitar)' : 'Incluir en la boleta'}
                        aria-pressed={e.enBoleta === 1}
                        className={`rounded-lg px-2 py-0.5 border ${e.enBoleta ? 'bg-blue-50 border-blue-400' : 'opacity-40'}`}
                        onClick={() => void cambiarEntrada(e.id, { enBoleta: e.enBoleta ? 0 : 1 })}
                      >
                        🧾
                      </button>
                      <button title="Avisar a sus papás" className="rounded-lg px-2 py-0.5 border" onClick={() => avisar(e)}>
                        ✉️
                      </button>
                      <button title="Editar" className="rounded-lg px-2 py-0.5 border" onClick={() => setEditando({ id: e.id, texto: e.texto })}>
                        ✏️
                      </button>
                      <button
                        title="Borrar"
                        className="rounded-lg px-2 py-0.5 border text-red-600"
                        onClick={() => {
                          if (confirm('¿Borrar esta anotación?')) void borrarEntrada(e.id)
                        }}
                      >
                        🗑️
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}
