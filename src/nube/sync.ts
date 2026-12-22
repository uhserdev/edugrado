// ─────────────────────────────────────────────────────────────
// nube/sync.ts — Sincronizar Dexie (este dispositivo) con Supabase.
//
// La app sigue siendo "offline-first": todo se guarda primero en
// Dexie y la pantalla nunca espera a internet. Cada cierto tiempo
// (y poco después de cada cambio) hacemos dos viajes:
//   1. SUBIR: los registros con _pend = 1 y la lista de borrados.
//   2. BAJAR: lo que cambió en la nube desde la última vez.
// Si el mismo registro cambió en dos lugares, gana el cambio más
// reciente (_mod mayor). A esto se le llama "gana el último".
//
// En la nube todo vive en UNA tabla, "registros":
//   tabla | clave | datos (el registro en JSON) | modificado | borrado
// Etapa 20: los archivos PDF de la agenda van aparte, a Storage
// (nube/pdfs.ts). Aquí solo los llamamos en el momento correcto.
// Etapa 35: lo mismo con las fotos del portafolio (nube/fotos.ts).
// ─────────────────────────────────────────────────────────────
import { useSyncExternalStore } from 'react'
import type { Table } from 'dexie'
import { db } from '../db'
import { supabase } from './cliente'
import { TABLAS_SINC, alCambiarLocal, claveTexto, esCampoLocal, llaveDe, marcarNube, type Marcas } from './registro'
import { bajarPdfs, borrarPdfs, subirPdfs, traducirErrorPdf } from './pdfs'
import { borrarFotos, subirFotos, traducirErrorFoto } from './fotos'
import { faltaSegundoPaso } from './acceso'
import type { Session } from '@supabase/supabase-js'

// ── 1) El estado que ve la pantalla ───────────────────────────
export type Fase =
  | 'sin-config' // faltan las claves en .env.local
  | 'cargando' // etapa 30: revisando si hay sesión guardada (dura un instante)
  | 'sin-sesion' // configurado, pero no has entrado
  | 'segundo-paso' // etapa 30: falta el código de tu app de autenticación
  | 'listo' // sesión abierta y todo al día
  | 'sincronizando'
  | 'elegir' // primera vez: hay datos aquí Y en la nube
  | 'error'

export interface EstadoNube {
  fase: Fase
  correo?: string
  nombre?: string // etapa 30: tu nombre (de la cuenta, Google o Microsoft)
  nuevaClave?: boolean // etapa 30: llegaste desde "Olvidé mi contraseña"
  ultima?: number // hora de la última sincronización correcta
  error?: string
  conteos?: { local: number; nube: number }
  pdf?: string // etapa 20: qué PDF se está subiendo o bajando
  errorPdf?: string // etapa 20: si los PDF fallaron (lo demás sí se sincronizó)
  errorFotos?: string // etapa 35: si las fotos del portafolio fallaron
}

let estado: EstadoNube = { fase: supabase ? 'cargando' : 'sin-config' }
const oyentes = new Set<() => void>()
function cambiar(nuevo: Partial<EstadoNube>) {
  estado = { ...estado, ...nuevo }
  oyentes.forEach((fn) => fn())
}

// Hook de React: la pantalla se redibuja cuando cambia el estado
export function useNube(): EstadoNube {
  return useSyncExternalStore(
    (fn) => {
      oyentes.add(fn)
      return () => oyentes.delete(fn)
    },
    () => estado,
  )
}

// ── 2) Lo que recordamos entre sesiones (localStorage) ───────
interface Memoria {
  listo: boolean // ya se hizo la primera sincronización en este dispositivo
  cursor: string // hasta qué momento ya bajamos cambios (hora del servidor)
  ultima?: number
  // Etapa 29: las tablas que esta versión de la app ya conocía al bajar.
  // Si una versión nueva trae una tabla nueva (ej. "diario"), lo de esa tabla
  // que otro aparato subió ANTES se habría saltado; por eso, la primera vez
  // que aparece una tabla nueva, bajamos todo desde el principio (una sola vez).
  conocidas?: string[]
}
let usuarioId: string | null = null
// Etapa 35: el portafolio lo necesita para bajar una foto cuando la abres
export const usuarioNube = () => usuarioId
const claveMemoria = () => `edugrado:nube:${usuarioId}`
function leerMemoria(): Memoria {
  const t = localStorage.getItem(claveMemoria())
  return t ? JSON.parse(t) : { listo: false, cursor: '1970-01-01T00:00:00Z' }
}
function guardarMemoria(m: Memoria) {
  localStorage.setItem(claveMemoria(), JSON.stringify(m))
}

