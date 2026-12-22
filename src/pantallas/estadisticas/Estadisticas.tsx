// ─────────────────────────────────────────────────────────────
// Estadisticas.tsx — Estadísticas del grupo en gráficas (etapa 36).
// Todo sale de lo que ya capturas (calificaciones y asistencia); aquí
// no se guarda nada nuevo. Arriba eliges "todo el curso" o un periodo.
//   1. Números grandes: promedio, aprobados, en riesgo, asistencia
//   2. Distribución de calificaciones (cuántos sacaron 6, 7, 8…)
//   3. Promedio del grupo en cada periodo
//   4. Criterios: en qué le va mejor y peor al grupo
//   5. Entrega de trabajos por actividad
//   6. Asistencia semana por semana
//   7. Comparación con tus otros grupos
// ─────────────────────────────────────────────────────────────
import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo } from '../../db'
import type { Pantalla } from '../../App'
import { useCalif } from '../../calificaciones/datos'
import { calcularGrupo, formatear } from '../../calificaciones/calculo'
import { fechaCorta } from '../../asistencia/calculo'
import { asistenciaSemanal, distribucion, entregas, masBajos, porCriterio, porPeriodo, promedio, resumen, valorDe } from '../../estadisticas/calculo'
import { Mensaje, Tarjeta } from '../../ui/controles'
import { Regresar, TituloPantalla } from '../../ui/navegacion'
import { BarraPartida, BarrasH, Columnas, ComoTabla, Dato, Leyenda, ROJO, TINTA } from './graficas'

type Props = { grupoId: number; ir: (p: Pantalla) => void }

