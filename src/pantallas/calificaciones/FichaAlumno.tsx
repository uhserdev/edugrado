// ─────────────────────────────────────────────────────────────
// FichaAlumno.tsx — Todo sobre un alumno en una sola vista:
// gráfica de su avance, desglose por criterio (cuánto aporta cada uno),
// sus actividades, asistencia, y cuánto necesita para aprobar.
// Ideal para mostrar en una junta con padres de familia.
// ─────────────────────────────────────────────────────────────
import { alertasDe, estadoDe, formatear, textoNota } from '../../calificaciones/calculo'
import type { CalifListo } from '../../calificaciones/datos'
import { claseEstado, textoEstado, textoNecesita } from './colores'
import Modal from './Modal'
import { descargarBoletas, mapaObservaciones } from '../../reportes/generar'
import DiarioResumen from '../diario/DiarioResumen'
import PortafolioResumen from '../portafolio/PortafolioResumen'

// Etapa 26: "avisar" abre los avisos para padres con este alumno ya elegido.
// Etapa 29: "verDiario" abre su diario de seguimiento.
// Etapa 35: "verPortafolio" abre su portafolio de evidencias.
type Props = {
  calif: CalifListo
  alumnoId: number
  periodoId?: number
  cerrar: () => void
  avisar?: () => void
  verDiario?: () => void
  verPortafolio?: () => void
}