// ── 3) Arrancar: se llama una vez desde main.tsx ──────────────
let temporizador: ReturnType<typeof setTimeout> | undefined
export function iniciarNube() {
  if (!supabase) return

  supabase.auth.onAuthStateChange((evento, sesion) => {
    // Etapa 30: abriste el enlace de "Olvidé mi contraseña" → pedimos la nueva
    if (evento === 'PASSWORD_RECOVERY') cambiar({ nuevaClave: true })
    // Supabase pide no llamar a la nube dentro de este aviso: lo dejamos para "después"
    setTimeout(() => revisarSesion(sesion), 0)
  })
  // Por si Supabase tarda en contestar: no dejamos la app "cargando" para siempre
  setTimeout(() => {
    if (estado.fase === 'cargando') cambiar({ fase: 'sin-sesion' })
  }, 5000)
  // Pronto después de cada cambio (esperamos 4 s por si haces varios seguidos)
  alCambiarLocal(() => {
    clearTimeout(temporizador)
    temporizador = setTimeout(() => void sincronizar(), 4000)
  })
  // Cada 2 minutos, y en cuanto vuelve el internet
  setInterval(() => void sincronizar(), 2 * 60 * 1000)
  window.addEventListener('online', () => void sincronizar())
}

// Etapa 30: cada vez que cambia la sesión (entraste, saliste, pusiste el
// código de tu app, se renovó el pase) decidimos qué toca.
function revisarSesion(sesion: Session | null) {
  const id = sesion?.user.id ?? null
  if (!sesion || !id) {
    usuarioId = null
    cambiar({ fase: 'sin-sesion', correo: undefined, nombre: undefined, ultima: undefined, error: undefined, nuevaClave: false })
    return
  }
  const correo = sesion.user.email
  const meta = sesion.user.user_metadata ?? {}
  const nombre = (meta.nombre ?? meta.full_name ?? meta.name) as string | undefined
  // Tienes app de autenticación pero aún no pones su código: NO sincronizamos
  if (faltaSegundoPaso(sesion)) {
    usuarioId = null
    cambiar({ fase: 'segundo-paso', correo, nombre })
    return
  }
  if (id === usuarioId) {
    cambiar({ correo, nombre }) // solo se renovó el pase (o cambiaste tu nombre)
    return
  }
  usuarioId = id
  cambiar({ fase: 'listo', correo, nombre, ultima: leerMemoria().ultima, error: undefined })
  void sincronizar()
}

// Los errores de Supabase (base de datos) NO son "Error": son objetos
// { message, code, details, hint }. String(objeto) daría "[object Object]".
// Etapa 30: sacamos el mensaje y explicamos los más comunes.
export function textoError(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === 'object') {
    const o = e as { message?: string; code?: string; details?: string; hint?: string }
    const m = [o.message, o.details, o.hint].filter(Boolean).join(' · ')
    if (/mfa_factors|tengo_dos_pasos/i.test(m))
      return 'Falta actualizar las reglas de seguridad: vuelve a correr supabase/seguridad.sql en Supabase (docs/PASOS.md, etapa 30.3).'
    if (o.code === '42501' || /row-level security|permission denied/i.test(m))
      return `Supabase no dio permiso (${m}). Si activaste la verificación en dos pasos, cierra sesión y vuelve a entrar con el código de tu app.`
    if (m) return o.code ? `${m} (código ${o.code})` : m
    if (o.code) return `Supabase respondió con el código ${o.code}.`
    try {
      return JSON.stringify(e)
    } catch {
      /* sigue abajo */
    }
  }
  return String(e)
}

