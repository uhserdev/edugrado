// ─────────────────────────────────────────────────────────────
// Promedios.tsx — El "concentrado": promedios por periodo y final,
// estadísticas del grupo, cuánto necesita cada alumno, y exportar.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { estadoDe, formatear } from '../../calificaciones/calculo'
import type { CalifListo } from '../../calificaciones/datos'
import { exportarConcentrado, exportarPeriodo } from '../../calificaciones/exportar'
import { claseEstado, nombreRedondeo, textoEstado, textoNecesita } from './colores'

type Props = { calif: CalifListo; periodoId: number; verAlumno: (id: number) => void }

export default function Promedios({ calif, periodoId, verAlumno }: Props) {
  const { datos, alumnos, resultados, grupo } = calif
  const { cfg } = datos
  const [vista, setVista] = useState<'final' | 'periodo'>('final')
  const decimales = cfg.redondeo.endsWith('1') ? 1 : 0
  const periodo = datos.periodos.find((p) => p.id === periodoId)

  // ── Estadísticas del grupo ──
  const valores = alumnos
    .map((a) =>
      vista === 'final' ? resultados.get(a.id)?.final.valor : resultados.get(a.id)?.periodos.get(periodoId)?.valor,
    )
    .filter((v): v is number => v != null)
  const promedio = valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null
  const aprobados = valores.filter((v) => v >= cfg.minimo).length
  const enRiesgo = valores.filter((v) => estadoDe(v, cfg) === 'riesgo').length

  // Histograma: cuántos alumnos en cada rango (5, 6, 7, 8, 9, 10 en escala de 10)
  const paso = cfg.escala / 10
  const rangos = [5, 6, 7, 8, 9, 10].map((n) => n * paso)
  const cuenta = rangos.map(
    (r, i) => valores.filter((v) => (i === 0 ? v < rangos[1] : i === rangos.length - 1 ? v >= r : v >= r && v < rangos[i + 1])).length,
  )
  const maxCuenta = Math.max(1, ...cuenta)

  const tarjeta = 'bg-white rounded-xl shadow p-3'
  const pestana = (activa: boolean) =>
    `px-3 py-1 rounded-lg text-sm ${activa ? 'bg-slate-800 text-white' : 'bg-white border'}`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center print:hidden">
        <button className={pestana(vista === 'final')} onClick={() => setVista('final')}>
          Final del curso
        </button>
        <button className={pestana(vista === 'periodo')} onClick={() => setVista('periodo')}>
          {periodo?.nombre} por criterios
        </button>
        <div className="flex-1" />
        <button
          className="border rounded-lg px-3 py-1 text-sm bg-white"
          onClick={() =>
            vista === 'final'
              ? exportarConcentrado(grupo?.nombre ?? 'grupo', alumnos, datos, resultados)
              : exportarPeriodo(grupo?.nombre ?? 'grupo', periodoId, alumnos, datos, resultados)
          }
        >
          ⬇️ Excel (CSV)
        </button>
        <button className="border rounded-lg px-3 py-1 text-sm bg-white" onClick={() => window.print()}>
          🖨️ Imprimir / PDF
        </button>
      </div>

      <h3 className="hidden print:block text-lg font-semibold">
        {grupo?.nombre} · {vista === 'final' ? 'Concentrado final' : periodo?.nombre}
      </h3>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Promedio del grupo</div>
          <div className="text-2xl font-bold">{promedio == null ? '—' : promedio.toFixed(decimales === 1 ? 2 : 1)}</div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Aprobados</div>
          <div className="text-2xl font-bold text-green-700">
            {valores.length ? Math.round((aprobados / valores.length) * 100) : 0} %
          </div>
          <div className="text-xs text-slate-500">
            {aprobados} de {valores.length}
          </div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">Reprobados</div>
          <div className="text-2xl font-bold text-red-700">{valores.length - aprobados}</div>
        </div>
        <div className={tarjeta}>
          <div className="text-xs text-slate-500">En riesgo</div>
          <div className="text-2xl font-bold text-amber-600">{enRiesgo}</div>
        </div>
      </div>

      {valores.length > 0 && (
        <div className={tarjeta}>
          <div className="text-xs text-slate-500 mb-2">Distribución de calificaciones</div>
          <div className="flex items-end gap-2 h-24">
            {cuenta.map((c, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                <span className="text-xs">{c || ''}</span>
                <div
                  className={`w-full rounded-t ${rangos[i] < cfg.minimo ? 'bg-red-400' : 'bg-blue-500'}`}
                  style={{ height: `${(c / maxCuenta) * 100}%`, minHeight: c ? 4 : 0 }}
                />
                <span className="text-xs text-slate-500 mt-1">
                  {i === 0 ? `<${rangos[1]}` : rangos[i]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto bg-white rounded-xl shadow">
        {vista === 'final' ? (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2">Alumno</th>
                {datos.periodos.map((p) => (
                  <th key={p.id} className="p-2 text-center">
                    {p.nombre}
                  </th>
                ))}
                <th className="p-2 text-center">Final</th>
                <th className="p-2">Para aprobar necesita…</th>
              </tr>
            </thead>
            <tbody>
              {alumnos.map((a) => {
                const r = resultados.get(a.id)
                const e = estadoDe(r?.final.valor ?? null, cfg)
                return (
                  <tr key={a.id} className="border-t hover:bg-slate-50 cursor-pointer" onClick={() => verAlumno(a.id)}>
                    <td className="p-2 whitespace-nowrap">{a.nombre}</td>
                    {datos.periodos.map((p) => {
                      const v = r?.periodos.get(p.id)?.valor ?? null
                      return (
                        <td key={p.id} className={`p-2 text-center ${v != null && v < cfg.minimo ? 'text-red-600 font-semibold' : ''}`}>
                          {formatear(v, cfg)}
                        </td>
                      )
                    })}
                    <td className="p-2 text-center">
                      <span className={`inline-block rounded px-2 py-0.5 font-bold ${claseEstado(e)}`} title={e ? textoEstado[e] : ''}>
                        {formatear(r?.final.valor, cfg)}
                      </span>
                    </td>
                    <td className="p-2 text-xs text-slate-600">{textoNecesita(r?.final.necesita ?? null, decimales)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr>
                <th className="p-2">Alumno</th>
                {datos.criterios.map((c) => (
                  <th key={c.id} className="p-2 text-center">
                    <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: c.color }} />
                    {c.nombre}
                    <div className="text-xs font-normal text-slate-500">{c.peso} %</div>
                  </th>
                ))}
                <th className="p-2 text-center">{periodo?.nombre}</th>
              </tr>
            </thead>
            <tbody>
              {alumnos.map((a) => {
                const r = resultados.get(a.id)?.periodos.get(periodoId)
                return (
                  <tr key={a.id} className="border-t hover:bg-slate-50 cursor-pointer" onClick={() => verAlumno(a.id)}>
                    <td className="p-2 whitespace-nowrap">{a.nombre}</td>
                    {datos.criterios.map((c) => {
                      const pct = r?.desglose.find((d) => d.criterio.id === c.id)?.pct
                      return (
                        <td key={c.id} className="p-2 text-center" title="Logro en el criterio (sobre la escala)">
                          {pct == null ? '—' : (pct * cfg.escala).toFixed(1)}
                        </td>
                      )
                    })}
                    <td className="p-2 text-center">
                      <span className={`inline-block rounded px-2 py-0.5 font-bold ${claseEstado(estadoDe(r?.valor ?? null, cfg))}`}>
                        {formatear(r?.valor, cfg)}
                        {r?.parcial && r.valor != null ? '*' : ''}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-slate-500">
        El final es el promedio de los periodos ya calificados (redondeo: {nombreRedondeo[cfg.redondeo]}
        {cfg.minimoReportable > 0 ? `; mínimo en boleta ${cfg.minimoReportable}` : ''}). Toca un alumno para ver su ficha.
      </p>
    </div>
  )
}
