// ─────────────────────────────────────────────────────────────
// Inicio.tsx — Panel "Hoy" (etapa 21). Lo primero que ves al abrir
// la app: tus clases de hoy, a qué grupos te falta pasar lista,
// tus recordatorios y qué alumnos necesitan atención.
// Solo LEE datos: no guarda nada nuevo (salvo palomear un recordatorio).
// Etapa 26: "Faltaron hoy" y botones ✉️ para avisar a los papás.
// Etapa 33: respeta el calendario escolar (días sin clase).
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, esActivo, hoy, horaActual, type Recordatorio } from '../db'
import { useNube } from '../nube/sync'
import { ultimoRespaldo } from '../respaldo/datos'
import { diasDesde } from '../respaldo/formato'
import type { Pantalla } from '../App'
import {
  alertasPorGrupo,
  clasesDeHoy,
  faltasDeHoy,
  listasPendientes,
  proximaClase,
  resumenRecordatorios,
  saludo,
  sumarDias,
  type AlertasGrupo,
  type EstadoClase,
} from '../inicio/resumen'
import { datosDeClase, organizarDia, tituloDe } from '../planeaciones/calculo'
import { AlarmClock, CalendarRange, ClipboardList, Clock3, HardDriveDownload, Palmtree, TriangleAlert, UserX } from 'lucide-react'
import { useCalendario } from '../calendario/datos'
import { diaLibre, fechaLarga as diaConNombre, proximosLibres, rangoTexto, regresoAClases, resumenCiclo } from '../calendario/calculo'
import { PUNTO } from '../calendario/colores'

// Etapa 33: si cierras la sugerencia de cargar el calendario, no vuelve a salir
const NO_SUGERIR_CALENDARIO = 'edugrado-no-sugerir-calendario'

type Props = { ir: (p: Pantalla) => void }

// Reloj que avanza solo cada minuto (para "AHORA" y el saludo)
function useReloj() {
  const [ahora, setAhora] = useState(() => ({ fecha: hoy(), hora: horaActual(), dia: new Date().getDay() }))
  useEffect(() => {
    const t = setInterval(() => setAhora({ fecha: hoy(), hora: horaActual(), dia: new Date().getDay() }), 60_000)
    return () => clearInterval(t)
  }, [])
  return ahora
}

const etiqueta: Record<EstadoClase, { texto: string; clase: string } | null> = {
  ahora: { texto: 'Ahora', clase: 'bg-green-700 text-white' },
  siguiente: { texto: 'Sigue', clase: 'bg-blue-100 text-blue-800' },
  terminada: null,
  despues: null,
}

// Una tarjeta blanca con título (cada sección del panel)
// Etapa 31: con icono (en vez de emoji) y título con la tipografía de la marca
function Tarjeta({ titulo, icono, accion, children }: { titulo: string; icono?: React.ReactNode; accion?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl shadow p-4 md:p-5">
      <div className="flex items-center mb-3 gap-2">
        {icono && <span className="text-blue-600">{icono}</span>}
        <h3 className="font-semibold text-lg text-slate-900 flex-1">{titulo}</h3>
        {accion}
      </div>
      {children}
    </section>
  )
}