// Etapa 30: ya guardaste tu contraseña nueva
export function terminarNuevaClave() {
  cambiar({ nuevaClave: false })
}

// ── 4) Sincronizar ────────────────────────────────────────────
let ocupado = false

export async function sincronizar(): Promise<void> {
  if (!supabase || !usuarioId || ocupado || estado.fase === 'elegir') return
  if (!navigator.onLine) return // sin internet: no pasa nada, lo intentamos luego
  ocupado = true
  cambiar({ fase: 'sincronizando' })
  try {
    const memoria = leerMemoria()
    if (!memoria.listo) {
      const siguio = await primeraVez(memoria)
      if (!siguio) return
    }
    // Orden importante: primero el PDF y después los datos de la agenda.
    // Así, cuando otro aparato vea "hay versión nueva", el PDF ya estará arriba.
    let errorPdf = await pasoPdf(() => subirPdfs(usuarioId!, (pdf) => cambiar({ pdf })))
    // Etapa 35: las fotos nuevas, también ANTES de sus registros
    const errorFotos = await pasoArchivo(
      () => subirFotos(usuarioId!, (pdf) => cambiar({ pdf })),
      traducirErrorFoto,
    )
    await subir()
    const conocidas = new Set(memoria.conocidas ?? [])
    if (TABLAS_SINC.some((t) => !conocidas.has(t))) memoria.cursor = '1970-01-01T00:00:00Z'
    await bajar(memoria)
    memoria.conocidas = [...TABLAS_SINC]
    errorPdf ??= await pasoPdf(() => bajarPdfs(usuarioId!, (pdf) => cambiar({ pdf })))
    memoria.ultima = Date.now()
    guardarMemoria(memoria)
    cambiar({ fase: 'listo', ultima: memoria.ultima, error: undefined, pdf: undefined, errorPdf, errorFotos })
  } catch (e) {
    console.error('Sincronización:', e)
    cambiar({ fase: 'error', error: textoError(e), pdf: undefined })
  } finally {
    ocupado = false
  }
}

// Si fallan los PDF (por ejemplo, aún no creas el bucket en Supabase),
// NO detenemos todo: tus grupos, notas, etc. se sincronizan igual.
// Devuelve el mensaje de error, o undefined si todo salió bien.
async function pasoPdf(paso: () => Promise<void>): Promise<string | undefined> {
  return pasoArchivo(paso, traducirErrorPdf)
}

// Etapa 35: igual para cualquier archivo (PDF o fotos), con su traductor de errores
async function pasoArchivo(paso: () => Promise<void>, traducir: (m: string) => string): Promise<string | undefined> {
  try {
    await paso()
    return undefined
  } catch (e) {
    console.error('Archivos en la nube:', e)
    return traducir(textoError(e))
  }
}

const tablas = () => TABLAS_SINC.map((n) => db.table(n))

// Primera vez en este dispositivo con esta cuenta.
// Devuelve false si hay que preguntarte qué datos usar.
async function primeraVez(memoria: Memoria): Promise<boolean> {
  const { count, error } = await supabase!
    .from('registros')
    // Etapa 30: sin "head: true". Con head la respuesta no trae cuerpo y, si
    // falla, el error llega sin mensaje ("[object Object]"). limit(1) = casi nada que bajar.
    .select('clave', { count: 'exact' })
    .eq('borrado', false)
    .limit(1)
  if (error) throw error
  const nube = count ?? 0
  let local = 0
  for (const t of tablas()) local += await t.count()

  if (nube > 0 && local > 0) {
    cambiar({ fase: 'elegir', conteos: { local, nube } })
    return false
  }
  if (local > 0) await marcarTodoPendiente(Date.now()) // nube vacía: subimos lo de aquí
  // (si aquí no hay nada, bajar() trae todo desde el principio)
  memoria.listo = true
  guardarMemoria(memoria)
  return true
}

