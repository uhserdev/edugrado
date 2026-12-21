// Pantalla 2: alumnos de un grupo. Se pueden agregar de uno en uno
// o pegar una lista completa (un nombre por línea).
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { BookOpenText, Plus } from 'lucide-react'
import { Regresar, TituloPantalla } from '../ui/navegacion'
import type { Pantalla } from '../App'

type Props = { grupoId: number; ir: (p: Pantalla) => void }

export default function Alumnos({ grupoId, ir }: Props) {
  const [texto, setTexto] = useState('')
  const grupo = useLiveQuery(() => db.grupos.get(grupoId), [grupoId])
  const alumnos = useLiveQuery(
    () => db.alumnos.where('grupoId').equals(grupoId).sortBy('nombre'),
    [grupoId],
  )

  async function agregar(e: React.FormEvent) {
    e.preventDefault()
    // Separamos por saltos de línea → permite pegar una lista de Excel
    const nombres = texto.split('\n').map((n) => n.trim()).filter(Boolean)
    await db.alumnos.bulkAdd(nombres.map((nombre) => ({ grupoId, nombre })))
    setTexto('')
  }

  async function borrar(id: number) {
    if (!confirm('¿Eliminar este alumno? También se borran sus calificaciones, sus contactos, sus avisos y su diario.')) return
    // Etapa 15: borramos también sus calificaciones y participaciones
    const tablas = [db.alumnos, db.notas, db.participaciones, db.evalRubricas, db.contactos, db.avisos, db.diario]
    await db.transaction('rw', tablas, async () => {
      await db.diario.where('alumnoId').equals(id).delete() // etapa 29
      await db.contactos.delete(id) // etapa 23
      await db.avisos.where('alumnoId').equals(id).delete()
      await db.notas.where('alumnoId').equals(id).delete()
      await db.evalRubricas.where('alumnoId').equals(id).delete() // etapa 17
      await db.participaciones.where('alumnoId').equals(id).delete()
      await db.alumnos.delete(id)
    })
  }

  return (
    <section>
      <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />
      <TituloPantalla detalle={grupo?.nombre}>Alumnos</TituloPantalla>

      <form onSubmit={agregar} className="mb-4 space-y-2">
        <textarea
          className="w-full border rounded-lg px-3 py-2"
          rows={3}
          placeholder={'Escribe un nombre, o pega varios (uno por línea)'}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button className="inline-flex items-center gap-1.5 bg-tinta hover:bg-blue-700 text-white font-semibold rounded-lg px-4 py-2"><Plus size={18} /> Agregar</button>
      </form>

      <ol className="bg-white rounded-xl shadow divide-y">
        {alumnos?.map((a, i) => (
          <li key={a.id} className="p-3 flex items-center">
            <span className="w-8 text-slate-400">{i + 1}.</span>
            <span className="flex-1">{a.nombre}</span>
            {/* Etapa 29: su diario de seguimiento */}
            <button
              className="mr-1 rounded-md p-2 text-blue-600 hover:bg-blue-50"
              title={`Diario de ${a.nombre}`}
              aria-label={`Diario de ${a.nombre}`}
              onClick={() => ir({ tipo: 'diario', grupoId, alumnoId: a.id, volver: { tipo: 'alumnos', grupoId } })}
            >
              <BookOpenText size={18} />
            </button>
            <button className="rounded-md px-2 py-1 text-red-700 text-sm font-semibold hover:bg-red-50" onClick={() => borrar(a.id)}>
              Quitar
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
