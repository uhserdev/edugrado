// ─────────────────────────────────────────────────────────────
// EditorPlaneacion.tsx — Escribir o cambiar UNA planeación (etapa 22).
// Se guarda solo al tocar "Guardar" (como las rúbricas).
// Desde aquí también: PDF, duplicar a otra fecha y eliminar.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, hoy, type Planeacion } from '../../db'
import { sumarDias } from '../../inicio/resumen'
import { avance, datosDeClase, diaSemana, minutos, planeacionVacia } from '../../planeaciones/calculo'
import {
  borrarPlaneacion,
  descargarPlaneaciones,
  duplicarPlaneacion,
  guardarPlaneacion,
  type DatosPlaneacion,
} from '../../planeaciones/datos'
import { Regresar } from '../../ui/navegacion'

type Props = {
  id?: number // planeación existente; sin id = nueva
  base?: Partial<Planeacion> & { fecha: string } // datos iniciales de una nueva
  salir: () => void
  abrir: (id: number) => void // abrir otra planeación (la copia recién creada)
}

// Los campos de texto largo, con su título y un ejemplo
const CAMPOS: { campo: keyof DatosPlaneacion; titulo: string; ejemplo: string }[] = [
  {
    campo: 'aprendizaje',
    titulo: 'Aprendizaje esperado / contenido',
    ejemplo: 'Lo que dice el programa. Ej. Resuelve problemas de reparto que implican fracciones.',
  },
  { campo: 'proposito', titulo: 'Propósito de la clase', ejemplo: 'Qué lograrán hoy. Ej. Que representen repartos con fracciones.' },
  {
    campo: 'actInicio',
    titulo: '1. Inicio',
    ejemplo: 'Ej. Pregunta detonadora: ¿cómo repartirías 3 pizzas entre 4 amigos? (10 min)',
  },
  {
    campo: 'actDesarrollo',
    titulo: '2. Desarrollo',
    ejemplo: 'Ej. En equipos resuelven 4 problemas de reparto con material recortable. (30 min)\nPuesta en común.',
  },
  { campo: 'actCierre', titulo: '3. Cierre', ejemplo: 'Ej. Cada quien escribe en su cuaderno qué aprendió. (10 min)' },
  { campo: 'materiales', titulo: 'Materiales y recursos', ejemplo: 'Ej. Hojas recortables, tijeras, libro pág. 45' },
  { campo: 'evaluacion', titulo: 'Evaluación', ejemplo: 'Ej. Lista de cotejo de la actividad en equipo; revisión del cuaderno.' },
  { campo: 'tarea', titulo: 'Tarea (opcional)', ejemplo: 'Ej. Ejercicios 1 a 5 de la pág. 46' },
]

const AVANCE = {
  vacia: { texto: 'Sin llenar', clase: 'bg-slate-100 text-slate-600' },
  parcial: { texto: 'Incompleta', clase: 'bg-amber-100 text-amber-800' },
  completa: { texto: 'Completa', clase: 'bg-green-100 text-green-800' },
}

