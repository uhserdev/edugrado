// ─────────────────────────────────────────────────────────────
// avisos/calculo.ts — Las "cuentas" de los avisos. Funciones PURAS:
// no tocan la base de datos ni la pantalla, solo reciben datos y
// devuelven un resultado. Por eso son fáciles de probar.
// ─────────────────────────────────────────────────────────────
import type { Alumno, Asistencia, Contacto, EntradaDiario, Tutor } from '../db'
import { masNuevaPrimero, textoParaAviso } from '../diario/calculo'
import { contar } from '../asistencia/calculo'
import { alertasDe, estadoDe, formatear, type DatosGrupo, type ResultadoAlumno } from '../calificaciones/calculo'
import { VARIABLES_DE_ALUMNO, type Sugerencia } from './plantillas'

// ── 1. Rellenar los huecos {asi} ─────────────────────────────

// Cambia cada {clave} por su valor. Si no conocemos la clave, se queda igual.
export function rellenar(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{(\w+)\}/g, (hueco, clave: string) => valores[clave] ?? hueco)
}

// Los [corchetes] que quedaron sin completar, ej. ["[día y hora]"]
export function faltaCompletar(texto: string): string[] {
  return [...new Set(texto.match(/\[[^\]\n]{1,60}\]/g) ?? [])]
}

// ¿El texto cambia de alumno en alumno?
export function esPersonal(...textos: string[]): boolean {
  return textos.some((t) => VARIABLES_DE_ALUMNO.some((v) => t.includes(`{${v}}`)))
}

// ── 2. Lo que sabemos de cada alumno ─────────────────────────

export interface InfoAlumno {
  alumno: Alumno
  tutores: Tutor[]
  faltas: number
  retardos: number
  fechasFaltas: string[] // las más recientes primero
  promedio: string | null // ya formateado ("7.5"), o null si no hay calificaciones
  estado: 'reprobado' | 'riesgo' | 'bien' | null
  destacado: boolean // promedio de 9 o más (o 90 en escala de 100)
  pendientes: string[] // nombres de trabajos con NE
  alertas: string[] // las mismas alertas de la pestaña 🚨 Alertas
  diario: EntradaDiario[] // etapa 29: sus anotaciones, las más nuevas primero
  conductaReciente: boolean // etapa 29: anotación de conducta en las últimas 2 semanas
}

export function infoAlumno(
  alumno: Alumno,
  contacto: Contacto | undefined,
  asistencias: Asistencia[], // solo las de este alumno
  datos: DatosGrupo | null, // calificaciones del grupo (null si no están configuradas)
  resultado: ResultadoAlumno | undefined,
  diario: EntradaDiario[] = [], // etapa 29: solo las de este alumno
  hoy = '', // "2026-12-21", para saber qué es "reciente"
): InfoAlumno {
  const c = contar(asistencias)
  const fechasFaltas = asistencias
    .filter((a) => a.estado === 'ausente')
    .map((a) => a.fecha)
    .sort()
    .reverse()

  let promedio: string | null = null
  let estado: InfoAlumno['estado'] = null
  let destacado = false
  let pendientes: string[] = []
  let alertas: string[] = []
  if (datos && resultado) {
    const v = resultado.final.valor
    if (v != null) {
      promedio = formatear(v, datos.cfg)
      estado = estadoDe(v, datos.cfg)
      destacado = v >= datos.cfg.escala * 0.9
    }
    // Trabajos marcados NE ("no entregó"), del más reciente al más viejo
    const ne = new Set(datos.notas.filter((n) => n.alumnoId === alumno.id && n.marca === 'NE').map((n) => n.actividadId))
    pendientes = datos.actividades
      .filter((a) => ne.has(a.id))
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .map((a) => a.nombre)
    alertas = alertasDe(resultado, datos.periodos, datos.cfg).map((a) => a.texto)
  }

  return {
    alumno,
    tutores: (contacto?.tutores ?? []).filter((t) => t.nombre || t.telefono || t.correo),
    faltas: c.faltas,
    retardos: c.retardos,
    fechasFaltas,
    promedio,
    estado,
    destacado,
    pendientes,
    alertas,
    diario: [...diario].sort(masNuevaPrimero),
    conductaReciente: !!hoy && diario.some((e) => e.tipo === 'conducta' && e.fecha >= hace14(hoy) && e.fecha <= hoy),
  }
}

