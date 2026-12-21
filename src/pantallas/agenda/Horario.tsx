// Horario.tsx — Horario semanal de clases.
// En teléfono se ve un día a la vez; en tablet/PC, toda la semana.
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, type Clase } from '../../db'
import type { Pantalla } from '../../App'

const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const COLORES = ['#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#64748b']

// Día de hoy en nuestro formato (1 = lunes … 6 = sábado; domingo → lunes)
function diaDeHoy() {
  const d = new Date().getDay() // 0 = domingo
  return d === 0 ? 1 : d
}

// Formulario vacío para una clase nueva
type Borrador = Omit<Clase, 'id' | 'dia'> & { id?: number; dias: number[] }
const nuevo = (dia: number): Borrador => ({
  dias: [dia],
  inicio: '08:00',
  fin: '08:50',
  titulo: '',
  aula: '',
  color: COLORES[0],
})

export default function Horario({ ir }: { ir: (p: Pantalla) => void }) {
  const [diaMovil, setDiaMovil] = useState(diaDeHoy())
  const [form, setForm] = useState<Borrador | null>(null)
  const clases = useLiveQuery(() => db.clases.toArray())
  const grupos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())

  // Reloj interno: se actualiza cada minuto para marcar la clase "AHORA"
  const [reloj, setReloj] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setReloj(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  const hoyNum = reloj.getDay()
  const ahora = `${String(reloj.getHours()).padStart(2, '0')}:${String(reloj.getMinutes()).padStart(2, '0')}`
  const delDia = (dia: number) =>
    (clases ?? []).filter((c) => c.dia === dia).sort((a, b) => a.inicio.localeCompare(b.inicio))

  // ¿Qué clase toca ahora y cuál sigue?
  const hoyClases = delDia(hoyNum)
  const actual = hoyClases.find((c) => c.inicio <= ahora && ahora < c.fin)
  const siguiente = hoyClases.find((c) => c.inicio > ahora)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    const grupo = grupos?.find((g) => g.id === form.grupoId)
    const titulo = form.titulo.trim() || grupo?.nombre || 'Clase'
    const datos = {
      inicio: form.inicio,
      fin: form.fin,
      titulo,
      grupoId: form.grupoId,
      aula: form.aula,
      color: form.color,
    }
    if (form.id) {
      await db.clases.update(form.id, { ...datos, dia: form.dias[0] })
    } else {
      // Una clase nueva se puede repetir en varios días a la vez
      await db.clases.bulkAdd(form.dias.map((dia) => ({ ...datos, dia })))
    }
    setForm(null)
  }

  async function borrar() {
    if (form?.id && confirm('¿Eliminar esta clase del horario?')) {
      await db.clases.delete(form.id)
      setForm(null)
    }
  }

  function tarjeta(c: Clase) {
    const esAhora = c === actual
    return (
      <div
        key={c.id}
        onClick={() => setForm({ ...c, dias: [c.dia] })}
        className={`rounded-lg p-2 mb-2 cursor-pointer text-white shadow-sm ${esAhora ? 'ring-4 ring-amber-300' : ''}`}
        style={{ background: c.color }}
      >
        <div className="text-xs opacity-90">
          {c.inicio}–{c.fin} {esAhora && '· AHORA'}
        </div>
        <div className="font-semibold leading-tight">{c.titulo}</div>
        {c.aula && <div className="text-xs opacity-90">📍 {c.aula}</div>}
        {c.grupoId && (
          <button
            className="mt-1 text-xs bg-white/25 rounded px-2 py-0.5"
            onClick={(e) => {
              e.stopPropagation() // que no abra el formulario
              ir({ tipo: 'lista', grupoId: c.grupoId! })
            }}
          >
            ✅ Pasar lista
          </button>
        )}
      </div>
    )
  }

  return (
    <div>
      {/* Resumen de hoy */}
      <div className="bg-white rounded-xl shadow p-4 mb-4 flex flex-wrap gap-4 items-center">
        <div className="flex-1 min-w-48">
          <div className="text-sm text-slate-500">Ahora</div>
          <div className="font-semibold">{actual ? `${actual.titulo} (hasta ${actual.fin})` : 'Sin clase'}</div>
        </div>
        <div className="flex-1 min-w-48">
          <div className="text-sm text-slate-500">Siguiente</div>
          <div className="font-semibold">
            {siguiente ? `${siguiente.inicio} · ${siguiente.titulo}` : 'Nada más por hoy 🎉'}
          </div>
        </div>
        <button className="bg-blue-600 text-white rounded-lg px-4 py-2" onClick={() => setForm(nuevo(diaMovil))}>
          ＋ Agregar clase
        </button>
      </div>

      {/* Formulario (aparece al agregar o tocar una clase) */}
      {form && (
        <form onSubmit={guardar} className="bg-white rounded-xl shadow p-4 mb-4 space-y-3">
          <h3 className="font-semibold">{form.id ? 'Editar clase' : 'Nueva clase'}</h3>
          <div className="flex flex-wrap gap-1">
            {DIAS.slice(1).map((nombre, i) => {
              const dia = i + 1
              const marcado = form.dias.includes(dia)
              return (
                <button
                  type="button"
                  key={dia}
                  onClick={() =>
                    setForm({
                      ...form,
                      // al editar solo hay un día; al crear se pueden marcar varios
                      dias: form.id ? [dia] : marcado ? form.dias.filter((d) => d !== dia) : [...form.dias, dia],
                    })
                  }
                  className={`px-3 py-1 rounded-full border text-sm ${marcado ? 'bg-blue-600 text-white' : ''}`}
                >
                  {nombre.slice(0, 3)}
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              Inicio
              <input type="time" className="w-full border rounded-lg px-2 py-1" value={form.inicio}
                onChange={(e) => setForm({ ...form, inicio: e.target.value })} />
            </label>
            <label className="text-sm">
              Fin
              <input type="time" className="w-full border rounded-lg px-2 py-1" value={form.fin}
                onChange={(e) => setForm({ ...form, fin: e.target.value })} />
            </label>
          </div>
          <select className="w-full border rounded-lg px-2 py-2" value={form.grupoId ?? ''}
            onChange={(e) => setForm({ ...form, grupoId: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">— Grupo (opcional) —</option>
            {grupos?.filter((g) => esActivo(g) || g.id === form.grupoId).map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
          </select>
          <input className="w-full border rounded-lg px-3 py-2" placeholder="Materia o actividad (ej. Matemáticas)"
            value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
          <input className="w-full border rounded-lg px-3 py-2" placeholder="Aula (opcional)"
            value={form.aula} onChange={(e) => setForm({ ...form, aula: e.target.value })} />
          <div className="flex gap-2">
            {COLORES.map((c) => (
              <button type="button" key={c} onClick={() => setForm({ ...form, color: c })}
                className={`w-8 h-8 rounded-full ${form.color === c ? 'ring-4 ring-offset-1 ring-slate-400' : ''}`}
                style={{ background: c }} aria-label={`Color ${c}`} />
            ))}
          </div>
          <div className="flex gap-2">
            <button className="bg-blue-600 text-white rounded-lg px-4 py-2" disabled={form.dias.length === 0}>Guardar</button>
            <button type="button" className="border rounded-lg px-4 py-2" onClick={() => setForm(null)}>Cancelar</button>
            {form.id && (
              <button type="button" className="ml-auto text-red-600 border border-red-300 rounded-lg px-4 py-2" onClick={borrar}>
                Eliminar
              </button>
            )}
          </div>
        </form>
      )}

      {/* Teléfono: elegir un día */}
      <div className="flex gap-1 mb-3 md:hidden">
        {DIAS.slice(1).map((nombre, i) => (
          <button key={i} onClick={() => setDiaMovil(i + 1)}
            className={`flex-1 py-2 rounded-lg text-sm ${diaMovil === i + 1 ? 'bg-blue-600 text-white' : 'bg-white border'}`}>
            {nombre.slice(0, 2)}
          </button>
        ))}
      </div>
      <div className="md:hidden">
        {delDia(diaMovil).length === 0 && <p className="text-slate-500">Sin clases este día.</p>}
        {delDia(diaMovil).map(tarjeta)}
      </div>

      {/* Tablet / PC: toda la semana en columnas */}
      <div className="hidden md:grid grid-cols-6 gap-2">
        {DIAS.slice(1).map((nombre, i) => (
          <div key={i} className={`rounded-xl p-2 min-h-40 ${hoyNum === i + 1 ? 'bg-blue-50 border-2 border-blue-300' : 'bg-white'}`}>
            <div className="font-semibold text-center mb-2">{nombre}</div>
            {delDia(i + 1).map(tarjeta)}
          </div>
        ))}
      </div>
    </div>
  )
}
