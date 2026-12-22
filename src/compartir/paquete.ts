// ─────────────────────────────────────────────────────────────
// compartir/paquete.ts — El "paquete" para compartir con otros
// docentes (etapa 25): rúbricas, plantillas de avisos y planeaciones.
// Etapa 34: también el calendario escolar (los días sin clase), para
// que una sola persona lo capture y toda la escuela lo reciba.
//
// Un paquete es un objeto JSON sencillo. Viaja de dos formas:
//   • Como ARCHIVO .json (por WhatsApp, correo, USB…)
//   • Como CÓDIGO de texto "EDUGRADO1.xxxx" (para pegar en un chat)
//
// Aquí todo es PURO (no toca la base de datos ni la pantalla), así
// que se puede probar fácil. Lo más importante: leerPaquete() NO
// confía en lo que llega. Un archivo puede venir dañado, de otra
// versión o hecho a propósito para romper algo; por eso revisamos
// cada campo, recortamos textos largos y descartamos lo raro.
// ─────────────────────────────────────────────────────────────
import type { EventoCalendario, NivelRubrica, Planeacion, PlantillaAviso, Rubrica, TipoCalendario } from '../db'
import { NOMBRE_TIPO, mismoEvento, validarEvento } from '../calendario/calculo'
import { nuevoId } from '../rubricas/calculo'

// Súbelo si algún día cambia la forma del paquete.
// Etapa 34: formato 2 = puede traer calendario. Un paquete SIN calendario
// se sigue marcando como 1, así lo abren también las apps sin actualizar.
export const FORMATO = 2
const PREFIJO = 'EDUGRADO1.' // así empieza el código de texto

// ── Qué lleva el paquete ─────────────────────────────────────
// Solo el CONTENIDO: nada de ids, grupos, alumnos ni calificaciones.

export type RubricaCompartida = Pick<Rubrica, 'nombre' | 'descripcion' | 'niveles' | 'criterios'>
export type PlantillaCompartida = Pick<PlantillaAviso, 'nombre' | 'asunto' | 'texto'>

// De una planeación no viajan la fecha, el grupo, la clase ni tus
// observaciones. Sí viaja el DÍA de la semana (0 = lunes … 5 = sábado),
// para que quien la reciba pueda pegar una semana completa.
export const CAMPOS_PLAN = [
  'materia',
  'tema',
  'aprendizaje',
  'proposito',
  'actInicio',
  'actDesarrollo',
  'actCierre',
  'materiales',
  'evaluacion',
  'tarea',
] as const
type CampoPlan = (typeof CAMPOS_PLAN)[number]
export type PlanCompartido = Pick<Planeacion, CampoPlan | 'horaInicio' | 'horaFin'> & { dia: number }

// Etapa 34: un día (o varios) del calendario escolar. Viaja tal cual,
// sin id: quien lo recibe le pone el suyo.
export type EventoCompartido = Omit<EventoCalendario, 'id'>

export interface Paquete {
  app: 'EduGrado'
  formato: number
  creado: string // "2026-12-21"
  de: string // nombre de quien lo comparte (opcional, puede ir vacío)
  rubricas: RubricaCompartida[]
  plantillas: PlantillaCompartida[]
  planeaciones: PlanCompartido[]
  calendario: EventoCompartido[] // etapa 34 (vacío si no se comparte)
}

// Las "partes" de un paquete (lo que se puede contar). El calendario es
// opcional para que el código viejo que no lo usa siga funcionando.
export type Partes = Pick<Paquete, 'rubricas' | 'plantillas' | 'planeaciones'> & { calendario?: EventoCompartido[] }

// ── Armar un paquete (al ENVIAR) ─────────────────────────────

export function rubricaACompartir(r: Rubrica): RubricaCompartida {
  return { nombre: r.nombre, descripcion: r.descripcion, niveles: r.niveles, criterios: r.criterios }
}

export function plantillaACompartir(p: PlantillaAviso): PlantillaCompartida {
  return { nombre: p.nombre, asunto: p.asunto, texto: p.texto }
}

