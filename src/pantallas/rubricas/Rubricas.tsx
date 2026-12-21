// ─────────────────────────────────────────────────────────────
// Rubricas.tsx — Tu biblioteca de rúbricas.
// Las rúbricas no son de un grupo: haces una vez "Exposición oral"
// y la usas en todos tus grupos y periodos.
// Desde aquí: crear (en blanco o con plantilla), editar, duplicar,
// descargar en PDF y borrar. Y compartirlas con otros docentes (etapa 25).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Rubrica } from '../../db'
import { plantillasRubrica, rubricaVacia } from '../../rubricas/calculo'
import {
  borrarRubrica,
  descargarRubricaEnBlanco,
  duplicarRubrica,
  usoRubrica,
} from '../../rubricas/datos'
import EditorRubrica from './EditorRubrica'
import type { Pantalla } from '../../App'
import { Package, Plus } from 'lucide-react'

// Qué estamos editando: una existente (id) o una nueva (borrador)
type Edicion = { tipo: 'existente'; rubrica: Rubrica } | { tipo: 'nueva'; borrador: Omit<Rubrica, 'id' | 'creada'> }

export default function Rubricas({ ir }: { ir: (p: Pantalla) => void }) {
  const rubricas = useLiveQuery(() => db.rubricas.orderBy('nombre').toArray())
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [aviso, setAviso] = useState('')

  if (rubricas === undefined) return <p className="p-4">⏳ Cargando…</p>

  if (edicion) {
    return (
      <EditorRubrica
        inicial={edicion.tipo === 'existente' ? edicion.rubrica : edicion.borrador}
        id={edicion.tipo === 'existente' ? edicion.rubrica.id : undefined}
        cerrar={(mensaje) => {
          setEdicion(null)
          setAviso(mensaje ?? '')
        }}
      />
    )
  }

  async function borrar(r: Rubrica) {
    const uso = await usoRubrica(r.id)
    const extra =
      uso.actividades > 0
        ? `\n\nSe usa en ${uso.actividades} actividad(es). Las calificaciones ya puestas SE CONSERVAN, pero esas actividades quedarán sin rúbrica.`
        : ''
    if (!confirm(`¿Borrar la rúbrica “${r.nombre}”?${extra}`)) return
    await borrarRubrica(r.id)
  }

  function desdePlantilla(i: number) {
    const p = plantillasRubrica[i]
    if (!p) return
    // La plantilla se abre en el editor; se guarda solo si tocas "Guardar"
    setEdicion({ tipo: 'nueva', borrador: p.crear() })
  }

  const boton = 'text-sm border rounded-lg px-3 py-1 bg-white'

  return (
    <section>
      <h2 className="text-2xl font-bold text-slate-900 mb-1">Mis rúbricas</h2>
      <p className="text-sm text-slate-500 mb-3">
        Una rúbrica describe qué se evalúa (criterios) y cómo se ve cada nivel de desempeño. Úsala en cualquier
        actividad de <b>Calificaciones</b>: eliges un nivel por criterio y la app calcula la nota sola.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        <button
          className="inline-flex items-center gap-1.5 bg-tinta hover:bg-blue-700 text-white font-semibold rounded-lg px-4 py-2"
          onClick={() => setEdicion({ tipo: 'nueva', borrador: rubricaVacia() })}
        >
          <Plus size={18} /> Nueva rúbrica
        </button>
        <select
          className="border rounded-lg px-2 py-2 bg-white"
          value=""
          onChange={(e) => desdePlantilla(Number(e.target.value))}
          aria-label="Crear desde plantilla"
        >
          <option value="" disabled>
            📋 Empezar con una plantilla…
          </option>
          {plantillasRubrica.map((p, i) => (
            <option key={p.nombre} value={i}>
              {p.nombre}
            </option>
          ))}
        </select>
        <button
          className="inline-flex items-center gap-1.5 font-semibold ring-1 ring-slate-300 rounded-lg px-4 py-2 bg-white hover:bg-slate-50 sm:ml-auto"
          onClick={() => ir({ tipo: 'compartir', volver: { tipo: 'rubricas' } })}
        >
          <Package size={17} /> Compartir / recibir
        </button>
      </div>

      {aviso && (
        <p className="bg-green-50 text-green-800 rounded-lg p-3 mb-3 text-sm" role="status">
          {aviso}
        </p>
      )}

      {rubricas.length === 0 ? (
        <p className="text-slate-500">Aún no tienes rúbricas. Crea una nueva o empieza con una plantilla.</p>
      ) : (
        <ul className="space-y-2">
          {rubricas.map((r) => (
            <li key={r.id} className="bg-white rounded-xl shadow p-4 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-48">
                <div className="font-medium">{r.nombre}</div>
                <div className="text-xs text-slate-500">
                  {r.criterios.length} criterio(s) · {r.niveles.map((n) => n.nombre).join(' / ')}
                </div>
              </div>
              <button className={boton} onClick={() => setEdicion({ tipo: 'existente', rubrica: r })}>
                ✏️ Editar
              </button>
              <button className={boton} onClick={() => duplicarRubrica(r)}>
                ⧉ Duplicar
              </button>
              <button className={boton} onClick={() => descargarRubricaEnBlanco(r)}>
                📄 PDF
              </button>
              <button className="text-sm text-red-600 px-2" onClick={() => borrar(r)}>
                Borrar
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

