// Pantalla 1: lista de grupos + formulario para crear uno.
// Etapa 28: abajo, los grupos de ciclos anteriores (archivados) y el
// botón para cerrar el ciclo escolar.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, type Grupo } from '../db'
import type { Pantalla } from '../App'
import { reactivarGrupo } from '../ciclo/datos'

export default function Grupos({ ir }: { ir: (p: Pantalla) => void }) {
  const [nombre, setNombre] = useState('')

  // useLiveQuery lee la base de datos y se ACTUALIZA SOLO
  // cada vez que algo cambia. No hay que recargar nada.
  const todos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())
  const grupos = todos?.filter(esActivo)
  const archivados = todos?.filter((g) => !esActivo(g)) ?? []
  // Los archivados, juntos por ciclo (el más reciente primero)
  const porCiclo = new Map<string, Grupo[]>()
  for (const g of archivados) porCiclo.set(g.ciclo || 'Sin ciclo', [...(porCiclo.get(g.ciclo || 'Sin ciclo') ?? []), g])
  const ciclos = [...porCiclo.keys()].sort().reverse()

  async function crearGrupo(e: React.FormEvent) {
    e.preventDefault() // evita que el formulario recargue la página
    if (!nombre.trim()) return
    await db.grupos.add({ nombre: nombre.trim() })
    setNombre('')
  }

  return (
    <section>
      <h2 className="text-lg font-semibold mb-3">Mis grupos</h2>

      <form onSubmit={crearGrupo} className="flex gap-2 mb-4">
        <input
          className="flex-1 border rounded-lg px-3 py-2"
          placeholder="Ej. 3° B Matemáticas"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <button className="bg-blue-600 text-white rounded-lg px-4">Crear</button>
      </form>

      {grupos?.length === 0 && (
        <p className="text-slate-500">Aún no tienes grupos. Crea el primero arriba.</p>
      )}

      <ul className="space-y-2">
        {grupos?.map((g) => (
          <li key={g.id} className="bg-white rounded-xl shadow p-4 flex flex-wrap items-center gap-2">
            <span className="flex-1 font-medium">{g.nombre}</span>
            <button
              className="text-sm border rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'alumnos', grupoId: g.id })}
            >
              Alumnos
            </button>
            <button
              className="text-sm bg-green-600 text-white rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'lista', grupoId: g.id })}
            >
              Pasar lista
            </button>
            <button
              className="text-sm border border-green-600 text-green-700 rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'asistencia', grupoId: g.id })}
            >
              📊 Asistencia
            </button>
            <button
              className="text-sm bg-purple-600 text-white rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'calif', grupoId: g.id, pestana: 'captura' })}
            >
              Calificaciones
            </button>
            <button
              className="text-sm border border-orange-500 text-orange-700 rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'avisos', grupoId: g.id, pestana: 'enviar' })}
            >
              ✉️ Avisos
            </button>
            <button
              className="text-sm border border-teal-600 text-teal-700 rounded-lg px-3 py-1"
              onClick={() => ir({ tipo: 'diario', grupoId: g.id })}
            >
              📓 Diario
            </button>
          </li>
        ))}
      </ul>

      {/* Etapa 28: cerrar el ciclo y consultar los anteriores */}
      {(grupos?.length ?? 0) > 0 && (
        <button className="mt-6 w-full border border-dashed rounded-xl py-2 text-slate-600" onClick={() => ir({ tipo: 'ciclo' })}>
          🎓 Cerrar ciclo escolar…
        </button>
      )}

      {archivados.length > 0 && (
        <details className="mt-4 bg-slate-100 rounded-xl p-3">
          <summary className="cursor-pointer font-medium">📦 Ciclos anteriores ({archivados.length} grupos)</summary>
          {ciclos.map((c) => (
            <div key={c} className="mt-3">
              <p className="text-xs font-semibold text-slate-600 uppercase mb-1">Ciclo {c}</p>
              <ul className="space-y-2">
                {porCiclo.get(c)!.map((g) => {
                  const siguio = todos?.find((x) => x.id === g.siguienteId)
                  return (
                    <li key={g.id} className="bg-white rounded-xl p-3 flex flex-wrap items-center gap-2">
                      <span className="flex-1 font-medium">
                        {g.nombre}
                        {siguio && <span className="text-xs text-slate-500 font-normal"> → pasó a {siguio.nombre}</span>}
                      </span>
                      <button className="text-xs border rounded-lg px-2 py-1" onClick={() => ir({ tipo: 'alumnos', grupoId: g.id })}>
                        Alumnos
                      </button>
                      <button className="text-xs border rounded-lg px-2 py-1" onClick={() => ir({ tipo: 'asistencia', grupoId: g.id })}>
                        📊 Asistencia
                      </button>
                      <button
                        className="text-xs border rounded-lg px-2 py-1"
                        onClick={() => ir({ tipo: 'calif', grupoId: g.id, pestana: 'promedios' })}
                      >
                        Calificaciones
                      </button>
                      <button className="text-xs border rounded-lg px-2 py-1" onClick={() => ir({ tipo: 'diario', grupoId: g.id })}>
                        📓 Diario
                      </button>
                      <button
                        className="text-xs text-blue-700 px-2 py-1"
                        onClick={() => {
                          if (confirm(`¿Regresar "${g.nombre}" a tus grupos activos?`)) void reactivarGrupo(g.id)
                        }}
                      >
                        ↩️ Reactivar
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}