export function planACompartir(p: Planeacion, lunes: string): PlanCompartido {
  const dia = Math.round((Date.parse(p.fecha + 'T12:00') - Date.parse(lunes + 'T12:00')) / 86_400_000)
  const salida = { dia: Math.min(5, Math.max(0, dia)) } as PlanCompartido
  for (const c of CAMPOS_PLAN) salida[c] = p[c]
  if (p.horaInicio) salida.horaInicio = p.horaInicio
  if (p.horaFin) salida.horaFin = p.horaFin
  return salida
}

// Etapa 34: del calendario se comparte todo menos el id
export function eventoACompartir(e: EventoCalendario): EventoCompartido {
  const salida: EventoCompartido = { tipo: e.tipo, nombre: e.nombre, inicio: e.inicio, fin: e.fin }
  if (e.sep === 1) salida.sep = 1
  return salida
}

export function crearPaquete(partes: Partes, de: string, creado: string): Paquete {
  const calendario = partes.calendario ?? []
  return {
    app: 'EduGrado',
    formato: calendario.length ? FORMATO : 1,
    creado,
    de: de.trim(),
    ...partes,
    calendario,
  }
}

export function totalDe(p: Partes): number {
  return p.rubricas.length + p.plantillas.length + p.planeaciones.length + (p.calendario?.length ?? 0)
}

// "2 rúbricas, 1 plantilla" (para nombres de archivo y mensajes)
export function resumenPaquete(p: Partes): string {
  const partes: string[] = []
  const n = (cuantos: number, uno: string, varios: string) => {
    if (cuantos > 0) partes.push(`${cuantos} ${cuantos === 1 ? uno : varios}`)
  }
  n(p.rubricas.length, 'rúbrica', 'rúbricas')
  n(p.plantillas.length, 'plantilla', 'plantillas')
  n(p.planeaciones.length, 'planeación', 'planeaciones')
  n(p.calendario?.length ?? 0, 'fecha del calendario', 'fechas del calendario')
  return partes.join(', ') || 'vacío'
}

// ── Leer un paquete (al RECIBIR) ─────────────────────────────

// Límites para que un archivo enorme o malicioso no llene la app
const MAX = { rubricas: 50, plantillas: 50, planeaciones: 60, calendario: 300, niveles: 10, criterios: 30 }
const LARGO = { nombre: 120, corto: 300, texto: 5000 }

// Texto seguro: si no es texto, queda vacío; si es muy largo, se recorta
function texto(v: unknown, largo: number): string {
  return typeof v === 'string' ? v.slice(0, largo) : ''
}

function numero(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null
}

function lista(v: unknown, max: number): unknown[] {
  return Array.isArray(v) ? v.slice(0, max) : []
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const hora = (v: unknown) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : undefined)

// Una rúbrica que llega de fuera. Le damos ids NUEVOS a niveles y
// criterios (los de fuera podrían repetirse o ser raros) y
// reacomodamos las descripciones con esos ids nuevos.
function leerRubrica(v: unknown): RubricaCompartida | null {
  if (!esObjeto(v)) return null
  const nombre = texto(v.nombre, LARGO.nombre).trim()
  const mapa = new Map<string, string>() // id viejo → id nuevo
  const niveles: NivelRubrica[] = []
  for (const n of lista(v.niveles, MAX.niveles)) {
    if (!esObjeto(n)) continue
    const puntos = numero(n.puntos, 0, 1000)
    if (puntos == null) continue
    const id = nuevoId()
    if (typeof n.id === 'string') mapa.set(n.id, id)
    niveles.push({ id, nombre: texto(n.nombre, LARGO.nombre), puntos })
  }
  const criterios = lista(v.criterios, MAX.criterios)
    .filter(esObjeto)
    .map((c) => {
      const descripciones: Record<string, string> = {}
      const viejas = esObjeto(c.descripciones) ? c.descripciones : {}
      for (const [viejo, nuevo] of mapa) descripciones[nuevo] = texto(viejas[viejo], LARGO.texto)
      return { id: nuevoId(), nombre: texto(c.nombre, LARGO.nombre), peso: numero(c.peso, 0, 100) ?? 0, descripciones }
    })
  if (!nombre || niveles.length < 2 || criterios.length < 1) return null
  return { nombre, descripcion: texto(v.descripcion, LARGO.texto), niveles, criterios }
}

