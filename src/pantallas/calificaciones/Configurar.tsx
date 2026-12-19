// ─────────────────────────────────────────────────────────────
// Configurar.tsx — Escala, redondeo, periodos (con fechas) y criterios
// con sus porcentajes. Los cambios se guardan al instante y todos los
// promedios se recalculan solos.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { db, type ConfigCalif, type Criterio, type Periodo, type Redondeo, type TipoCriterio } from '../../db'
import type { DatosGrupo } from '../../calificaciones/calculo'
import { borrarCriterio, borrarPeriodo, colores } from '../../calificaciones/datos'
import { nombreRedondeo } from './colores'

const tipos: Record<TipoCriterio, string> = {
  actividades: 'Actividades (exámenes, tareas…)',
  asistencia: 'Asistencia (automático)',
  participacion: 'Participación (contador)',
}

const tarjeta = 'bg-white rounded-xl shadow p-4'
const campo = 'border rounded-lg px-2 py-1.5 bg-white'

export default function Configurar({ datos }: { datos: DatosGrupo }) {
  const { cfg, periodos, criterios } = datos
  const sumaPesos = criterios.reduce((s, c) => s + (Number(c.peso) || 0), 0)

  const cambiarCfg = (cambio: Partial<ConfigCalif>) => db.configCalif.update(cfg.grupoId, cambio)
  const num = (v: string) => (v === '' ? 0 : Number(v))

  return (
    <div className="space-y-4">
      {/* ── Escala ── */}
      <div className={tarjeta}>
        <h3 className="font-semibold mb-3">Escala y redondeo</h3>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <label>
            Escala
            <select
              className={`${campo} block w-full`}
              value={cfg.escala}
              onChange={(e) => {
                const escala = Number(e.target.value)
                const f = escala / cfg.escala // ajusta los demás valores a la nueva escala
                cambiarCfg({
                  escala,
                  minimo: cfg.minimo * f,
                  minimoReportable: cfg.minimoReportable * f,
                  margenRiesgo: cfg.margenRiesgo * f,
                })
              }}
            >
              <option value={10}>0 a 10</option>
              <option value={100}>0 a 100</option>
            </select>
          </label>
          <label>
            Mínimo aprobatorio
            <input
              className={`${campo} block w-full`}
              type="number"
              step="any"
              value={cfg.minimo}
              onChange={(e) => cambiarCfg({ minimo: num(e.target.value) })}
            />
          </label>
          <label>
            Redondeo de promedios
            <select
              className={`${campo} block w-full`}
              value={cfg.redondeo}
              onChange={(e) => cambiarCfg({ redondeo: e.target.value as Redondeo })}
            >
              {Object.entries(nombreRedondeo).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Calificación mínima en boleta
            <input
              className={`${campo} block w-full`}
              type="number"
              step="any"
              value={cfg.minimoReportable}
              onChange={(e) => cambiarCfg({ minimoReportable: num(e.target.value) })}
            />
            <span className="text-xs text-slate-500">SEP: nunca menos de 5. Pon 0 para no limitar.</span>
          </label>
          <label>
            “En riesgo” si está a menos de
            <input
              className={`${campo} block w-full`}
              type="number"
              step="any"
              value={cfg.margenRiesgo}
              onChange={(e) => cambiarCfg({ margenRiesgo: num(e.target.value) })}
            />
            <span className="text-xs text-slate-500">puntos del mínimo</span>
          </label>
          <label>
            Un retardo cuenta como
            <select
              className={`${campo} block w-full`}
              value={cfg.retardo}
              onChange={(e) => cambiarCfg({ retardo: Number(e.target.value) })}
            >
              <option value={1}>Asistencia completa</option>
              <option value={0.5}>Media asistencia</option>
              <option value={0}>Falta</option>
            </select>
          </label>
        </div>
      </div>

      {/* ── Criterios ── */}
      <div className={tarjeta}>
        <div className="flex items-center mb-1">
          <h3 className="font-semibold flex-1">Criterios de evaluación</h3>
          <span
            className={`text-sm font-semibold rounded-full px-3 py-0.5 ${sumaPesos === 100 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
          >
            Total: {sumaPesos} %
          </span>
        </div>
        {sumaPesos !== 100 && (
          <p className="text-sm text-red-700 mb-2">Los porcentajes deben sumar 100 %. Ajusta alguno.</p>
        )}
        <ul className="space-y-2">
          {criterios.map((c) => (
            <FilaCriterio key={c.id} c={c} />
          ))}
        </ul>
        <button
          className="mt-3 border rounded-lg px-3 py-1.5 text-sm"
          onClick={() =>
            db.criterios.add({
              grupoId: cfg.grupoId,
              nombre: 'Nuevo criterio',
              peso: Math.max(0, 100 - sumaPesos),
              tipo: 'actividades',
              modo: 'promedio',
              meta: 10,
              color: colores[criterios.length % colores.length],
              orden: (criterios.at(-1)?.orden ?? 0) + 1,
            })
          }
        >
          ＋ Agregar criterio
        </button>
        <details className="mt-3 text-sm text-slate-600">
          <summary className="cursor-pointer">¿Cómo se calcula?</summary>
          <ul className="list-disc ml-5 mt-2 space-y-1">
            <li>
              <b>Actividades</b>: “cada una vale igual” promedia los porcentajes; “sumar puntos” suma lo obtenido entre lo
              posible (un examen de 50 puntos pesa más que una tarea de 10).
            </li>
            <li>
              <b>NE</b> (no entregó) cuenta como 0. <b>EX</b> (exento) no cuenta. Las celdas vacías aún no cuentan.
            </li>
            <li>
              <b>Asistencia</b> usa el pase de lista dentro de las fechas del periodo. Las faltas justificadas no cuentan.
            </li>
            <li>
              <b>Participación</b>: participaciones ÷ meta (máximo 100 %).
            </li>
            <li>
              Si un criterio aún no tiene datos, el promedio se calcula con los demás y se marca con *.
            </li>
            <li>El final es el promedio de los periodos ya calificados.</li>
          </ul>
        </details>
      </div>

      {/* ── Periodos ── */}
      <div className={tarjeta}>
        <h3 className="font-semibold mb-1">Periodos</h3>
        <p className="text-xs text-slate-500 mb-2">
          Las fechas sirven para saber qué asistencias pertenecen a cada periodo y para abrir el periodo actual.
        </p>
        <ul className="space-y-2">
          {periodos.map((p) => (
            <FilaPeriodo key={p.id} p={p} />
          ))}
        </ul>
        <button
          className="mt-3 border rounded-lg px-3 py-1.5 text-sm"
          onClick={() =>
            db.periodos.add({
              grupoId: cfg.grupoId,
              nombre: `Periodo ${periodos.length + 1}`,
              orden: (periodos.at(-1)?.orden ?? 0) + 1,
            })
          }
        >
          ＋ Agregar periodo
        </button>
      </div>

      <BorrarTodo grupoId={cfg.grupoId} />
    </div>
  )
}

// Cada fila guarda al salir del campo (onBlur) para no escribir en la base en cada tecla
function FilaCriterio({ c }: { c: Criterio }) {
  const [nombre, setNombre] = useState(c.nombre)
  const [peso, setPeso] = useState(String(c.peso))
  const guardar = (cambio: Partial<Criterio>) => db.criterios.update(c.id, cambio)

  return (
    <li className="border rounded-lg p-2 flex flex-wrap gap-2 items-center text-sm">
      <input
        type="color"
        className="w-8 h-8 rounded"
        value={c.color}
        onChange={(e) => guardar({ color: e.target.value })}
        aria-label="Color"
      />
      <input
        className={`${campo} flex-1 min-w-32`}
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onBlur={() => nombre.trim() && guardar({ nombre: nombre.trim() })}
        aria-label="Nombre del criterio"
      />
      <label className="flex items-center gap-1">
        <input
          className={`${campo} w-16 text-right`}
          type="number"
          min="0"
          max="100"
          value={peso}
          onChange={(e) => {
            setPeso(e.target.value)
            guardar({ peso: Number(e.target.value) || 0 })
          }}
          aria-label="Porcentaje"
        />
        %
      </label>
      <select
        className={campo}
        value={c.tipo}
        onChange={(e) => guardar({ tipo: e.target.value as TipoCriterio })}
        aria-label="Tipo"
      >
        {Object.entries(tipos).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {c.tipo === 'actividades' && (
        <select
          className={campo}
          value={c.modo}
          onChange={(e) => guardar({ modo: e.target.value as Criterio['modo'] })}
          aria-label="Cómo se promedia"
        >
          <option value="promedio">Cada una vale igual</option>
          <option value="puntos">Sumar puntos</option>
        </select>
      )}
      {c.tipo === 'participacion' && (
        <label className="flex items-center gap-1">
          Meta
          <input
            className={`${campo} w-16`}
            type="number"
            min="1"
            defaultValue={c.meta}
            onBlur={(e) => guardar({ meta: Math.max(1, Number(e.target.value) || 1) })}
          />
        </label>
      )}
      <button
        className="text-red-500 px-2"
        onClick={() => {
          if (confirm(`¿Borrar el criterio “${c.nombre}”? También se borran sus actividades y calificaciones.`))
            borrarCriterio(c)
        }}
        aria-label="Borrar criterio"
      >
        🗑
      </button>
    </li>
  )
}

function FilaPeriodo({ p }: { p: Periodo }) {
  const [nombre, setNombre] = useState(p.nombre)
  const guardar = (cambio: Partial<Periodo>) => db.periodos.update(p.id, cambio)
  return (
    <li className="border rounded-lg p-2 flex flex-wrap gap-2 items-center text-sm">
      <input
        className={`${campo} flex-1 min-w-32`}
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        onBlur={() => nombre.trim() && guardar({ nombre: nombre.trim() })}
        aria-label="Nombre del periodo"
      />
      <label className="flex items-center gap-1">
        del
        <input
          className={campo}
          type="date"
          value={p.inicio ?? ''}
          onChange={(e) => guardar({ inicio: e.target.value || undefined })}
        />
      </label>
      <label className="flex items-center gap-1">
        al
        <input
          className={campo}
          type="date"
          value={p.fin ?? ''}
          onChange={(e) => guardar({ fin: e.target.value || undefined })}
        />
      </label>
      <button
        className="text-red-500 px-2"
        onClick={() => {
          if (confirm(`¿Borrar “${p.nombre}”? Se borran sus actividades, calificaciones y participaciones.`))
            borrarPeriodo(p)
        }}
        aria-label="Borrar periodo"
      >
        🗑
      </button>
    </li>
  )
}

// Empezar de cero (por si eligió mal la plantilla)
function BorrarTodo({ grupoId }: { grupoId: number }) {
  async function borrar() {
    if (!confirm('¿Borrar TODA la configuración y calificaciones de este grupo? No se puede deshacer.')) return
    await db.transaction(
      'rw',
      [db.configCalif, db.periodos, db.criterios, db.actividades, db.notas, db.participaciones, db.evalRubricas],
      async () => {
        await db.evalRubricas.where('grupoId').equals(grupoId).delete()
        await db.periodos.where('grupoId').equals(grupoId).delete()
        await db.criterios.where('grupoId').equals(grupoId).delete()
        await db.actividades.where('grupoId').equals(grupoId).delete()
        await db.notas.where('grupoId').equals(grupoId).delete()
        await db.participaciones.where('grupoId').equals(grupoId).delete()
        await db.configCalif.delete(grupoId)
      },
    )
  }
  return (
    <button className="text-sm text-red-600" onClick={borrar}>
      Borrar calificaciones de este grupo y empezar de cero
    </button>
  )
}
