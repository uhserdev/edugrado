// Pantalla 1: lista de grupos + formulario para crear uno.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import type { Pantalla } from '../App'

export default function Grupos({ ir }: { ir: (p: Pantalla) => void }) {
  const [nombre, setNombre] = useState('')

  // useLiveQuery lee la base de datos y se ACTUALIZA SOLO
  // cada vez que algo cambia. No hay que recargar nada.
  const grupos = useLiveQuery(() => db.grupos.orderBy('nombre').toArray())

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
          </li>
        ))}
      </ul>
    </section>
  )
}
