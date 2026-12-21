// ─────────────────────────────────────────────────────────────
// EditorRubrica.tsx — Crear o cambiar una rúbrica.
// Es una tabla editable: renglones = criterios, columnas = niveles.
// Trabajamos sobre una COPIA ("borrador") y solo se guarda en la
// base de datos al tocar "Guardar". Si cancelas, no cambia nada.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import type { CriterioRubrica, Rubrica } from '../../db'
import { nuevoId, problemasRubrica, repartirIgual, sumaPesos } from '../../rubricas/calculo'
import { crearRubrica, guardarRubrica, type RubricaNueva } from '../../rubricas/datos'
import { Regresar } from '../../ui/navegacion'

type Props = {
  inicial: RubricaNueva | Rubrica
  id?: number // si viene, estamos editando una que ya existe
  cerrar: (mensaje?: string) => void
}

export default function EditorRubrica({ inicial, id, cerrar }: Props) {
  // structuredClone: copia profunda, así no tocamos el original
  const [r, setR] = useState<RubricaNueva>(() => {
    const { nombre, descripcion, niveles, criterios } = structuredClone(inicial)
    return { nombre, descripcion, niveles, criterios }
  })
  const [intento, setIntento] = useState(false) // ya intentó guardar (para mostrar errores)
  const [guardando, setGuardando] = useState(false)

  const problemas = problemasRubrica(r)
  const suma = sumaPesos(r)

  // ── Ayudas para cambiar el borrador ──
  const cambiar = (parcial: Partial<RubricaNueva>) => setR((prev) => ({ ...prev, ...parcial }))

  const cambiarCriterio = (i: number, parcial: Partial<CriterioRubrica>) =>
    cambiar({ criterios: r.criterios.map((c, j) => (j === i ? { ...c, ...parcial } : c)) })

  const cambiarDescripcion = (i: number, nivelId: string, texto: string) =>
    cambiarCriterio(i, { descripciones: { ...r.criterios[i].descripciones, [nivelId]: texto } })

  function moverCriterio(i: number, paso: -1 | 1) {
    const lista = [...r.criterios]
    const j = i + paso
    if (j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j], lista[i]] // intercambia los dos
    cambiar({ criterios: lista })
  }

  function agregarCriterio() {
    cambiar({
      criterios: [...r.criterios, { id: nuevoId(), nombre: '', peso: 0, descripciones: {} }],
    })
  }

  function agregarNivel() {
    // El nuevo nivel va al final (el más bajo) y vale 1 menos que el último
    const ultimo = r.niveles.at(-1)
    const puntos = Math.max(0, (ultimo?.puntos ?? 1) - 1)
    cambiar({ niveles: [...r.niveles, { id: nuevoId(), nombre: '', puntos }] })
  }

  async function guardar() {
    setIntento(true)
    if (problemas.length > 0 || guardando) return
    setGuardando(true)
    if (id == null) {
      await crearRubrica(r)
      cerrar(`Rúbrica “${r.nombre}” creada.`)
    } else {
      const original = inicial as Rubrica
      const cambios = await guardarRubrica({ ...original, ...r })
      cerrar(
        cambios > 0
          ? `Cambios guardados. Se recalcularon ${cambios} calificación(es) que usaban esta rúbrica.`
          : 'Cambios guardados.',
      )
    }
  }

  const campo = 'border rounded-lg px-2 py-1.5 w-full'

  return (
    <section>
      <Regresar texto="Mis rúbricas (sin guardar)" onClick={() => cerrar()} />
      <h2 className="text-2xl font-bold text-slate-900 mb-3">{id == null ? 'Nueva rúbrica' : 'Editar rúbrica'}</h2>

      <div className="bg-white rounded-xl shadow p-4 space-y-3 mb-4">
        <label className="block text-sm">
          Nombre
          <input
            className={campo}
            value={r.nombre}
            placeholder="Ej. Exposición oral"
            onChange={(e) => cambiar({ nombre: e.target.value })}
          />
        </label>
        <label className="block text-sm">
          Descripción o instrucciones (opcional)
          <input
            className={campo}
            value={r.descripcion}
            placeholder="Ej. Presentación por equipos de 5 minutos"
            onChange={(e) => cambiar({ descripcion: e.target.value })}
          />
        </label>
      </div>

      {/* ── Niveles (columnas) ── */}
      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <h3 className="font-semibold mb-1">Niveles de desempeño</h3>
        <p className="text-xs text-slate-500 mb-2">
          Del mejor al más bajo. El nivel con más puntos es el 100 %. Ej.: “Bueno” 3 de 4 = 75 %.
        </p>
        <div className="flex flex-wrap gap-2">
          {r.niveles.map((n, i) => (
            <div key={n.id} className="flex items-center gap-1 border rounded-lg p-1.5 bg-slate-50">
              <input
                className="border rounded px-2 py-1 w-28 bg-white"
                value={n.nombre}
                placeholder="Nombre"
                aria-label={`Nombre del nivel ${i + 1}`}
                onChange={(e) =>
                  cambiar({ niveles: r.niveles.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)) })
                }
              />
              <input
                className="border rounded px-2 py-1 w-16 bg-white"
                type="number"
                min="0"
                step="any"
                value={n.puntos}
                aria-label={`Puntos del nivel ${n.nombre}`}
                onChange={(e) =>
                  cambiar({
                    niveles: r.niveles.map((x, j) => (j === i ? { ...x, puntos: Number(e.target.value) } : x)),
                  })
                }
              />
              <span className="text-xs text-slate-500">pts</span>
              {r.niveles.length > 2 && (
                <button
                  className="text-red-600 px-1"
                  title="Quitar nivel"
                  onClick={() => cambiar({ niveles: r.niveles.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {r.niveles.length < 6 && (
            <button className="border border-dashed rounded-lg px-3 text-sm" onClick={agregarNivel}>
              ＋ Nivel
            </button>
          )}
        </div>
      </div>

      {/* ── Tabla: criterios × niveles ── */}
      <div className="bg-white rounded-xl shadow p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="font-semibold flex-1">Criterios y descripciones</h3>
          <span className={`text-sm ${Math.abs(suma - 100) < 0.01 ? 'text-green-700' : 'text-amber-700'}`}>
            Pesos: {Math.round(suma * 10) / 10} %
          </span>
          <button
            className="text-sm border rounded-lg px-3 py-1"
            onClick={() => cambiar({ criterios: repartirIgual(r.criterios) })}
          >
            Repartir igual
          </button>
        </div>
        {Math.abs(suma - 100) >= 0.01 && (
          <p className="text-xs text-amber-700 mb-2">
            Los pesos no suman 100 %. Se puede guardar igual: la app los ajusta en proporción.
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="text-sm border-collapse w-full">
            <thead>
              <tr>
                <th className="text-left p-2 border-b min-w-48">Criterio</th>
                {r.niveles.map((n) => (
                  <th key={n.id} className="p-2 border-b border-l min-w-40">
                    {n.nombre || '…'} <span className="font-normal text-slate-500">({n.puntos})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.criterios.map((c, i) => (
                <tr key={c.id} className="align-top">
                  <td className="p-2 border-b">
                    <input
                      className={campo}
                      value={c.nombre}
                      placeholder="Qué se evalúa"
                      aria-label={`Criterio ${i + 1}`}
                      onChange={(e) => cambiarCriterio(i, { nombre: e.target.value })}
                    />
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        className="border rounded px-2 py-1 w-16"
                        type="number"
                        min="0"
                        step="any"
                        value={c.peso}
                        aria-label={`Peso de ${c.nombre}`}
                        onChange={(e) => cambiarCriterio(i, { peso: Number(e.target.value) })}
                      />
                      <span className="text-xs text-slate-500 flex-1">%</span>
                      <button className="px-1" title="Subir" onClick={() => moverCriterio(i, -1)}>
                        ↑
                      </button>
                      <button className="px-1" title="Bajar" onClick={() => moverCriterio(i, 1)}>
                        ↓
                      </button>
                      {r.criterios.length > 1 && (
                        <button
                          className="px-1 text-red-600"
                          title="Quitar criterio"
                          onClick={() => cambiar({ criterios: r.criterios.filter((_, j) => j !== i) })}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </td>
                  {r.niveles.map((n) => (
                    <td key={n.id} className="p-1 border-b border-l">
                      <textarea
                        className="w-full border rounded p-1.5 text-xs min-h-20 resize-y"
                        value={c.descripciones[n.id] ?? ''}
                        placeholder={`Cómo se ve “${n.nombre || 'este nivel'}”`}
                        aria-label={`${c.nombre} · ${n.nombre}`}
                        onChange={(e) => cambiarDescripcion(i, n.id, e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="mt-2 border border-dashed rounded-lg px-3 py-1 text-sm" onClick={agregarCriterio}>
          ＋ Criterio
        </button>
      </div>

      {intento && problemas.length > 0 && (
        <ul className="bg-red-50 text-red-700 rounded-lg p-3 mb-3 text-sm list-disc pl-6">
          {problemas.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {id != null && (
        <p className="text-xs text-slate-500 mb-2">
          Si ya evaluaste alumnos con esta rúbrica, al guardar se recalculan sus calificaciones con los mismos niveles
          elegidos.
        </p>
      )}

      <div className="flex gap-2">
        <button className="bg-blue-600 text-white rounded-lg px-6 py-2" onClick={guardar} disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="border rounded-lg px-4 py-2" onClick={() => cerrar()}>
          Cancelar
        </button>
      </div>
    </section>
  )
}
