// ─────────────────────────────────────────────────────────────
// Enviar.tsx — Preparar y mandar avisos, en 4 pasos:
//   1. Elegir la plantilla (faltas, calificaciones, junta…)
//   2. Revisar o cambiar el texto
//   3. Elegir a qué alumnos (la app sugiere a quiénes)
//   4. Mandar cada aviso por WhatsApp, correo o imprimirlos en PDF
// Cada aviso que sale se anota en el historial del alumno.
// ─────────────────────────────────────────────────────────────
import { useRef, useState } from 'react'
import { hoy, type MedioAviso } from '../../db'
import { leerEncabezado } from '../../reportes/encabezado'
import {
  enlaceCorreo,
  enlaceWhatsApp,
  esPersonal,
  esSugerido,
  faltaCompletar,
  rellenar,
  telefonoInternacional,
  valoresDe,
  correoValido,
  plantillaSugerida,
  type InfoAlumno,
} from '../../avisos/calculo'
import {
  borrarPlantilla,
  descargarAvisosPdf,
  guardarPlantilla,
  leerLada,
  paraTexto,
  registrarAvisos,
} from '../../avisos/datos'
import { VARIABLES, type Plantilla } from '../../avisos/plantillas'
import { fechaCorta } from '../../asistencia/calculo'
import type { DatosAvisos } from './Avisos'

// Etapa 26: "inicial" llega desde la ficha del alumno o el panel Hoy
type Inicial = { alumnoId?: number; plantilla?: string }
type Props = { av: DatosAvisos; irContactos: () => void; inicial?: Inicial }

// Con qué empieza la pantalla: nada elegido, o (etapa 26) la plantilla y
// el alumno con que llegaste. Sin plantilla, la app sugiere una.
function arranque(av: DatosAvisos, inicial?: Inicial) {
  const info = av.infos.find((i) => i.alumno.id === inicial?.alumnoId)
  const id = inicial?.plantilla ?? (info ? plantillaSugerida(info) : undefined)
  const plantilla = av.plantillas.find((p) => p.id === id) ?? null
  if (!plantilla) return null
  const elegidos = info
    ? [info.alumno.id] // solo ese alumno
    : plantilla.sugerir === 'todos'
      ? []
      : av.infos.filter((i) => esSugerido(i, plantilla.sugerir)).map((i) => i.alumno.id)
  return { plantilla, elegidos: new Set(elegidos), alumno: info?.alumno.nombre }
}

const ICONO_MEDIO: Record<MedioAviso, string> = { whatsapp: '🟢', correo: '📧', impreso: '🖨️', copiado: '📋' }