// Tu respuesta a la pregunta de la primera vez
export async function elegir(opcion: 'nube' | 'dispositivo') {
  if (!supabase || !usuarioId) return
  ocupado = true
  cambiar({ fase: 'sincronizando', conteos: undefined })
  try {
    const memoria = leerMemoria()
    if (opcion === 'nube') {
      // Vaciamos este dispositivo (sin anotar borrados) y bajamos todo
      await db.transaction('rw', [...tablas(), db.borrados], (tx) => {
        marcarNube(tx)
        return Promise.all([...tablas(), db.borrados].map((t) => t.clear()))
      })
      memoria.cursor = '1970-01-01T00:00:00Z'
    } else {
      // Marcamos todo lo de la nube como borrado y subimos lo de aquí (más reciente)
      const ahora = Date.now()
      const { error } = await supabase
        .from('registros')
        .update({ borrado: true, datos: null, modificado: ahora })
        .eq('user_id', usuarioId)
      if (error) throw error
      await marcarTodoPendiente(ahora + 1)
    }
    memoria.listo = true
    guardarMemoria(memoria)
  } catch (e) {
    cambiar({ fase: 'error', error: textoError(e) })
    return
  } finally {
    ocupado = false
  }
  cambiar({ fase: 'listo' })
  await sincronizar()
}

async function marcarTodoPendiente(mod: number) {
  await db.transaction('rw', tablas(), async (tx) => {
    marcarNube(tx) // que los hooks no pongan otra hora
    for (const t of tablas()) await t.toCollection().modify({ _mod: mod, _pend: 1 })
  })
}

// Partir una lista en pedazos (la nube acepta envíos de tamaño razonable):
// máximo 500 registros o ~1 MB por envío. Lo de 1 MB es por las anotaciones,
// que pueden traer imágenes y pesar bastante (etapa 20).
function enPedazos<T>(lista: T[], tam = 500, maxBytes = 1_000_000): T[][] {
  const r: T[][] = []
  let actual: T[] = []
  let bytes = 0
  for (const x of lista) {
    const peso = JSON.stringify(x).length
    if (actual.length && (actual.length >= tam || bytes + peso > maxBytes)) {
      r.push(actual)
      actual = []
      bytes = 0
    }
    actual.push(x)
    bytes += peso
  }
  if (actual.length) r.push(actual)
  return r
}

// Separa un registro en: lo que sube a la nube / lo que se queda aquí
function separar(fila: Fila) {
  const nube: Record<string, unknown> = {}
  const local: Record<string, unknown> = {}
  for (const [campo, valor] of Object.entries(fila)) (esCampoLocal(campo) ? local : nube)[campo] = valor
  return { nube, local }
}

type Fila = Record<string, unknown> & Marcas