const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)} %`)
const GRIS = '#cbd5e1'

export default function Estadisticas({ grupoId, ir }: Props) {
  const calif = useCalif(grupoId)
  const asistencias = useLiveQuery(() => db.asistencias.where('grupoId').equals(grupoId).toArray(), [grupoId])
  const [periodoId, setPeriodoId] = useState<number | undefined>()

  // Para comparar: los demás grupos activos, cada uno con su promedio
  const otros = useLiveQuery(async () => {
    const grupos = (await db.grupos.toArray()).filter(esActivo)
    if (grupos.length < 2) return []
    const salida: { id: number; nombre: string; promedio: number | null; asistencia: number | null; alumnos: number }[] = []
    for (const g of grupos) {
      const cfg = await db.configCalif.get(g.id)
      const alumnos = await db.alumnos.where('grupoId').equals(g.id).primaryKeys()
      const asis = await db.asistencias.where('grupoId').equals(g.id).toArray()
      let prom: number | null = null
      if (cfg) {
        const [periodos, criterios, actividades, notas, participaciones] = await Promise.all([
          db.periodos.where('grupoId').equals(g.id).toArray(),
          db.criterios.where('grupoId').equals(g.id).toArray(),
          db.actividades.where('grupoId').equals(g.id).toArray(),
          db.notas.where('grupoId').equals(g.id).toArray(),
          db.participaciones.where('grupoId').equals(g.id).toArray(),
        ])
        const r = calcularGrupo(alumnos, { cfg, periodos, criterios, actividades, notas, asistencias: asis, participaciones })
        prom = promedio([...r.values()].map((x) => x.final.valor).filter((v): v is number => v != null))
        // Para comparar grupos con escalas distintas (10 y 100), lo dejamos en escala 10
        if (prom != null && cfg.escala !== 10) prom = (prom / cfg.escala) * 10
      }
      const semanas = asistenciaSemanal(asis, alumnos)
      const total = semanas.reduce((a, s) => a + s.dias, 0)
      salida.push({
        id: g.id,
        nombre: g.nombre,
        promedio: prom,
        asistencia: total ? semanas.reduce((a, s) => a + s.pct * s.dias, 0) / total : null,
        alumnos: alumnos.length,
      })
    }
    return salida.sort((a, b) => a.nombre.localeCompare(b.nombre))
  })

  const { datos, alumnos, resultados, grupo } = calif
  const ids = useMemo(() => alumnos.map((a) => a.id), [alumnos])
  const lista = useMemo(() => (resultados ? [...resultados.values()] : []), [resultados])

  if (calif.cargando || !asistencias) return <p className="p-6">Cargando…</p>
  if (!grupo) return <p className="p-6">No encontré el grupo.</p>

  const periodo = datos?.periodos.find((p) => p.id === periodoId)
  const semanas = asistenciaSemanal(asistencias, ids, periodo?.inicio, periodo?.fin)
  const diasLista = semanas.reduce((a, s) => a + s.dias, 0)
  const asisGrupo = diasLista ? semanas.reduce((a, s) => a + s.pct * s.dias, 0) / diasLista : null
  const nombreDe = (id: number) => alumnos.find((a) => a.id === id)?.nombre ?? ''

  const encabezado = (
    <>
      <Regresar texto="Grupos" onClick={() => ir({ tipo: 'grupos' })} />
      <TituloPantalla detalle={`${grupo.nombre} · ${alumnos.length} alumnos`}>Estadísticas del grupo</TituloPantalla>
    </>
  )

  // ── Asistencia semanal (sirve aunque no haya calificaciones) ──
  const tarjetaAsistencia = (
    <Tarjeta titulo="Asistencia por semana">
      {semanas.length === 0 ? (
        <p className="text-sm text-slate-500">Aún no hay listas {periodo ? 'en este periodo' : ''}.</p>
      ) : (
        <>
          <Columnas
            etiqueta="Porcentaje de asistencia del grupo por semana"
            max={1}
            marcas={[0, 0.5, 0.8, 1].map((v) => ({ valor: v, texto: `${v * 100}` }))}
            linea={{ valor: 0.8, texto: '80 %' }}
            datos={semanas.map((s) => ({
              etiqueta: fechaCorta(s.lunes, false),
              valor: s.pct,
              texto: `${Math.round(s.pct * 100)}`,
              alerta: s.pct < 0.8,
              detalle: `Semana del ${fechaCorta(s.lunes)}: ${pct(s.pct)} de asistencia, ${s.faltas} falta(s) en ${s.dias} día(s) con lista`,
            }))}
          />
          <p className="mt-1 text-xs text-slate-500">Porcentaje (de 0 a 100) de asistencias contra registros. En rojo, las semanas abajo de 80 %.</p>
          <ComoTabla
            columnas={['Semana del', 'Asistencia', 'Faltas', 'Días con lista']}
            filas={semanas.map((s) => [fechaCorta(s.lunes), pct(s.pct), s.faltas, s.dias])}
          />
        </>
      )}
    </Tarjeta>
  )

  // ── Sin calificaciones configuradas: solo asistencia ──
  if (!datos || !resultados) {
    return (
      <section className="space-y-4">
        <div>{encabezado}</div>
        <Mensaje>
          Este grupo aún no tiene calificaciones configuradas, así que solo verás la asistencia.{' '}
          <button className="font-semibold underline" onClick={() => ir({ tipo: 'calif', grupoId, pestana: 'configurar' })}>
            Configurar calificaciones
          </button>
        </Mensaje>
        <div className="grid grid-cols-2 gap-2">
          <Dato titulo="Asistencia del grupo" valor={pct(asisGrupo)} nota={`${diasLista} días con lista`} tono={asisGrupo != null && asisGrupo < 0.8 ? 'alerta' : undefined} />
        </div>
        {tarjetaAsistencia}
      </section>
    )
  }

  const { cfg } = datos
  const res = resumen(lista, cfg, periodoId)
  const valores = lista.map((r) => valorDe(r, periodoId)).filter((v): v is number => v != null)
  const barras = distribucion(valores, cfg)
  const periodos = porPeriodo(lista, datos.periodos)
  const criterios = porCriterio(lista, datos.criterios, periodoId).filter((c) => c.criterio.peso > 0)
  const trabajos = entregas(datos.actividades, datos.notas, ids, periodoId)
  const bajos = masBajos(lista, 5, periodoId)
  const marcasEscala = (cfg.escala >= 100 ? [0, 25, 50, 75, 100] : [0, 2, 4, 6, 8, 10]).map((v) => ({ valor: v, texto: String(v) }))
  const max = Math.max(1, ...barras.map((b) => b.cuantos))
  const paso = max <= 5 ? 1 : max <= 12 ? 2 : 5

  return (
    <section className="space-y-4">
      <div>
        {encabezado}
        {datos.periodos.length > 0 && (
          <label className="flex items-center gap-2 text-sm print:hidden">
            Ver:
            <select
              className="rounded-lg border bg-white px-3 py-1.5"
              value={periodoId ?? ''}
              onChange={(e) => setPeriodoId(e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">Todo el curso</option>
              {[...datos.periodos]
                .sort((a, b) => a.orden - b.orden)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>

      {/* ── 1. Números grandes ── */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Dato titulo="Promedio del grupo" valor={res.promedio == null ? '—' : res.promedio.toFixed(cfg.escala >= 100 ? 0 : 1)} nota={`de ${res.conCalificacion} con calificación`} />
        <Dato titulo="Aprobados" valor={`${res.aprobados} de ${res.conCalificacion}`} nota={res.reprobados ? `${res.reprobados} reprobados` : 'Nadie reprobado'} tono={res.reprobados ? 'alerta' : undefined} />
        <Dato titulo="En riesgo" valor={String(res.riesgo)} nota={`aprueban por menos de ${cfg.margenRiesgo}`} />
        <Dato titulo="Asistencia" valor={pct(asisGrupo)} nota={`${diasLista} días con lista`} tono={asisGrupo != null && asisGrupo < 0.8 ? 'alerta' : undefined} />
      </div>
      {res.sinDatos > 0 && <p className="text-xs text-slate-500">{res.sinDatos} alumno(s) aún sin calificación {periodo ? 'en este periodo' : ''}: no cuentan en las gráficas.</p>}

      {/* ── 2. Distribución ── */}
      <Tarjeta titulo="¿Cuántos sacaron cada calificación?">
        {valores.length === 0 ? (
          <p className="text-sm text-slate-500">Aún no hay calificaciones.</p>
        ) : (
          <>
            <Columnas
              etiqueta="Número de alumnos por calificación"
              max={Math.ceil(max / paso) * paso}
              marcas={Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => ({ valor: i * paso, texto: String(i * paso) }))}
              datos={barras.map((b) => ({
                etiqueta: b.etiqueta,
                valor: b.cuantos,
                texto: String(b.cuantos),
                alerta: b.bajoMinimo,
                detalle: `${b.etiqueta}: ${b.cuantos} ${b.cuantos === 1 ? 'alumno' : 'alumnos'}${b.bajoMinimo ? ' (reprobatorio)' : ''}`,
              }))}
            />
            <Leyenda items={[{ nombre: 'Aprobatorio', color: TINTA }, { nombre: `Reprobatorio (menos de ${cfg.minimo})`, color: ROJO }]} />
            <ComoTabla columnas={['Calificación', 'Alumnos']} filas={barras.map((b) => [b.etiqueta, b.cuantos])} />
          </>
        )}
      </Tarjeta>

      {/* ── 3. Por periodo ── */}
      {periodos.length > 1 && (
        <Tarjeta titulo="Promedio del grupo por periodo">
          <Columnas
            etiqueta="Promedio del grupo en cada periodo"
            max={cfg.escala}
            marcas={marcasEscala}
            linea={{ valor: cfg.minimo, texto: `Mínimo ${cfg.minimo}` }}
            datos={periodos.map((p) => ({
              etiqueta: p.periodo.nombre,
              valor: p.promedio,
              texto: p.promedio == null ? '' : p.promedio.toFixed(1),
              alerta: p.promedio != null && p.promedio < cfg.minimo,
              detalle: `${p.periodo.nombre}: ${p.promedio == null ? 'sin calificaciones' : `promedio ${p.promedio.toFixed(2)} (${p.alumnos} alumnos)`}`,
            }))}
          />
          <ComoTabla
            columnas={['Periodo', 'Promedio', 'Alumnos con calificación']}
            filas={periodos.map((p) => [p.periodo.nombre, p.promedio == null ? '—' : p.promedio.toFixed(2), p.alumnos])}
          />
        </Tarjeta>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* ── 4. Criterios ── */}
        <Tarjeta titulo="Resultado por criterio">
          {criterios.every((c) => c.pct == null) ? (
            <p className="text-sm text-slate-500">Aún no hay datos.</p>
          ) : (
            <>
              <BarrasH
                filas={criterios.map((c) => ({
                  etiqueta: `${c.criterio.nombre} (${c.criterio.peso} %)`,
                  pct: c.pct,
                  texto: pct(c.pct),
                  alerta: c.pct != null && c.pct * cfg.escala < cfg.minimo,
                  detalle: `${c.criterio.nombre}: el grupo logra en promedio ${pct(c.pct)} de lo posible`,
                }))}
              />
              <p className="mt-2 text-xs text-slate-500">Qué tanto logra el grupo, en promedio, de cada criterio. Lo más bajo es donde conviene reforzar.</p>
            </>
          )}
        </Tarjeta>

        {/* ── Los que más necesitan apoyo ── */}
        <Tarjeta titulo="Necesitan más apoyo">
          {bajos.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay calificaciones.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {bajos.map((b) => (
                <li key={b.alumnoId} className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate">{nombreDe(b.alumnoId)}</span>
                  <span className={`rounded-full px-2 text-sm font-semibold ${b.valor < cfg.minimo ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'}`}>
                    {formatear(b.valor, cfg)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button className="mt-2 text-sm font-semibold text-blue-700" onClick={() => ir({ tipo: 'calif', grupoId, pestana: 'alertas' })}>
            Ver alertas del grupo
          </button>
        </Tarjeta>
      </div>

      {/* ── 5. Entregas ── */}
      <Tarjeta titulo="Entrega de trabajos">
        {trabajos.length === 0 ? (
          <p className="text-sm text-slate-500">No hay actividades {periodo ? 'en este periodo' : ''}.</p>
        ) : (
          <>
            <ul className="space-y-2.5">
              {trabajos.slice(-12).map((t) => (
                <BarraPartida
                  key={t.actividad.id}
                  etiqueta={t.actividad.nombre}
                  derecha={t.pct == null ? 'sin capturar' : `${t.entregaron} de ${t.entregaron + t.ne}`}
                  pedazos={[
                    { nombre: 'Entregaron', valor: t.entregaron, color: TINTA },
                    { nombre: 'No entregaron', valor: t.ne, color: ROJO },
                    { nombre: 'Sin capturar', valor: t.pendientes, color: GRIS },
                  ]}
                />
              ))}
            </ul>
            <Leyenda
              items={[
                { nombre: 'Entregaron', color: TINTA },
                { nombre: 'No entregaron (NE)', color: ROJO },
                { nombre: 'Sin capturar', color: GRIS },
              ]}
            />
            {trabajos.length > 12 && <p className="mt-1 text-xs text-slate-500">Se ven las 12 más recientes; la tabla trae todas.</p>}
            <ComoTabla
              columnas={['Actividad', 'Fecha', 'Entregaron', 'No entregaron', 'Exentos', 'Sin capturar']}
              filas={trabajos.map((t) => [t.actividad.nombre, t.actividad.fecha, t.entregaron, t.ne, t.ex, t.pendientes])}
            />
          </>
        )}
      </Tarjeta>

      {/* ── 6. Asistencia ── */}
      {tarjetaAsistencia}

      {/* ── 7. Comparar grupos ── */}
      {otros && otros.length > 1 && (
        <Tarjeta titulo="Comparar con tus otros grupos">
          <BarrasH
            filas={otros.map((g) => ({
              etiqueta: `${g.nombre}${g.id === grupoId ? ' (este)' : ''}`,
              pct: g.promedio == null ? null : g.promedio / 10,
              texto: g.promedio == null ? 'sin calificaciones' : g.promedio.toFixed(1),
              alerta: g.promedio != null && g.promedio < 6,
              detalle: `${g.nombre}: promedio ${g.promedio?.toFixed(2) ?? '—'}, asistencia ${pct(g.asistencia)}`,
            }))}
          />
          <p className="mt-2 text-xs text-slate-500">Promedio final de cada grupo (en escala de 10). Todo el curso.</p>
          <ComoTabla
            columnas={['Grupo', 'Alumnos', 'Promedio', 'Asistencia']}
            filas={otros.map((g) => [g.nombre, g.alumnos, g.promedio?.toFixed(2) ?? '—', pct(g.asistencia)])}
          />
        </Tarjeta>
      )}
    </section>
  )
}