export default function Enviar({ av, irContactos, inicial }: Props) {
  const [inicio] = useState(() => arranque(av, inicial)) // se calcula una sola vez
  const [plantilla, setPlantilla] = useState<Plantilla | null>(inicio?.plantilla ?? null)
  const [asunto, setAsunto] = useState(inicio?.plantilla.asunto ?? '')
  const [texto, setTexto] = useState(inicio?.plantilla.texto ?? '')
  const [elegidos, setElegidos] = useState<Set<number>>(inicio?.elegidos ?? new Set())
  const [tutorDe, setTutorDe] = useState<Map<number, number>>(new Map()) // alumnoId → cuál tutor (0 o 1)
  const [editados, setEditados] = useState<Map<number, string>>(new Map()) // mensajes que cambiaste a mano
  const [editando, setEditando] = useState<number | null>(null)
  const [enviados, setEnviados] = useState<Map<number, MedioAviso[]>>(new Map()) // lo de esta sesión
  const cajaTexto = useRef<HTMLTextAreaElement>(null)

  const enc = leerEncabezado()
  const lada = leerLada()
  const general = { grupo: av.grupo?.nombre ?? '', docente: enc.docente, escuela: enc.escuela, hoy: hoy() }

  // Último aviso de cada alumno (el historial viene del más nuevo al más viejo)
  const ultimo = new Map<number, string>()
  for (const a of av.historial) if (!ultimo.has(a.alumnoId)) ultimo.set(a.alumnoId, a.fecha)

  function elegirPlantilla(p: Plantilla) {
    setPlantilla(p)
    setAsunto(p.asunto)
    setTexto(p.texto)
    setEditados(new Map())
    setEnviados(new Map())
    // Preseleccionamos a los alumnos que la app sugiere (en "todos", a nadie:
    // mejor que tú decidas)
    setElegidos(new Set(p.sugerir === 'todos' ? [] : av.infos.filter((i) => esSugerido(i, p.sugerir)).map((i) => i.alumno.id)))
  }

  // Inserta {clave} donde está el cursor dentro del texto
  function insertar(clave: string) {
    const caja = cajaTexto.current
    const hueco = `{${clave}}`
    if (!caja) return setTexto(texto + hueco)
    const { selectionStart: a, selectionEnd: b } = caja
    setTexto(texto.slice(0, a) + hueco + texto.slice(b))
    requestAnimationFrame(() => {
      caja.focus()
      caja.selectionStart = caja.selectionEnd = a + hueco.length
    })
  }

  function alternar(id: number) {
    const s = new Set(elegidos)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    setElegidos(s)
  }

  async function guardarComoPlantilla() {
    const nombre = prompt('Nombre de tu plantilla:', plantilla?.propia ? plantilla.nombre : '')
    if (!nombre?.trim()) return
    const id = await guardarPlantilla(nombre.trim(), asunto, texto)
    setPlantilla({ id: `propia-${id}`, nombre: nombre.trim(), icono: '⭐', asunto, texto, sugerir: 'todos', propia: id })
  }

  // ── El aviso ya listo de un alumno ──
  const tutorElegido = (i: InfoAlumno) => i.tutores[tutorDe.get(i.alumno.id) ?? 0]
  function avisoDe(i: InfoAlumno) {
    const tutor = tutorElegido(i)
    const valores = valoresDe(i, tutor, general)
    return {
      tutor,
      asunto: rellenar(asunto, valores),
      mensaje: editados.get(i.alumno.id) ?? rellenar(texto, valores),
    }
  }

  const seleccion = av.infos.filter((i) => elegidos.has(i.alumno.id))

  // Antes de mandar: ¿quedó algún [corchete] sin completar?
  function revisar(mensaje: string): boolean {
    const faltan = faltaCompletar(mensaje)
    return faltan.length === 0 || confirm(`Todavía dice ${faltan.join(', ')}.\n¿Enviar así de todos modos?`)
  }

  async function anotar(lista: InfoAlumno[], medio: MedioAviso) {
    await registrarAvisos(
      lista.map((i) => {
        const a = avisoDe(i)
        return {
          grupoId: i.alumno.grupoId,
          alumnoId: i.alumno.id,
          tipo: plantilla?.id ?? 'libre',
          asunto: a.asunto,
          texto: a.mensaje,
          medio,
          para: paraTexto(a.tutor),
        }
      }),
    )
    const m = new Map(enviados)
    for (const i of lista) m.set(i.alumno.id, [...(m.get(i.alumno.id) ?? []), medio])
    setEnviados(m)
  }

  async function imprimir(lista: InfoAlumno[]) {
    const avisos = lista.map((i) => {
      const a = avisoDe(i)
      return { alumno: i.alumno.nombre, para: paraTexto(a.tutor), asunto: a.asunto, texto: a.mensaje }
    })
    if (!revisar(avisos.map((a) => a.texto).join('\n'))) return
    try {
      await descargarAvisosPdf(avisos, general.grupo)
      await anotar(lista, 'impreso')
    } catch (e) {
      alert('No se pudo crear el PDF: ' + (e as Error).message)
    }
  }

  async function copiar(i: InfoAlumno) {
    const a = avisoDe(i)
    await navigator.clipboard.writeText(`${a.asunto}\n\n${a.mensaje}`)
    await anotar([i], 'copiado')
  }

  // Un solo correo con copia oculta (solo si el texto es igual para todos)
  const mismoParaTodos = texto !== '' && !esPersonal(asunto, texto)
  const correosGrupo = [
    ...new Set(seleccion.flatMap((i) => i.tutores.map((t) => t.correo.trim()).filter(correoValido))),
  ]

  const sinContacto = av.infos.filter((i) => i.tutores.length === 0).length

  return (
    <div className="space-y-5">
      {sinContacto > 0 && (
        <p className="text-sm bg-amber-50 border border-amber-200 rounded-lg p-2">
          {sinContacto} de {av.infos.length} alumnos no tienen datos del tutor.{' '}
          <button className="text-blue-600 underline" onClick={irContactos}>
            Agrégalos en 📇 Contactos
          </button>{' '}
          (sin teléfono, WhatsApp te deja elegir el contacto).
        </p>
      )}

      {/* Etapa 26: llegaste desde la ficha o el panel Hoy */}
      {inicio && (
        <p className="text-sm bg-blue-50 border border-blue-200 rounded-lg p-2">
          {inicio.alumno ? (
            <>
              Aviso preparado para <b>{inicio.alumno}</b> con la plantilla “{inicio.plantilla.nombre}”. Puedes cambiar
              de plantilla o agregar a más alumnos en el paso 3.
            </>
          ) : (
            <>
              Plantilla “{inicio.plantilla.nombre}” con los alumnos sugeridos ya marcados. Revisa la lista en el paso 3.
            </>
          )}
        </p>
      )}

      {/* ── 1. Plantilla ── */}
      <div>
        <h3 className="font-medium mb-2">1. ¿Qué quieres avisar?</h3>
        <div className="flex flex-wrap gap-2">
          {av.plantillas.map((p) => (
            <button
              key={p.id}
              className={`rounded-full border px-3 py-1 text-sm ${plantilla?.id === p.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'}`}
              onClick={() => elegirPlantilla(p)}
            >
              {p.icono} {p.nombre}
            </button>
          ))}
        </div>
      </div>

      {plantilla && (
        <>
          {/* ── 2. Texto ── */}
          <div className="bg-white rounded-xl shadow p-3 space-y-2">
            <h3 className="font-medium">2. Revisa el mensaje</h3>
            <label className="block text-sm">
              Asunto
              <input className="w-full border rounded-lg px-3 py-1.5 mt-1" value={asunto} onChange={(e) => setAsunto(e.target.value)} />
            </label>
            <textarea
              ref={cajaTexto}
              className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
              rows={9}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value)
                setEditados(new Map()) // si cambias la plantilla, se pierden los cambios a mano
              }}
            />
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-xs text-slate-500 mr-1">Insertar:</span>
              {VARIABLES.map((v) => (
                <button key={v.clave} title={v.ayuda} className="text-xs bg-slate-100 rounded px-1.5 py-0.5" onClick={() => insertar(v.clave)}>
                  {`{${v.clave}}`}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Lo que va entre {'{llaves}'} lo rellena la app con los datos de cada alumno. Lo que va entre [corchetes]
              lo completas tú.
            </p>
            {faltaCompletar(texto).length > 0 && (
              <p className="text-sm text-amber-700">✏️ Falta completar: {faltaCompletar(texto).join(', ')}</p>
            )}
            {!enc.docente && (
              <p className="text-xs text-slate-500">
                Tip: escribe tu nombre y el de la escuela en Calificaciones → 🧾 Boletas → "🏫 Datos de la escuela" para que
                aparezcan en la firma.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button className="text-sm border rounded-lg px-3 py-1" onClick={guardarComoPlantilla}>
                💾 Guardar como mi plantilla
              </button>
              {plantilla.propia != null && (
                <button
                  className="text-sm text-red-600"
                  onClick={async () => {
                    if (!confirm(`¿Borrar la plantilla "${plantilla.nombre}"?`)) return
                    await borrarPlantilla(plantilla.propia!)
                    setPlantilla(null)
                  }}
                >
                  Borrar plantilla
                </button>
              )}
            </div>
          </div>

          {/* ── 3. Alumnos ── */}
          <div className="bg-white rounded-xl shadow p-3">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h3 className="font-medium flex-1">3. ¿A quién? ({elegidos.size})</h3>
              {plantilla.sugerir !== 'todos' && (
                <button
                  className="text-sm border rounded-lg px-2 py-0.5"
                  onClick={() => setElegidos(new Set(av.infos.filter((i) => esSugerido(i, plantilla.sugerir)).map((i) => i.alumno.id)))}
                >
                  Sugeridos ({av.infos.filter((i) => esSugerido(i, plantilla.sugerir)).length})
                </button>
              )}
              <button className="text-sm border rounded-lg px-2 py-0.5" onClick={() => setElegidos(new Set(av.infos.map((i) => i.alumno.id)))}>
                Todos
              </button>
              <button className="text-sm border rounded-lg px-2 py-0.5" onClick={() => setElegidos(new Set())}>
                Ninguno
              </button>
            </div>
            {plantilla.sugerir === 'calificaciones' && !av.conCalif && (
              <p className="text-xs text-amber-700 mb-2">Este grupo no tiene calificaciones configuradas: no hay promedios.</p>
            )}
            <ul className="divide-y max-h-72 overflow-y-auto">
              {av.infos.map((i) => (
                <li key={i.alumno.id}>
                  <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                    <input type="checkbox" checked={elegidos.has(i.alumno.id)} onChange={() => alternar(i.alumno.id)} />
                    <span className="flex-1">{i.alumno.nombre}</span>
                    <Etiquetas i={i} />
                    {ultimo.has(i.alumno.id) && (
                      <span className="text-xs text-slate-400" title="Último aviso">
                        🕓 {fechaCorta(ultimo.get(i.alumno.id)!, false)}
                      </span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </div>

          {/* ── 4. Enviar ── */}
          {seleccion.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium flex-1">4. Envía cada aviso</h3>
                <button className="text-sm border rounded-lg px-3 py-1 bg-white" onClick={() => imprimir(seleccion)}>
                  🖨️ PDF para imprimir ({seleccion.length})
                </button>
                {mismoParaTodos && correosGrupo.length > 1 && (
                  <a
                    className="text-sm border rounded-lg px-3 py-1 bg-white"
                    href={enlaceCorreo([], asunto, rellenar(texto, valoresDe(seleccion[0], undefined, general)), correosGrupo)}
                    onClick={(e) => {
                      if (!revisar(texto)) return e.preventDefault()
                      anotar(seleccion.filter((i) => i.tutores.some((t) => correoValido(t.correo))), 'correo')
                    }}
                  >
                    📧 Un correo a todos ({correosGrupo.length}, copia oculta)
                  </a>
                )}
              </div>
              <p className="text-xs text-slate-500">
                WhatsApp y el correo se abren con el mensaje ya escrito: solo revisa y presiona "Enviar" ahí. Cada botón que
                usas queda anotado en el 🕓 Historial.
              </p>

              {seleccion.map((i) => {
                const a = avisoDe(i)
                const id = i.alumno.id
                const tel = a.tutor ? telefonoInternacional(a.tutor.telefono, lada) : ''
                const correo = a.tutor && correoValido(a.tutor.correo) ? a.tutor.correo.trim() : ''
                const hechos = enviados.get(id) ?? []
                return (
                  <article key={id} className={`bg-white rounded-xl shadow p-3 ${hechos.length ? 'ring-2 ring-green-300' : ''}`}>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="font-medium flex-1">{i.alumno.nombre}</span>
                      {hechos.length > 0 && <span className="text-xs text-green-700">✓ {hechos.map((m) => ICONO_MEDIO[m]).join(' ')}</span>}
                      {i.tutores.length > 1 ? (
                        <select
                          className="text-sm border rounded px-1"
                          value={tutorDe.get(id) ?? 0}
                          onChange={(e) => setTutorDe(new Map(tutorDe).set(id, Number(e.target.value)))}
                        >
                          {i.tutores.map((t, n) => (
                            <option key={n} value={n}>
                              Para: {paraTexto(t)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-sm text-slate-500">Para: {a.tutor ? paraTexto(a.tutor) : 'sin contacto'}</span>
                      )}
                    </div>

                    {editando === id ? (
                      <textarea
                        className="w-full border rounded-lg p-2 text-sm"
                        rows={8}
                        value={a.mensaje}
                        onChange={(e) => setEditados(new Map(editados).set(id, e.target.value))}
                      />
                    ) : (
                      <p className="text-sm whitespace-pre-wrap bg-slate-50 rounded-lg p-2">
                        <span className="font-semibold">{a.asunto}</span>
                        {'\n\n'}
                        {a.mensaje}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 mt-2">
                      <a
                        className="text-sm bg-green-600 text-white rounded-lg px-3 py-1"
                        href={enlaceWhatsApp(tel, `*${a.asunto}*\n\n${a.mensaje}`, lada)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={tel ? `+${tel}` : 'Sin teléfono: WhatsApp te deja elegir el contacto'}
                        onClick={(e) => {
                          if (!revisar(a.mensaje)) return e.preventDefault()
                          anotar([i], 'whatsapp')
                        }}
                      >
                        WhatsApp{!tel && ' (elegir contacto)'}
                      </a>
                      {correo && (
                        <a
                          className="text-sm bg-blue-600 text-white rounded-lg px-3 py-1"
                          href={enlaceCorreo([correo], a.asunto, a.mensaje)}
                          onClick={(e) => {
                            if (!revisar(a.mensaje)) return e.preventDefault()
                            anotar([i], 'correo')
                          }}
                        >
                          📧 Correo
                        </a>
                      )}
                      <button className="text-sm border rounded-lg px-3 py-1" onClick={() => copiar(i)}>
                        📋 Copiar
                      </button>
                      <button className="text-sm border rounded-lg px-3 py-1" onClick={() => imprimir([i])}>
                        🖨️ PDF
                      </button>
                      <button className="text-sm text-blue-600 ml-auto" onClick={() => setEditando(editando === id ? null : id)}>
                        {editando === id ? 'Listo' : '✏️ Cambiar solo este'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// Datos rápidos de cada alumno para decidir a quién avisar
function Etiquetas({ i }: { i: InfoAlumno }) {
  const chip = 'text-xs rounded-full px-2 py-0.5'
  return (
    <span className="flex flex-wrap gap-1 justify-end">
      {i.faltas > 0 && <span className={`${chip} ${i.faltas >= 3 ? 'bg-red-100 text-red-800' : 'bg-slate-100'}`}>{i.faltas} F</span>}
      {i.promedio != null && (
        <span
          className={`${chip} ${i.estado === 'reprobado' ? 'bg-red-100 text-red-800' : i.estado === 'riesgo' ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}
        >
          {i.promedio}
        </span>
      )}
      {i.pendientes.length > 0 && <span className={`${chip} bg-amber-100 text-amber-800`}>{i.pendientes.length} NE</span>}
      {i.tutores.length === 0 && <span className={`${chip} bg-slate-100 text-slate-500`}>sin contacto</span>}
    </span>
  )
}