export default function EditorPlaneacion({ id, base, salir, abrir }: Props) {
  const [form, setForm] = useState<DatosPlaneacion | null>(null)
  const [original, setOriginal] = useState('') // para saber si hay cambios sin guardar
  const [copiar, setCopiar] = useState<{ fecha: string; claseId?: number } | null>(null)
  const [aviso, setAviso] = useState('')
  const clases = useLiveQuery(() => db.clases.toArray())
  const grupos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())

  // Al abrir: leemos la planeación (o armamos una vacía) UNA vez
  useEffect(() => {
    let vivo = true
    ;(async () => {
      let datos: DatosPlaneacion
      if (id != null) {
        const p = await db.planeaciones.get(id)
        if (!p) return salir() // la borraron (quizá desde otro aparato)
        const { id: _id, ...resto } = p
        datos = planeacionVacia(resto) // por si le falta algún campo
      } else datos = planeacionVacia(base ?? { fecha: hoy() })
      if (!vivo) return
      setForm(datos)
      setOriginal(JSON.stringify(datos))
    })()
    return () => {
      vivo = false
    }
    // Solo al cambiar de planeación (id); "base" y "salir" no deben recargar el formulario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!form || !clases || !grupos) return <p className="p-6">⏳ Cargando…</p>

  const cambios = JSON.stringify(form) !== original
  const poner = (c: Partial<DatosPlaneacion>) => setForm({ ...form, ...c })
  const clasesDe = (fecha: string) =>
    clases.filter((c) => c.dia === diaSemana(fecha)).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const nombreGrupo = (gid?: number) => grupos.find((g) => g.id === gid)?.nombre
  const etiquetaClase = (c: (typeof clases)[number]) =>
    `${c.inicio} · ${c.titulo}${nombreGrupo(c.grupoId) ? ` · ${nombreGrupo(c.grupoId)}` : ''}`
  const delDia = clasesDe(form.fecha)
  const dur = minutos(form.horaInicio, form.horaFin)
  const av = AVANCE[avance(form)]

  function cambiarFecha(fecha: string) {
    if (!fecha) return
    // Si la clase elegida no es de ese día de la semana, la soltamos (grupo y materia se quedan)
    const sigue = clases!.some((c) => c.id === form!.claseId && c.dia === diaSemana(fecha))
    poner({ fecha, claseId: sigue ? form!.claseId : undefined })
  }

  function elegirClase(valor: string) {
    const c = clases!.find((x) => x.id === Number(valor))
    poner(c ? datosDeClase(c) : { claseId: undefined })
  }

  async function guardar(e?: React.FormEvent) {
    e?.preventDefault()
    if (!form!.materia.trim() && !form!.tema.trim()) {
      setAviso('Escribe al menos la materia o el tema.')
      return
    }
    const nuevoId = await guardarPlaneacion(form!, id)
    setOriginal(JSON.stringify(form))
    if (id == null) abrir(nuevoId) // la nueva ya existe: seguimos editándola con su id
    setAviso('✅ Guardada')
  }

  function cancelar() {
    if (cambios && !confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return
    salir()
  }

  async function borrar() {
    if (id == null || !confirm('¿Eliminar esta planeación?')) return
    await borrarPlaneacion(id)
    salir()
  }

  function abrirCopiar() {
    const fecha = sumarDias(form!.fecha, 7) // por defecto: la semana siguiente, mismo día
    const misma = clasesDe(fecha).find((c) => c.id === form!.claseId)
    setCopiar({ fecha, claseId: misma?.id })
  }

  async function crearCopia() {
    if (!copiar) return
    const clase = clases!.find((c) => c.id === copiar.claseId)
    const copia = { ...form!, id: 0, claseId: clase ? form!.claseId : undefined }
    const nuevo = await duplicarPlaneacion(copia, copiar.fecha, clase)
    setCopiar(null)
    abrir(nuevo)
    setAviso('📋 Copia creada: ahora estás editando la copia.')
  }

  const etiqueta = 'block text-sm font-medium text-slate-700'
  const caja = 'w-full border rounded-lg px-3 py-2 bg-white'

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-full"><Regresar onClick={cancelar} /></div>
        <h2 className="text-2xl font-bold text-slate-900 flex-1">{id == null ? 'Nueva planeación' : 'Planeación'}</h2>
        <span className={`text-xs rounded-full px-2 py-0.5 ${av.clase}`}>{av.texto}</span>
      </div>

      {/* ── Cuándo y con quién ── */}
      <section className="bg-white rounded-xl shadow p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={etiqueta}>
            Fecha
            <input type="date" className={caja} value={form.fecha} onChange={(e) => cambiarFecha(e.target.value)} />
          </label>
          <label className={etiqueta}>
            Clase del horario
            <select className={caja} value={form.claseId ?? ''} onChange={(e) => elegirClase(e.target.value)}>
              <option value="">{delDia.length ? '— Sin clase del horario —' : '— Ese día no tienes clases —'}</option>
              {delDia.map((c) => (
                <option key={c.id} value={c.id}>
                  {etiquetaClase(c)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={etiqueta}>
            Grupo
            <select
              className={caja}
              value={form.grupoId ?? ''}
              onChange={(e) => poner({ grupoId: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">— Sin grupo —</option>
              {grupos.filter((g) => esActivo(g) || g.id === form.grupoId).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className={etiqueta}>
            Materia
            <input className={caja} value={form.materia} placeholder="Ej. Matemáticas" onChange={(e) => poner({ materia: e.target.value })} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiqueta}>
            Hora de inicio
            <input type="time" className={caja} value={form.horaInicio ?? ''} onChange={(e) => poner({ horaInicio: e.target.value || undefined })} />
          </label>
          <label className={etiqueta}>
            Hora de fin {dur && <span className="text-slate-500 font-normal">({dur} min)</span>}
            <input type="time" className={caja} value={form.horaFin ?? ''} onChange={(e) => poner({ horaFin: e.target.value || undefined })} />
          </label>
        </div>
        <label className={etiqueta}>
          Tema
          <input
            className={`${caja} text-lg`}
            value={form.tema}
            placeholder="Ej. Fracciones en situaciones de reparto"
            onChange={(e) => poner({ tema: e.target.value })}
          />
        </label>
      </section>

      {/* ── La clase ── */}
      <section className="bg-white rounded-xl shadow p-4 space-y-3">
        {CAMPOS.map(({ campo, titulo, ejemplo }, i) => {
          const valor = String(form[campo] ?? '')
          return (
            <div key={campo}>
              {i === 2 && <h3 className="font-semibold text-blue-700 mb-2 mt-1">Secuencia didáctica</h3>}
              <label className={etiqueta}>
                {titulo}
                <textarea
                  className={caja}
                  rows={Math.max(2, valor.split('\n').length + 1)}
                  value={valor}
                  placeholder={ejemplo}
                  onChange={(e) => poner({ [campo]: e.target.value })}
                />
              </label>
            </div>
          )
        })}
      </section>

      {/* ── Después de la clase ── */}
      <section className="bg-white rounded-xl shadow p-4 space-y-3">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="w-5 h-5 accent-green-600"
            checked={form.impartida === 1}
            onChange={(e) => poner({ impartida: e.target.checked ? 1 : 0 })}
          />
          Ya di esta clase
        </label>
        <label className={etiqueta}>
          Observaciones (¿cómo te fue? ¿qué ajustarías?)
          <textarea
            className={caja}
            rows={Math.max(2, form.observaciones.split('\n').length + 1)}
            value={form.observaciones}
            placeholder="Ej. Faltó tiempo para el cierre; repasar equivalencias el lunes."
            onChange={(e) => poner({ observaciones: e.target.value })}
          />
        </label>
      </section>

      {/* ── Duplicar ── */}
      {copiar && (
        <section className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <h3 className="font-semibold">Copiar esta planeación a otra fecha</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className={etiqueta}>
              Fecha de la copia
              <input
                type="date"
                className={caja}
                value={copiar.fecha}
                onChange={(e) => e.target.value && setCopiar({ fecha: e.target.value })}
              />
            </label>
            <label className={etiqueta}>
              Clase del horario
              <select
                className={caja}
                value={copiar.claseId ?? ''}
                onChange={(e) => setCopiar({ ...copiar, claseId: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">— Mismo grupo y materia, sin clase —</option>
                {clasesDe(copiar.fecha).map((c) => (
                  <option key={c.id} value={c.id}>
                    {etiquetaClase(c)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500">La copia empieza como "no impartida" y sin observaciones.</p>
          <div className="flex gap-2">
            <button type="button" className="bg-blue-600 text-white rounded-lg px-4 py-2" onClick={crearCopia}>
              Crear copia
            </button>
            <button type="button" className="border rounded-lg px-4 py-2 bg-white" onClick={() => setCopiar(null)}>
              Cancelar
            </button>
          </div>
        </section>
      )}

      {aviso && <p className="text-sm text-slate-700">{aviso}</p>}

      {/* ── Botones (quedan pegados abajo al hacer scroll) ── */}
      <div className="sticky bottom-0 bg-slate-50/95 py-3 flex flex-wrap gap-2 border-t">
        <button className="bg-blue-600 text-white rounded-lg px-4 py-2 disabled:opacity-50" disabled={!cambios && id != null}>
          💾 Guardar
        </button>
        <button type="button" className="border rounded-lg px-4 py-2 bg-white" onClick={cancelar}>
          Cancelar
        </button>
        <button
          type="button"
          className="border rounded-lg px-4 py-2 bg-white"
          onClick={() => descargarPlaneaciones([{ ...form, id: id ?? 0 }])}
        >
          📄 PDF
        </button>
        {id != null && (
          <>
            <button type="button" className="border rounded-lg px-4 py-2 bg-white" onClick={abrirCopiar}>
              📋 Duplicar
            </button>
            <button type="button" className="ml-auto text-red-600 border border-red-300 rounded-lg px-4 py-2 bg-white" onClick={borrar}>
              Eliminar
            </button>
          </>
        )}
      </div>
    </form>
  )
}