export default function FichaAlumno({ calif, alumnoId, periodoId, cerrar, avisar, verDiario, verPortafolio }: Props) {
  const { datos, alumnos, resultados } = calif
  const { cfg } = datos
  const alumno = alumnos.find((a) => a.id === alumnoId)
  const r = resultados.get(alumnoId)
  if (!alumno || !r) return null

  const decimales = cfg.redondeo.endsWith('1') ? 1 : 0
  const estado = estadoDe(r.final.valor, cfg)
  const periodo = datos.periodos.find((p) => p.id === periodoId)
  const rp = periodoId != null ? r.periodos.get(periodoId) : undefined
  const alertas = alertasDe(r, datos.periodos, cfg)

  // ── Gráfica de barras (SVG hecho a mano, sin librerías) ──
  const W = 320
  const H = 140
  const n = datos.periodos.length
  const ancho = n ? (W - 30) / n : 0
  const y = (v: number) => H - 20 - (v / cfg.escala) * (H - 30)

  const actividades = datos.actividades.filter((a) => a.periodoId === periodoId)
  const nota = (actId: number) => datos.notas.find((x) => x.actividadId === actId && x.alumnoId === alumnoId)

  return (
    <Modal titulo={alumno.nombre} cerrar={cerrar} ancho="max-w-xl">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className={`rounded-xl px-4 py-2 text-center ${claseEstado(estado)}`}>
            <div className="text-xs">Promedio</div>
            <div className="text-3xl font-bold">{formatear(r.final.valor, cfg)}</div>
          </div>
          <div className="text-sm">
            <div className="font-medium">{estado ? textoEstado[estado] : 'Sin calificaciones aún'}</div>
            {r.final.necesita && (
              <div className="text-slate-600">Para aprobar: {textoNecesita(r.final.necesita, decimales)}</div>
            )}
            {r.asistencia.pct != null && (
              <div className="text-slate-600">
                Asistencia {Math.round(r.asistencia.pct * 100)} % · {r.asistencia.faltas} falta(s) ·{' '}
                {r.asistencia.retardos} retardo(s)
              </div>
            )}
          </div>
        </div>

        {/* Etapa 16: la boleta de este alumno en PDF. Etapa 26: avisar a sus papás */}
        <div className="flex flex-wrap gap-2 print:hidden">
          {avisar && (
            <button className="bg-blue-600 text-white rounded-lg px-3 py-1 text-sm" onClick={avisar}>
              ✉️ Avisar a sus papás
            </button>
          )}
          <button
            className="border rounded-lg px-3 py-1 text-sm"
            onClick={() =>
              descargarBoletas(calif, [alumno], {
                conDesglose: true,
                observaciones: mapaObservaciones(calif.grupo?.id ?? 0),
              }).catch((e) => alert('No se pudo crear el PDF: ' + e.message))
            }
          >
            📄 Boleta PDF
          </button>
        </div>

        {/* Etapa 29: lo último de su diario */}
        {verDiario && <DiarioResumen alumnoId={alumnoId} abrir={verDiario} />}
        {/* Etapa 35: sus últimas evidencias */}
        {verPortafolio && <PortafolioResumen alumnoId={alumnoId} abrir={verPortafolio} />}

        {alertas.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {alertas.map((x) => (
              <span
                key={x.texto}
                className={`text-xs rounded-full px-2 py-0.5 ${x.nivel === 'alto' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}
              >
                {x.texto}
              </span>
            ))}
          </div>
        )}

        {n > 0 && (
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full bg-slate-50 rounded-xl" role="img" aria-label="Calificación por periodo">
            {/* línea del mínimo aprobatorio */}
            <line x1="25" x2={W - 5} y1={y(cfg.minimo)} y2={y(cfg.minimo)} stroke="#ef4444" strokeDasharray="4 3" />
            <text x="2" y={y(cfg.minimo) + 4} fontSize="10" fill="#ef4444">
              {cfg.minimo}
            </text>
            {datos.periodos.map((p, i) => {
              const v = r.periodos.get(p.id)?.valor
              const x = 30 + i * ancho + ancho * 0.15
              const w = ancho * 0.7
              return (
                <g key={p.id}>
                  {v != null && (
                    <>
                      <rect
                        x={x}
                        y={y(v)}
                        width={w}
                        height={H - 20 - y(v)}
                        rx="4"
                        fill={v < cfg.minimo ? '#f87171' : p.id === periodoId ? '#2563eb' : '#93c5fd'}
                      />
                      <text x={x + w / 2} y={y(v) - 4} fontSize="11" textAnchor="middle" fontWeight="bold">
                        {formatear(v, cfg)}
                      </text>
                    </>
                  )}
                  <text x={x + w / 2} y={H - 6} fontSize="10" textAnchor="middle" fill="#475569">
                    {p.nombre.length > 12 ? p.nombre.slice(0, 11) + '…' : p.nombre}
                  </text>
                </g>
              )
            })}
          </svg>
        )}

        {rp && periodo && (
          <div>
            <h4 className="font-medium mb-2">
              {periodo.nombre}: {formatear(rp.valor, cfg)}
              {rp.parcial && rp.valor != null && <span className="text-xs text-slate-500"> (parcial)</span>}
              {/* Si la boleta sube la nota al mínimo (ej. 5), mostramos también la real */}
              {rp.bruto != null && rp.valor != null && rp.bruto < rp.valor && (
                <span className="text-xs text-slate-500"> (calculada: {rp.bruto.toFixed(1)})</span>
              )}
            </h4>
            <ul className="space-y-2">
              {rp.desglose.map((d) => {
                // Cuánto aporta este criterio a la calificación (ej. Examen 40 % → aporta 3.2 de 4)
                const posible = (d.criterio.peso / 100) * cfg.escala
                return (
                  <li key={d.criterio.id} className="text-sm">
                    <div className="flex justify-between">
                      <span>
                        <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: d.criterio.color }} />
                        {d.criterio.nombre} ({d.criterio.peso} %)
                      </span>
                      <span className="text-slate-600">
                        {d.pct == null
                          ? 'sin datos'
                          : `${Math.round(d.pct * 100)} % · aporta ${(d.pct * posible).toFixed(2)} de ${posible.toFixed(1)}`}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded">
                      <div
                        className="h-2 rounded"
                        style={{ width: `${(d.pct ?? 0) * 100}%`, background: d.criterio.color }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>

            {actividades.length > 0 && (
              <table className="w-full text-sm mt-3">
                <tbody>
                  {actividades.map((a) => {
                    const t = textoNota(nota(a.id))
                    return (
                      <tr key={a.id} className="border-t">
                        <td className="py-1">{a.nombre}</td>
                        <td className="py-1 text-xs text-slate-500">{a.fecha}</td>
                        <td className={`py-1 text-right ${t === 'NE' ? 'text-red-600 font-semibold' : ''}`}>
                          {t || <span className="text-slate-400">pendiente</span>}
                          <span className="text-slate-400"> / {a.max}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <p className="text-xs text-slate-500 mt-2">
              Participaciones en el periodo: {r.participaciones.get(periodo.id) ?? 0}
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