function leerPlantilla(v: unknown): PlantillaCompartida | null {
  if (!esObjeto(v)) return null
  const p = { nombre: texto(v.nombre, LARGO.nombre).trim(), asunto: texto(v.asunto, LARGO.corto), texto: texto(v.texto, LARGO.texto) }
  return p.nombre && p.texto.trim() ? p : null
}

function leerPlan(v: unknown): PlanCompartido | null {
  if (!esObjeto(v)) return null
  const p = { dia: Math.round(numero(v.dia, 0, 5) ?? 0) } as PlanCompartido
  for (const c of CAMPOS_PLAN) p[c] = texto(v[c], c === 'materia' || c === 'tema' ? LARGO.corto : LARGO.texto)
  const inicio = hora(v.horaInicio)
  const fin = hora(v.horaFin)
  if (inicio) p.horaInicio = inicio
  if (fin) p.horaFin = fin
  return p.tema.trim() || p.materia.trim() ? p : null
}

// Etapa 34: un día del calendario que llega de fuera. Revisamos que el
// tipo exista y que las fechas tengan sentido (con la misma regla que
// usa el formulario del calendario).
const TIPOS_CALENDARIO = Object.keys(NOMBRE_TIPO) as TipoCalendario[]
function leerEvento(v: unknown): EventoCompartido | null {
  if (!esObjeto(v)) return null
  const tipo = TIPOS_CALENDARIO.find((t) => t === v.tipo)
  if (!tipo) return null
  const e: EventoCompartido = {
    tipo,
    nombre: texto(v.nombre, LARGO.nombre).trim(),
    inicio: texto(v.inicio, 10),
    fin: texto(v.fin, 10),
  }
  if (v.sep === 1) e.sep = 1
  return validarEvento(e) ? null : e
}

export type Lectura = { ok: true; paquete: Paquete; descartados: number } | { ok: false; error: string }

// Recibe lo que sea (el JSON ya convertido a objeto) y devuelve un
// paquete limpio, o un mensaje de error en español.
export function leerPaquete(v: unknown): Lectura {
  if (!esObjeto(v) || v.app !== 'EduGrado') {
    return { ok: false, error: 'Esto no parece un paquete de EduGrado.' }
  }
  const formato = numero(v.formato, 0, 1e6) ?? 0
  if (formato > FORMATO) {
    return { ok: false, error: 'El paquete viene de una versión más nueva de EduGrado. Actualiza tu app y vuelve a intentar.' }
  }
  let descartados = 0
  // Lee cada elemento; lo que no sirve se cuenta como "descartado"
  function todos<T>(crudo: unknown, max: number, leer: (x: unknown) => T | null): T[] {
    const salida: T[] = []
    const arr = Array.isArray(crudo) ? crudo : []
    descartados += Math.max(0, arr.length - max)
    for (const x of arr.slice(0, max)) {
      const r = leer(x)
      if (r) salida.push(r)
      else descartados++
    }
    return salida
  }
  const paquete: Paquete = {
    app: 'EduGrado',
    formato,
    creado: /^\d{4}-\d{2}-\d{2}$/.test(String(v.creado)) ? String(v.creado) : '',
    de: texto(v.de, LARGO.nombre).trim(),
    rubricas: todos(v.rubricas, MAX.rubricas, leerRubrica),
    plantillas: todos(v.plantillas, MAX.plantillas, leerPlantilla),
    planeaciones: todos(v.planeaciones, MAX.planeaciones, leerPlan),
    calendario: todos(v.calendario, MAX.calendario, leerEvento),
  }
  if (totalDe(paquete) === 0) return { ok: false, error: 'El paquete está vacío o dañado: no trae nada que se pueda usar.' }
  return { ok: true, paquete, descartados }
}