export default function Inicio({ ir }: Props) {
  const reloj = useReloj()
  // Etapa 27: sin cuenta en la nube, te recordamos descargar un respaldo cada 30 días
  const nube = useNube()
  const sinNube = nube.fase === 'sin-config' || nube.fase === 'sin-sesion'
  const [diasRespaldo] = useState(() => diasDesde(ultimoRespaldo(), Date.now()))

  const clases = useLiveQuery(() => db.clases.toArray())
  const calendario = useCalendario() // etapa 33
  const [sugerirCal, setSugerirCal] = useState(() => localStorage.getItem(NO_SUGERIR_CALENDARIO) !== '1')
  // Etapa 28: solo los grupos del ciclo actual (los archivados no salen aquí)
  const grupos = useLiveQuery(async () => (await db.grupos.orderBy('nombre').toArray()).filter(esActivo))
  const recordatorios = useLiveQuery(() => db.recordatorios.toArray())
  // Las asistencias de HOY (de todos los grupos)
  const asistHoy = useLiveQuery(() => db.asistencias.where('fecha').equals(reloj.fecha).toArray(), [reloj.fecha])
  // Etapa 26: para "Faltaron hoy": los alumnos y a quién ya avisaste hoy
  const alumnos = useLiveQuery(() => db.alumnos.toArray())
  const avisadosHoy = useLiveQuery(
    async () => new Set((await db.avisos.where('fecha').equals(reloj.fecha).toArray()).map((a) => a.alumnoId)),
    [reloj.fecha],
  )
  // Etapa 22: las planeaciones de hoy
  const planesHoy = useLiveQuery(() => db.planeaciones.where('fecha').equals(reloj.fecha).toArray(), [reloj.fecha])
  // Alertas de calificaciones de TODOS los grupos que ya configuraste
  const alertas = useLiveQuery(async () => {
    const lista: AlertasGrupo[] = []
    const configs = await db.configCalif.toArray()
    for (const cfg of configs) {
      const g = cfg.grupoId
      const [grupo, alumnos, periodos, criterios, actividades, notas, asistencias, participaciones] = await Promise.all([
        db.grupos.get(g),
        db.alumnos.where('grupoId').equals(g).toArray(),
        db.periodos.where('grupoId').equals(g).sortBy('orden'),
        db.criterios.where('grupoId').equals(g).sortBy('orden'),
        db.actividades.where('grupoId').equals(g).sortBy('fecha'),
        db.notas.where('grupoId').equals(g).toArray(),
        db.asistencias.where('grupoId').equals(g).toArray(),
        db.participaciones.where('grupoId').equals(g).toArray(),
      ])
      if (!grupo || grupo.archivado || alumnos.length === 0 || periodos.length === 0) continue
      const r = alertasPorGrupo(grupo, alumnos, {
        cfg, periodos, criterios, actividades, notas, asistencias, participaciones,
      })
      if (r) lista.push(r)
    }
    return lista.sort((a, b) => b.altas - a.altas || b.medias - a.medias)
  })

  if (!clases || !grupos || !recordatorios || !asistHoy || !alumnos || !avisadosHoy || !alertas || !planesHoy || !calendario)
    return <p className="p-6">⏳ Cargando…</p>
  // Ids de los grupos que ya tienen al menos una asistencia HOY
  const conLista = new Set(asistHoy.map((a) => a.grupoId))

  // Primera vez: aún no hay nada capturado
  if (grupos.length === 0 && clases.length === 0)
    return (
      <div className="bg-white rounded-xl shadow p-6 text-center space-y-3">
        <div className="text-4xl">👋</div>
        <h2 className="text-lg font-semibold">¡Bienvenido a EduGrado!</h2>
        <p className="text-slate-600">Aquí verás el resumen de tu día. Para empezar, crea tus grupos y tu horario.</p>
        <div className="flex flex-wrap gap-2 justify-center">
          <button className="bg-blue-600 text-white rounded-lg px-4 py-2" onClick={() => ir({ tipo: 'grupos' })}>
            👥 Crear un grupo
          </button>
          <button className="border rounded-lg px-4 py-2" onClick={() => ir({ tipo: 'agenda', pestana: 'horario' })}>
            🗓️ Armar mi horario
          </button>
        </div>
      </div>
    )

  // Etapa 33: ¿hoy es día sin clase? Entonces no hay "clases de hoy" ni listas pendientes.
  const libreHoy = diaLibre(reloj.fecha, calendario)
  const hoyClases = libreHoy ? [] : clasesDeHoy(clases, reloj.dia, reloj.hora, conLista)
  const pendientes = listasPendientes(hoyClases, grupos)
  const proxima = hoyClases.length === 0 ? proximaClase(clases, reloj.fecha, (f) => !!diaLibre(f, calendario)) : null
  const regreso = libreHoy ? regresoAClases(calendario, reloj.fecha) : null
  const vienen = proximosLibres(calendario, sumarDias(reloj.fecha, 1), 13) // de mañana a 2 semanas
  const ciclo = resumenCiclo(calendario, reloj.fecha)

  const recs = resumenRecordatorios(recordatorios, reloj.fecha)
  // Etapa 22: qué planeación le toca a cada clase de hoy (y las que no son de ninguna clase)
  const planesDia = organizarDia(clases, planesHoy, reloj.fecha)
  const planDeClase = new Map(planesDia.filas.map((f) => [f.clase.id, f.plan]))
  const volverHoy: Pantalla = { tipo: 'inicio' }
  const faltaron = faltasDeHoy(asistHoy, alumnos, grupos, avisadosHoy) // etapa 26
  const nombreGrupo = (id?: number) => grupos.find((g) => g.id === id)?.nombre
  const fechaLarga = new Date(reloj.fecha + 'T12:00').toLocaleDateString('es', {
    weekday: 'long', day: 'numeric', month: 'long',
  })

  // Una línea de recordatorio con su casilla para palomearlo
  const filaRec = (r: Recordatorio, mostrarFecha: boolean) => (
    <li key={r.id} className="flex items-center gap-3 py-1">
      <input
        type="checkbox"
        aria-label={`Hecho: ${r.texto}`}
        className="w-5 h-5 accent-green-600"
        checked={false}
        onChange={() => db.recordatorios.update(r.id, { hecho: 1 })}
      />
      <span className="flex-1">{r.texto}</span>
      <span className="text-xs text-slate-500 text-right">
        {mostrarFecha &&
          new Date(r.fecha + 'T12:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })}
        {mostrarFecha && r.hora && ' · '}
        {r.hora}
      </span>
    </li>
  )
  const totalRecs = recs.atrasados.length + recs.hoy.length + recs.proximos.length

  return (
    <div className="space-y-4">
      <div>
        <p className="text-slate-500 first-letter:uppercase">{fechaLarga}</p>
        <h2 className="text-3xl font-bold text-slate-900 md:text-4xl">{saludo(reloj.hora)}</h2>
      </div>

      {/* Etapa 33: hoy no hay clases (vacaciones, festivo, Consejo Técnico…) */}
      {libreHoy && (
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
          <Palmtree size={22} className="mt-0.5 shrink-0 text-emerald-700" />
          <div className="flex-1">
            <p className="font-semibold text-emerald-900">Hoy no hay clases: {libreHoy.nombre}</p>
            {regreso && <p className="text-sm text-emerald-800">Regresas a clases el {diaConNombre(regreso)}.</p>}
          </div>
          <button className="text-sm font-semibold text-emerald-800" onClick={() => ir({ tipo: 'agenda', pestana: 'calendario' })}>
            Calendario
          </button>
        </div>
      )}

      {/* Avisos rápidos arriba: lo urgente primero */}
      {pendientes.length > 0 && (
        <div className="bg-amber-50 ring-1 ring-amber-300 rounded-xl p-4">
          <p className="font-semibold text-amber-900 mb-2.5 flex items-center gap-2"><ClipboardList size={19} /> Te falta pasar lista hoy a:</p>
          <div className="flex flex-wrap gap-2">
            {pendientes.map((g) => (
              <button
                key={g.id}
                className="bg-green-700 hover:bg-green-800 text-white font-semibold rounded-lg px-3.5 py-1.5 text-sm"
                onClick={() => ir({ tipo: 'lista', grupoId: g.id })}
              >
                {g.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Etapa 26: quién faltó hoy, con un atajo para avisar a sus papás */}
      {faltaron.length > 0 && (
        <Tarjeta titulo="Faltaron hoy" icono={<UserX size={20} />}>
          <div className="space-y-3">
            {faltaron.map((f) => (
              <div key={f.grupo.id}>
                <p className="text-xs font-semibold text-slate-600 uppercase mb-1">{f.grupo.nombre}</p>
                <ul>
                  {f.alumnos.map(({ alumno, avisado }) => (
                    <li key={alumno.id} className="flex items-center gap-2 py-1">
                      <span className="flex-1">{alumno.nombre}</span>
                      {avisado && <span className="text-xs text-green-700">✓ avisado</span>}
                      <button
                        className={`text-xs rounded-lg px-2 py-1 ${avisado ? 'border' : 'bg-blue-600 text-white'}`}
                        onClick={() =>
                          ir({
                            tipo: 'avisos',
                            grupoId: f.grupo.id,
                            pestana: 'enviar',
                            alumnoId: alumno.id,
                            plantilla: 'faltas',
                            volver: volverHoy,
                          })
                        }
                      >
                        ✉️ Avisar
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Tarjeta>
      )}

      <Tarjeta
        titulo="Tus clases de hoy"
        icono={<Clock3 size={20} />}
        accion={
          <button className="text-sm text-blue-700" onClick={() => ir({ tipo: 'agenda', pestana: 'horario' })}>
            Ver horario
          </button>
        }
      >
        {clases.length === 0 ? (
          <p className="text-slate-500 text-sm">
            Aún no tienes horario.{' '}
            <button className="text-blue-700 underline" onClick={() => ir({ tipo: 'agenda', pestana: 'horario' })}>
              Agrega tus clases
            </button>{' '}
            y aquí verás cuál toca ahora.
          </p>
        ) : hoyClases.length === 0 ? (
          <p className="text-slate-500 text-sm">
            {libreHoy ? 'Hoy es día sin clase.' : 'Hoy no tienes clases.'}
            {proxima &&
              ` Tu próxima clase: ${proxima.diaNombre} a las ${proxima.clase.inicio}, ${proxima.clase.titulo}.`}
          </p>
        ) : (
          <ul className="space-y-2">
            {hoyClases.map(({ clase: c, estado, listaHecha }) => {
              const et = etiqueta[estado]
              return (
                <li
                  key={c.id}
                  className={`flex items-center gap-3 rounded-lg p-2 border-l-4 ${estado === 'terminada' ? 'opacity-50' : ''} ${estado === 'ahora' ? 'bg-green-50' : ''}`}
                  style={{ borderColor: c.color }}
                >
                  <span className="text-sm text-slate-500 w-12 shrink-0 leading-tight">
                    {c.inicio}
                    <br />
                    <span className="text-xs">{c.fin}</span>
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium flex items-center gap-2">
                      <span className="truncate">{c.titulo}</span>
                      {et && <span className={`shrink-0 text-xs rounded px-1.5 py-0.5 ${et.clase}`}>{et.texto}</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {[nombreGrupo(c.grupoId), c.aula && `Aula ${c.aula}`].filter(Boolean).join(' · ')}
                    </div>
                    {/* Etapa 22: su planeación (o un atajo para hacerla) */}
                    {planDeClase.get(c.id) ? (
                      <button
                        className="text-xs text-blue-700 truncate max-w-full text-left"
                        onClick={() => ir({ tipo: 'planeacion', id: planDeClase.get(c.id)!.id, volver: volverHoy })}
                      >
                        📝 {tituloDe(planDeClase.get(c.id)!)}
                        {planDeClase.get(c.id)!.impartida === 1 && ' ✓'}
                      </button>
                    ) : (
                      estado !== 'terminada' && (
                        <button
                          className="text-xs text-slate-500 hover:text-blue-700"
                          onClick={() =>
                            ir({ tipo: 'planeacion', base: { fecha: reloj.fecha, ...datosDeClase(c) }, volver: volverHoy })
                          }
                        >
                          ＋ Planear esta clase
                        </button>
                      )
                    )}
                  </div>
                  {c.grupoId != null &&
                    (listaHecha ? (
                      <span className="text-xs text-green-700 shrink-0">✓ Lista</span>
                    ) : (
                      <button
                        className="text-xs bg-green-700 text-white font-semibold rounded-lg px-2.5 py-1 shrink-0"
                        onClick={() => ir({ tipo: 'lista', grupoId: c.grupoId! })}
                      >
                        Pasar lista
                      </button>
                    ))}
                </li>
              )
            })}
          </ul>
        )}
        {/* Planeaciones de hoy que no son de ninguna clase del horario */}
        {planesDia.sueltas.length > 0 && (
          <div className="mt-3 pt-3 border-t">
            <p className="text-xs font-semibold text-slate-600 uppercase mb-1">Otras planeaciones de hoy</p>
            {planesDia.sueltas.map((p) => (
              <button
                key={p.id}
                className="block text-sm text-blue-700 text-left"
                onClick={() => ir({ tipo: 'planeacion', id: p.id, volver: volverHoy })}
              >
                📝 {[p.horaInicio, tituloDe(p), nombreGrupo(p.grupoId)].filter(Boolean).join(' · ')}
              </button>
            ))}
          </div>
        )}
      </Tarjeta>

      {/* Etapa 33: lo que viene en el calendario escolar */}
      {calendario.length > 0 && (vienen.length > 0 || ciclo) && (
        <Tarjeta
          titulo="Calendario escolar"
          icono={<CalendarRange size={20} />}
          accion={
            <button className="text-sm text-blue-700" onClick={() => ir({ tipo: 'agenda', pestana: 'calendario' })}>
              Ver calendario
            </button>
          }
        >
          {vienen.length === 0 ? (
            <p className="text-sm text-slate-500">Sin días de descanso en las próximas 2 semanas.</p>
          ) : (
            <ul className="space-y-1">
              {vienen.map((e) => (
                <li key={e.id} className="flex items-center gap-2.5 text-sm">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[e.tipo]}`} />
                  <span className="flex-1">{e.nombre}</span>
                  <span className="text-xs text-slate-500">{rangoTexto(e.inicio, e.fin)}</span>
                </li>
              ))}
            </ul>
          )}
          {ciclo && (
            <div className="mt-3 border-t border-slate-200 pt-3">
              <div className="mb-1 flex justify-between text-xs text-slate-600">
                <span>
                  Día {ciclo.dados} de {ciclo.total} del ciclo
                </span>
                <span>Faltan {ciclo.restantes}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-lapiz" style={{ width: `${ciclo.total ? (ciclo.dados / ciclo.total) * 100 : 0}%` }} />
              </div>
            </div>
          )}
        </Tarjeta>
      )}
      {calendario.length === 0 && sugerirCal && grupos.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-100 p-3 text-sm">
          <CalendarRange size={20} className="text-slate-500" />
          <span className="flex-1">¿Cargamos el calendario escolar de la SEP? Así sabremos tus vacaciones, festivos y Consejos Técnicos.</span>
          <button className="rounded-lg bg-white px-3 py-1.5 font-semibold ring-1 ring-slate-300" onClick={() => ir({ tipo: 'agenda', pestana: 'calendario' })}>
            Ver
          </button>
          <button
            aria-label="No volver a sugerir"
            className="px-1 text-lg leading-none text-slate-500"
            onClick={() => {
              localStorage.setItem(NO_SUGERIR_CALENDARIO, '1')
              setSugerirCal(false)
            }}
          >
            ×
          </button>
        </div>
      )}

      <Tarjeta
        titulo="Recordatorios"
        icono={<AlarmClock size={20} />}
        accion={
          <button className="text-sm text-blue-700" onClick={() => ir({ tipo: 'agenda', pestana: 'recordatorios' })}>
            Ver todos
          </button>
        }
      >
        {totalRecs === 0 ? (
          <p className="text-slate-500 text-sm">Nada pendiente para esta semana. ✨</p>
        ) : (
          <div className="space-y-3">
            {recs.atrasados.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-red-600 uppercase">Atrasados</p>
                <ul>{recs.atrasados.map((r) => filaRec(r, true))}</ul>
              </div>
            )}
            {recs.hoy.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-blue-700 uppercase">Hoy</p>
                <ul>{recs.hoy.map((r) => filaRec(r, false))}</ul>
              </div>
            )}
            {recs.proximos.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-600 uppercase">Próximos 7 días</p>
                <ul>{recs.proximos.map((r) => filaRec(r, true))}</ul>
              </div>
            )}
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo="Alumnos que necesitan atención" icono={<TriangleAlert size={20} />}>
        {alertas.length === 0 ? (
          <p className="text-slate-500 text-sm">
            Ningún alumno tiene alertas. 🎉 (Se revisan los grupos donde ya configuraste calificaciones.)
          </p>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => (
              <li key={a.grupo.id} className="flex items-stretch gap-2">
                <button
                  className={`flex-1 text-left rounded-lg p-3 border-l-4 bg-slate-50 ${a.altas > 0 ? 'border-red-500' : 'border-amber-400'}`}
                  onClick={() => ir({ tipo: 'calif', grupoId: a.grupo.id, pestana: 'alertas' })}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium flex-1">{a.grupo.nombre}</span>
                    {a.altas > 0 && (
                      <span className="text-xs rounded-full px-2 py-0.5 bg-red-100 text-red-800">{a.altas} urgente(s)</span>
                    )}
                    {a.medias > 0 && (
                      <span className="text-xs rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">{a.medias} en observación</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {a.nombres.join(', ')}
                    {a.altas + a.medias > a.nombres.length && ` y ${a.altas + a.medias - a.nombres.length} más`}
                  </div>
                </button>
                {/* Etapa 26: aviso de "calificaciones bajas" con los alumnos en riesgo ya marcados */}
                <button
                  className="shrink-0 text-xs border rounded-lg px-2 bg-white"
                  title="Avisar a los papás de los alumnos en riesgo"
                  onClick={() =>
                    ir({ tipo: 'avisos', grupoId: a.grupo.id, pestana: 'enviar', plantilla: 'calificaciones', volver: volverHoy })
                  }
                >
                  ✉️
                  <br />
                  Avisar
                </button>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      {/* Etapa 27: recordatorio de respaldo (solo si no tienes cuenta en la nube) */}
      {sinNube && grupos.length > 0 && (diasRespaldo == null || diasRespaldo >= 30) && (
        <div className="bg-slate-100 rounded-xl p-3 text-sm flex flex-wrap items-center gap-3">
          <HardDriveDownload size={20} className="text-slate-500" />
          <span className="flex-1">
            {diasRespaldo == null ? 'Aún no descargas un respaldo de tus datos.' : `Tu último respaldo fue hace ${diasRespaldo} días.`}{' '}
            Sin cuenta, tus datos solo viven en este aparato.
          </span>
          <button className="ring-1 ring-slate-300 bg-white font-semibold rounded-lg px-3 py-1.5" onClick={() => ir({ tipo: 'cuenta' })}>
            Respaldar
          </button>
        </div>
      )}
    </div>
  )
}
