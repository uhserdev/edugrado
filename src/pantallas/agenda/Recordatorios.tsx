// Recordatorios.tsx — Pendientes con fecha y hora (entregar notas,
// junta de padres, revisar tareas…). Opcionalmente avisan con una
// notificación del sistema cuando llega la hora.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type Recordatorio } from '../../db'
import { pedirPermisoAvisos } from './avisos'

export default function Recordatorios() {
  const [texto, setTexto] = useState('')
  const [fecha, setFecha] = useState(hoy())
  const [hora, setHora] = useState('')
  const [verHechos, setVerHechos] = useState(false)
  const [permiso, setPermiso] = useState(
    'Notification' in window ? Notification.permission : 'denied',
  )
  const todos = useLiveQuery(() => db.recordatorios.orderBy('fecha').toArray())

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    await db.recordatorios.add({ texto: texto.trim(), fecha, hora: hora || undefined, hecho: 0 })
    setTexto('')
    setHora('')
  }

  async function activarAvisos() {
    await pedirPermisoAvisos()
    setPermiso(Notification.permission)
  }

  const h = hoy()
  const orden = (a: Recordatorio, b: Recordatorio) =>
    (a.fecha + (a.hora ?? '')).localeCompare(b.fecha + (b.hora ?? ''))
  const pendientes = (todos ?? []).filter((r) => !r.hecho).sort(orden)
  const secciones = [
    { titulo: '⚠️ Atrasados', lista: pendientes.filter((r) => r.fecha < h), color: 'text-red-600' },
    { titulo: '📌 Hoy', lista: pendientes.filter((r) => r.fecha === h), color: 'text-blue-700' },
    { titulo: '📅 Próximos', lista: pendientes.filter((r) => r.fecha > h), color: 'text-slate-700' },
  ]
  const hechos = (todos ?? []).filter((r) => r.hecho)

  const fila = (r: Recordatorio) => (
    <li key={r.id} className="bg-white rounded-xl shadow p-3 flex items-center gap-3">
      <input
        type="checkbox"
        className="w-6 h-6 accent-green-600"
        checked={!!r.hecho}
        onChange={() => db.recordatorios.update(r.id, { hecho: r.hecho ? 0 : 1 })}
      />
      <div className={`flex-1 ${r.hecho ? 'line-through text-slate-400' : ''}`}>
        <div>{r.texto}</div>
        <div className="text-xs text-slate-500">
          {new Date(r.fecha + 'T00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' })}
          {r.hora && ` · ${r.hora}`}
        </div>
      </div>
      <button className="text-slate-400 px-2" onClick={() => db.recordatorios.delete(r.id)} aria-label="Eliminar">
        🗑️
      </button>
    </li>
  )

  return (
    <div className="max-w-2xl">
      <form onSubmit={agregar} className="bg-white rounded-xl shadow p-4 mb-4 space-y-2">
        <input className="w-full border rounded-lg px-3 py-2" placeholder="Ej. Entregar calificaciones del 3° B"
          value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="flex gap-2">
          <input type="date" className="flex-1 border rounded-lg px-2 py-2" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <input type="time" className="border rounded-lg px-2 py-2" value={hora} onChange={(e) => setHora(e.target.value)} />
          <button className="bg-blue-600 text-white rounded-lg px-4">Agregar</button>
        </div>
      </form>

      {permiso !== 'granted' && (
        <button className="mb-4 w-full border-2 border-dashed border-blue-300 rounded-xl p-3 text-blue-700" onClick={activarAvisos}>
          🔔 Activar avisos (te aviso a la hora de cada recordatorio)
        </button>
      )}
      {/* Etapa 24 */}
      <p className="mb-4 text-xs text-slate-500">
        💡 Para recibir avisos aunque la app esté cerrada (también de tus clases), ve a ☁️ Cuenta → 🔔 Notificaciones.
      </p>

      {pendientes.length === 0 && <p className="text-slate-500 mb-4">No tienes pendientes. ¡Bien! 🎉</p>}
      {secciones.map((s) =>
        s.lista.length ? (
          <div key={s.titulo} className="mb-4">
            <h3 className={`font-semibold mb-2 ${s.color}`}>{s.titulo}</h3>
            <ul className="space-y-2">{s.lista.map(fila)}</ul>
          </div>
        ) : null,
      )}

      {hechos.length > 0 && (
        <div>
          <button className="text-sm text-slate-500 mb-2" onClick={() => setVerHechos(!verHechos)}>
            {verHechos ? '▾' : '▸'} Hechos ({hechos.length})
          </button>
          {verHechos && <ul className="space-y-2">{hechos.map(fila)}</ul>}
        </div>
      )}
    </div>
  )
}