// La fecha de hace 14 días ("2026-12-21" → "2026-12-07")
function hace14(f: string): string {
  const d = new Date(f + 'T12:00')
  d.setDate(d.getDate() - 14)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ¿A quién sugiere la app mandarle este tipo de aviso?
export function esSugerido(i: InfoAlumno, s: Sugerencia, minFaltas = 3): boolean {
  switch (s) {
    case 'faltas':
      return i.faltas >= minFaltas
    case 'calificaciones':
      return i.estado === 'reprobado' || i.estado === 'riesgo'
    case 'tareas':
      return i.pendientes.length > 0
    case 'destacados':
      return i.destacado
    case 'diario':
      return i.conductaReciente
    case 'todos':
      return true
  }
}

// Etapa 26: si abres los avisos desde la ficha de UN alumno, ¿qué
// plantilla le conviene? Lo más urgente primero.
export function plantillaSugerida(i: InfoAlumno): string {
  if (esSugerido(i, 'faltas')) return 'faltas'
  if (esSugerido(i, 'calificaciones')) return 'calificaciones'
  if (esSugerido(i, 'tareas')) return 'tareas'
  if (esSugerido(i, 'diario')) return 'seguimiento' // etapa 29
  if (esSugerido(i, 'destacados')) return 'felicitacion'
  return 'general'
}

// ── 3. Los valores de los huecos para UN alumno ──────────────

// "2026-12-14" → "lunes 14 de diciembre"
export function fechaBonita(f: string, conAnio = false): string {
  return new Date(f + 'T12:00').toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(conAnio ? { year: 'numeric' } : {}),
  })
}

// "2026-12-14" → "14 de diciembre"
export const diaYMes = (f: string) => new Date(f + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })

// Varias fechas (ya ordenadas) agrupadas por mes:
// ["2026-11-28", "2026-12-01", "2026-12-03"] → "28 de noviembre, 1 y 3 de diciembre"
export function fechasEnTexto(fechas: string[]): string {
  const grupos: string[][] = [] // días de un mismo mes juntos
  let mesAnterior = ''
  for (const f of fechas) {
    const mes = f.slice(0, 7)
    if (mes !== mesAnterior) grupos.push([])
    grupos.at(-1)!.push(f)
    mesAnterior = mes
  }
  const partes = grupos.map((g) => {
    const dias = g.map((f) => String(Number(f.slice(8))))
    const mes = diaYMes(g[0]).replace(/^\d+ /, '') // "de diciembre"
    return { dias, mes }
  })
  const textos = partes.map((p) => `${enLista(p.dias)} ${p.mes}`)
  // "…y 15 de diciembre" solo si el último mes tiene un día (si no, ya lleva su propia "y")
  if (textos.length > 1 && partes.at(-1)!.dias.length === 1) return `${textos.slice(0, -1).join(', ')} y ${textos.at(-1)}`
  return textos.join(', ')
}