// ── Repetidos ────────────────────────────────────────────────
// Una "firma" es un texto que resume el CONTENIDO. Si dos rúbricas
// tienen la misma firma, son iguales aunque sus ids sean distintos.
// El nombre no cuenta: si ya la recibiste y quedó como "Exposición
// (de Ana)", sigue siendo la misma rúbrica.

export function firmaRubrica(r: RubricaCompartida): string {
  return JSON.stringify([
    r.niveles.map((n) => [n.nombre.trim(), n.puntos]),
    r.criterios.map((c) => [c.nombre.trim(), c.peso, r.niveles.map((n) => (c.descripciones[n.id] ?? '').trim())]),
  ])
}

// Etapa 34: ¿este día del calendario ya lo tienes? (mismo tipo y fechas)
export function yaTienesEvento(e: EventoCompartido, tengo: EventoCompartido[]): boolean {
  return tengo.some((t) => mismoEvento(e, t))
}

export function firmaPlantilla(p: PlantillaCompartida): string {
  return JSON.stringify([p.asunto.trim(), p.texto.trim()])
}

// Si ya tienes otra cosa con ese nombre (pero distinta), la nueva se
// llama "Nombre (de Ana)" o "Nombre (recibida)", y si también existe,
// "Nombre (recibida 2)"…
export function nombreLibre(nombre: string, usados: Set<string>, de: string): string {
  const libre = (n: string) => !usados.has(n.trim().toLowerCase())
  if (libre(nombre)) return nombre
  const base = `${nombre} (${de ? `de ${de}` : 'recibida'})`
  if (libre(base)) return base
  for (let i = 2; ; i++) if (libre(`${base.slice(0, -1)} ${i})`)) return `${base.slice(0, -1)} ${i})`
}

// ── Código de texto ─────────────────────────────────────────
// JSON → gzip (lo hace más corto) → base64 "seguro para URL".
// CompressionStream viene en los navegadores modernos (no hay que instalar nada).

async function comprimir(texto: string): Promise<Uint8Array> {
  const flujo = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(flujo).arrayBuffer())
}

async function descomprimir(bytes: Uint8Array): Promise<string> {
  const flujo = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(flujo).text()
}

function aBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function deBase64Url(s: string): Uint8Array {
  const b64 = s.replaceAll('-', '+').replaceAll('_', '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export async function aCodigo(p: Paquete): Promise<string> {
  return PREFIJO + aBase64Url(await comprimir(JSON.stringify(p)))
}

// Acepta el código (aunque venga con texto alrededor, como en un
// mensaje de WhatsApp) o el JSON tal cual. Devuelve el objeto sin revisar.
export async function deTexto(pegado: string): Promise<unknown> {
  const limpio = pegado.trim()
  if (limpio.startsWith('{')) return JSON.parse(limpio)
  const i = limpio.indexOf(PREFIJO)
  if (i < 0) throw new Error('sin-prefijo')
  // Algunos chats parten el código en varios renglones, y después puede
  // venir más texto ("¡gracias!"). Probamos con 1 pedazo, luego 2, 3…
  // El gzip trae su propia "suma de control": si sobra o falta algo, falla.
  const pedazos = limpio.slice(i + PREFIJO.length).split(/\s+/)
  let codigo = ''
  for (const pedazo of pedazos.slice(0, 50)) {
    codigo += pedazo.match(/^[A-Za-z0-9_-]*/)?.[0] ?? ''
    try {
      return JSON.parse(await descomprimir(deBase64Url(codigo)))
    } catch {
      /* todavía no está completo: agregamos el siguiente pedazo */
    }
  }
  throw new Error('codigo-incompleto')
}

// Convierte un archivo o un texto pegado en paquete (o error amable)
export async function leerEntrada(entrada: string): Promise<Lectura> {
  try {
    return leerPaquete(await deTexto(entrada))
  } catch {
    return {
      ok: false,
      error: 'No pude leerlo. Revisa que hayas copiado el código completo (empieza con EDUGRADO1.) o que el archivo sea el .json correcto.',
    }
  }
}