// SUBIR: primero los borrados, luego lo nuevo o cambiado
async function subir() {
  const borrados = await db.borrados.toArray()
  for (const pedazo of enPedazos(borrados)) {
    const { error } = await supabase!.from('registros').upsert(
      pedazo.map((b) => ({
        user_id: usuarioId,
        tabla: b.tabla,
        clave: b.clave,
        datos: null,
        modificado: b.mod,
        borrado: true,
      })),
    )
    if (error) throw error
    // Etapa 20: si borraste una agenda, también quitamos su PDF de la nube
    const agendasBorradas = pedazo.filter((b) => b.tabla === 'agendas').map((b) => Number(JSON.parse(b.clave)))
    if (agendasBorradas.length) {
      try {
        await borrarPdfs(usuarioId!, agendasBorradas)
      } catch (e) {
        console.warn('No se pudo borrar el PDF de la nube (no pasa nada grave):', e)
      }
    }
    // Etapa 35: lo mismo con las fotos de las evidencias borradas
    const evidenciasBorradas = pedazo.filter((b) => b.tabla === 'evidencias').map((b) => Number(JSON.parse(b.clave)))
    if (evidenciasBorradas.length) {
      try {
        await borrarFotos(usuarioId!, evidenciasBorradas)
      } catch (e) {
        console.warn('No se pudo borrar la foto de la nube (no pasa nada grave):', e)
      }
    }
    // Quitamos de la lista solo los que no volvieron a cambiar mientras subían
    await db.transaction('rw', db.borrados, async () => {
      for (const b of pedazo) {
        const ahora = await db.borrados.get([b.tabla, b.clave])
        if (ahora?.mod === b.mod) await db.borrados.delete([b.tabla, b.clave])
      }
    })
  }

  for (const nombre of TABLAS_SINC) {
    const t: Table<Fila> = db.table(nombre)
    const pendientes = await t.filter((f) => f._pend === 1).toArray()
    for (const pedazo of enPedazos(pendientes)) {
      const { error } = await supabase!.from('registros').upsert(
        pedazo.map((f) => {
          const datos = separar(f).nube // sin _mod, _pend… ni el archivo PDF
          return {
            user_id: usuarioId,
            tabla: nombre,
            clave: claveTexto(t, f),
            datos,
            modificado: f._mod ?? 0,
            borrado: false,
          }
        }),
      )
      if (error) throw error
      // Ya está en la nube: _pend = 0 (si no cambió mientras subía)
      await db.transaction('rw', t, async (tx) => {
        marcarNube(tx)
        for (const f of pedazo) {
          const llave = llaveDe(t, f) as number | [number, number]
          const ahora = await t.get(llave)
          if (ahora && ahora._mod === f._mod) await t.update(llave, { _pend: 0 })
        }
      })
    }
  }
}

interface Registro {
  tabla: string
  clave: string
  datos: Record<string, unknown> | null
  modificado: number
  borrado: boolean
  subido: string
}

// BAJAR: lo que cambió en la nube desde el "cursor"
async function bajar(memoria: Memoria) {
  // Volvemos a pedir 2 minutos de más por si algo llegó tarde (repetirlo no hace daño)
  const desde = new Date(new Date(memoria.cursor).getTime() - 2 * 60 * 1000).toISOString()
  const TAM = 1000 // Supabase entrega hasta 1000 filas por consulta
  let cursor = memoria.cursor
  for (let inicio = 0; ; inicio += TAM) {
    const { data, error } = await supabase!
      .from('registros')
      .select('tabla, clave, datos, modificado, borrado, subido')
      .gt('subido', desde)
      .order('subido')
      .order('tabla')
      .order('clave')
      .range(inicio, inicio + TAM - 1)
    if (error) throw error
    const filas = (data ?? []) as Registro[]
    await aplicar(filas)
    for (const f of filas) if (f.subido > cursor) cursor = f.subido
    if (filas.length < TAM) break
  }
  memoria.cursor = cursor
}

// Guardar en Dexie lo que bajó, respetando "gana el último"
async function aplicar(filas: Registro[]) {
  if (filas.length === 0) return
  const conocidas = new Set<string>(TABLAS_SINC)
  await db.transaction('rw', [...tablas(), db.borrados], async (tx) => {
    marcarNube(tx)
    for (const r of filas) {
      if (!conocidas.has(r.tabla)) continue // tabla de una versión más nueva de la app
      const t: Table<Fila> = db.table(r.tabla)
      const llave = JSON.parse(r.clave)
      const local = await t.get(llave)
      if (local && (local._mod ?? 0) > r.modificado) continue // lo de aquí es más nuevo
      const borradoAqui = await db.borrados.get([r.tabla, r.clave])
      if (borradoAqui && borradoAqui.mod > r.modificado) continue // lo borraste después

      if (r.borrado) {
        if (local) await t.delete(llave)
      } else if (r.datos) {
        // Etapa 20: conservamos lo que es solo de este aparato (el PDF, _tengo…)
        const propio = local ? separar(local).local : {}
        await t.put({ ...r.datos, ...propio, _mod: r.modificado, _pend: 0 })
      }
    }
  })
}

// Etapa 30: entrar y crear cuenta ahora viven en nube/acceso.ts

// Tus datos se quedan en este dispositivo; solo se deja de sincronizar
export async function salir() {
  await supabase!.auth.signOut()
}
