// Pantalla 1: lista de grupos + formulario para crear uno.
// Etapa 28: abajo, los grupos de ciclos anteriores (archivados) y el
// botón para cerrar el ciclo escolar.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, type Grupo } from '../db'
import type { Pantalla } from '../App'
import { reactivarGrupo } from '../ciclo/datos'
import { BarChart3, BookOpenText, ChartColumnBig, ClipboardCheck, GraduationCap, Images, Mail, Plus, SquarePen, UserRound } from 'lucide-react'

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
  // Etapa 31: cuántos alumnos tiene cada grupo (se ve en la tarjeta)
  const cuantos = useLiveQuery(async () => {
    const m = new Map<number, number>()
    await db.alumnos.each((a) => m.set(a.grupoId, (m.get(a.grupoId) ?? 0) + 1))
    return m
  })

  async function crearGrupo(e: React.FormEvent) {
    e.preventDefault() // evita que el formulario recargue la página
    if (!nombre.trim()) return
    await db.grupos.add({ nombre: nombre.trim() })
    setNombre('')
  }

  return (
    <section>
      <h2 className="mb-4 text-2xl font-bold text-slate-900">Mis grupos</h2>

      <form onSubmit={crearGrupo} className="mb-5 flex gap-2">
        <input
          className="min-w-0 flex-1 rounded-lg border px-3 py-2.5"
          placeholder="Nombre del grupo nuevo, ej. 3° B"
          aria-label="Nombre del grupo nuevo"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
        />
        <button className="inline-flex items-center gap-1.5 rounded-lg bg-tinta px-4 font-semibold text-white hover:bg-blue-700">
          <Plus size={18} /> Crear
        </button>
      </form>

      {grupos?.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
          Aún no tienes grupos. Escribe el nombre de tu primer grupo arriba y toca Crear.
        </p>
      )}

      {/* Etapa 31: cada grupo es una tarjeta con su acción principal
          (pasar lista) y las demás como accesos con icono */}
      <ul className="space-y-3">
        {grupos?.map((g) => (
          <li key={g.id} className="rounded-xl bg-white p-4 shadow">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-xl font-bold text-slate-900">{g.nombre}</h3>
                <p className="text-sm text-slate-500">
                  {cuantos ? `${cuantos.get(g.id) ?? 0} ${cuantos.get(g.id) === 1 ? 'alumno' : 'alumnos'}` : '\u00a0'}
                </p>
              </div>
              <button
                className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-green-800"
                onClick={() => ir({ tipo: 'lista', grupoId: g.id })}
              >
                <ClipboardCheck size={17} /> Pasar lista
              </button>
            </div>
            {/* Etapa 35-36: + Portafolio y Estadísticas (7 accesos: 4 + 3 en teléfono) */}
            <div className="mt-3 grid grid-cols-4 gap-1 border-t border-slate-100 pt-2 sm:grid-cols-7">
              {[
                { texto: 'Alumnos', icono: <UserRound size={19} />, p: { tipo: 'alumnos', grupoId: g.id } as Pantalla },
                { texto: 'Calificar', icono: <SquarePen size={19} />, p: { tipo: 'calif', grupoId: g.id, pestana: 'captura' } as Pantalla },
                { texto: 'Asistencia', icono: <BarChart3 size={19} />, p: { tipo: 'asistencia', grupoId: g.id } as Pantalla },
                { texto: 'Avisos', icono: <Mail size={19} />, p: { tipo: 'avisos', grupoId: g.id, pestana: 'enviar' } as Pantalla },
                { texto: 'Diario', icono: <BookOpenText size={19} />, p: { tipo: 'diario', grupoId: g.id } as Pantalla },
                { texto: 'Portafolio', icono: <Images size={19} />, p: { tipo: 'portafolio', grupoId: g.id } as Pantalla },
                { texto: 'Estadísticas', icono: <ChartColumnBig size={19} />, p: { tipo: 'estadisticas', grupoId: g.id } as Pantalla },
              ].map((x) => (
                <button
                  key={x.texto}
                  onClick={() => ir(x.p)}
                  className="flex flex-col items-center gap-1 rounded-lg py-2 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-800"
                >
                  <span className="text-blue-600">{x.icono}</span>
                  {x.texto}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {/* Etapa 28: cerrar el ciclo y consultar los anteriores */}
      {(grupos?.length ?? 0) > 0 && (
        <button
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-3 font-semibold text-slate-600 hover:bg-white"
          onClick={() => ir({ tipo: 'ciclo' })}
        >
          <GraduationCap size={19} /> Cerrar ciclo escolar…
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
                      <button className="text-xs border rounded-lg px-2 py-1" onClick={() => ir({ tipo: 'portafolio', grupoId: g.id })}>
                        Portafolio
                      </button>
                      <button className="text-xs border rounded-lg px-2 py-1" onClick={() => ir({ tipo: 'estadisticas', grupoId: g.id })}>
                        Estadísticas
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