// Une una lista en español: "a", "a y b", "a, b y c"
export function enLista(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`
}

// "Laura Pérez (Mamá)"
export function nombreTutor(t: Tutor | undefined): string {
  if (!t) return ''
  return t.parentesco && t.nombre ? `${t.nombre} (${t.parentesco})` : t.nombre || t.parentesco
}

export function valoresDe(
  i: InfoAlumno,
  tutor: Tutor | undefined,
  general: { grupo: string; docente: string; escuela: string; hoy: string },
): Record<string, string> {
  return {
    tutor: tutor?.nombre || 'padre, madre o tutor',
    alumno: i.alumno.nombre,
    nombre: i.alumno.nombre.split(' ')[0],
    grupo: general.grupo,
    faltas: String(i.faltas),
    // Las 5 más recientes, en orden de calendario: "9, 10 y 14 de diciembre"
    fechasFaltas: i.fechasFaltas.length ? fechasEnTexto(i.fechasFaltas.slice(0, 5).reverse()) : 'ninguna',
    retardos: String(i.retardos),
    promedio: i.promedio ?? 'sin calificaciones aún',
    pendientes: i.pendientes.length ? enLista(i.pendientes.slice(0, 8)) : 'ninguno',
    diario: i.diario.length ? textoParaAviso(i.diario) : '[no hay anotaciones en su diario]',
    fecha: fechaBonita(general.hoy, true),
    docente: general.docente || '[tu nombre]',
    escuela: general.escuela,
  }
}

// ── 4. Enlaces de WhatsApp y correo ──────────────────────────

// Deja solo los dígitos y agrega la clave del país si hace falta.
// "55 1234-5678" → "525512345678" (México = 52). Devuelve "" si no sirve.
export function telefonoInternacional(tel: string, lada = '52'): string {
  const masInicial = tel.trim().startsWith('+')
  let d = tel.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2) // "00 52 55…" → "52 55…"
  else if (!masInicial && d.length === 10) d = lada + d // número nacional de 10 dígitos
  return d.length >= 11 && d.length <= 15 ? d : ''
}

// Abre WhatsApp con el mensaje escrito (tú solo presionas "Enviar").
// Sin teléfono, WhatsApp deja elegir el contacto.
export function enlaceWhatsApp(telefono: string, mensaje: string, lada?: string): string {
  const num = telefonoInternacional(telefono, lada)
  return `https://wa.me/${num}?text=${encodeURIComponent(mensaje)}`
}

// Abre la app de correo con el asunto y el texto ya escritos.
// "cco" = copia oculta: nadie ve los correos de los demás.
export function enlaceCorreo(para: string[], asunto: string, cuerpo: string, cco: string[] = []): string {
  const partes = [`subject=${encodeURIComponent(asunto)}`, `body=${encodeURIComponent(cuerpo)}`]
  if (cco.length) partes.unshift(`bcc=${cco.map(encodeURIComponent).join(',')}`)
  return `mailto:${para.map(encodeURIComponent).join(',')}?${partes.join('&')}`
}

export const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim())

// ── 5. Pegar contactos desde Excel ───────────────────────────

// Quita acentos, mayúsculas y espacios de más para comparar nombres
export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export interface FilaImportada {
  alumno: Alumno
  tutor: Tutor
}

// Cada renglón: alumno · tutor · parentesco · teléfono · correo
// (separados por tabulador, que es lo que copia Excel, o por ";").
// El parentesco es opcional: si la 3a columna parece teléfono, se salta.
export function leerPegado(texto: string, alumnos: Alumno[]): { filas: FilaImportada[]; sinAlumno: string[] } {
  const porNombre = new Map(alumnos.map((a) => [normalizar(a.nombre), a]))
  const filas: FilaImportada[] = []
  const sinAlumno: string[] = []
  for (const renglon of texto.split(/\r?\n/)) {
    if (!renglon.trim()) continue
    const cols = renglon.split(renglon.includes('\t') ? '\t' : ';').map((c) => c.trim())
    const alumno = porNombre.get(normalizar(cols[0]))
    if (!alumno) {
      // La fila de títulos ("Alumno", "Nombre"…) no cuenta como error
      if (!/^(alumno|nombre)/i.test(cols[0])) sinAlumno.push(cols[0])
      continue
    }
    const resto = cols.slice(1)
    const correo = resto.find((c) => correoValido(c)) ?? ''
    const telefono = resto.find((c) => c !== correo && /\d{7,}/.test(c.replace(/[\s()-]/g, ''))) ?? ''
    const textos = resto.filter((c) => c && c !== correo && c !== telefono)
    filas.push({ alumno, tutor: { nombre: textos[0] ?? '', parentesco: textos[1] ?? '', telefono, correo } })
  }
  return { filas, sinAlumno }
}
