// ─────────────────────────────────────────────────────────────
// nube/push.ts — Notificaciones con la app cerrada (etapa 24).
//
// Cómo funciona, en corto:
//   1. Pedimos permiso para notificaciones.
//   2. El navegador nos da una "suscripción": la dirección de ESTE
//      aparato en el servicio de push (Google, Apple, Mozilla…).
//   3. Se la damos a la función "avisar" de Supabase, que la guarda.
//   4. Cada minuto, la función revisa tus recordatorios y tu horario
//      y, si algo toca, manda el mensaje a esa dirección.
//   5. El teléfono despierta al service worker (public/sw-push.js),
//      que muestra la notificación. ¡Aunque la app esté cerrada!
// ─────────────────────────────────────────────────────────────
import { supabase } from './cliente'

// Qué quiere recibir el docente en ESTE aparato
export interface Preferencias {
  recordatorios: boolean // a la hora de cada recordatorio
  clases_min: number | null // minutos antes de cada clase (null = no)
  resumen: string | null // resumen del día a esta hora, ej. "07:00" (null = no)
  // Etapa 26: "te falta pasar lista". Minutos después de que empieza la
  // clase; -1 = al terminar; null = no. (Opcional: las preferencias que
  // guardaste antes de la etapa 26 no lo traen.)
  lista_min?: number | null
}

export const PREF_INICIAL: Preferencias = { recordatorios: true, clases_min: 5, resumen: '07:00', lista_min: 10 }

// En localStorage guardamos las preferencias de este aparato. Si existe,
// quiere decir "las notificaciones push están activas aquí".
const LLAVE = 'edugrado-push'

export function prefsGuardadas(): Preferencias | null {
  try {
    const t = localStorage.getItem(LLAVE)
    return t ? (JSON.parse(t) as Preferencias) : null
  } catch {
    return null
  }
}

export const pushActivo = () => prefsGuardadas() !== null

// ── ¿Este aparato puede recibir notificaciones push? ─────────
export type Soporte = 'ok' | 'iphone-instalar' | 'sin-soporte'

export function esIphone() {
  // El iPad nuevo dice ser "Mac", pero tiene pantalla táctil
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
}

export function instalada() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function soporte(): Soporte {
  // En iPhone/iPad, Safari SOLO permite push si la app está instalada
  // en la pantalla de inicio (iOS 16.4 o más nuevo).
  if (esIphone() && !instalada()) return 'iphone-instalar'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'sin-soporte'
  return 'ok'
}

// ── Hablar con la función "avisar" de Supabase ───────────────
async function llamar(cuerpo: Record<string, unknown>) {
  if (!supabase) throw new Error('La nube no está configurada.')
  const { data, error } = await supabase.functions.invoke('avisar', { body: cuerpo })
  if (error) {
    // Si la función respondió con error, leemos su mensaje
    const resp = (error as { context?: Response }).context
    if (resp?.status === 404) throw new Error('La función "avisar" no está publicada en Supabase (docs/PASOS.md, 24.5).')
    if (resp?.status === 401) throw new Error('Supabase rechazó la llamada. Revisa que "Verify JWT" esté apagado (docs/PASOS.md, 24.5).')
    let msg = error.message
    try {
      msg = (await resp?.json())?.error ?? msg
    } catch {
      /* no era JSON */
    }
    if (/failed to fetch|failed to send/i.test(msg)) msg = 'Sin conexión con Supabase. Revisa tu internet.'
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

// El service worker de la app (solo existe en la versión "construida":
// npm run build + preview, o la publicada en Vercel; NO en npm run dev).
async function registro() {
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) throw new Error('No hay service worker. Prueba en la versión publicada (o con npm run build y npm run preview).')
  return reg
}

// La clave pública viene en "base64url"; el navegador la quiere en bytes
function aBytes(base64url: string) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

const mismaClave = (sub: PushSubscription, clave: Uint8Array) => {
  const actual = sub.options.applicationServerKey
  if (!actual) return false
  const a = new Uint8Array(actual)
  return a.length === clave.length && a.every((x, i) => x === clave[i])
}

function describirAparato() {
  const ua = navigator.userAgent
  const so = /Android/.test(ua) ? 'Android' : esIphone() ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Otro'
  const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : ''
  return `${so}${nav ? ' · ' + nav : ''}`
}

// Manda (o vuelve a mandar) la suscripción y las preferencias a Supabase
async function guardar(sub: PushSubscription, prefs: Preferencias) {
  const j = sub.toJSON()
  await llamar({
    accion: 'suscribir',
    endpoint: j.endpoint,
    p256dh: j.keys?.p256dh,
    auth: j.keys?.auth,
    zona: Intl.DateTimeFormat().resolvedOptions().timeZone, // ej. "America/Mexico_City"
    aparato: describirAparato(),
    ...prefs,
    lista_min: prefs.lista_min ?? null,
  })
  localStorage.setItem(LLAVE, JSON.stringify(prefs))
}

// ── Lo que usan los botones ──────────────────────────────────

// Activar (o actualizar preferencias). Debe llamarse desde un toque/clic:
// iPhone solo deja pedir permiso así.
export async function activarPush(prefs: Preferencias) {
  // 1) Permiso (lo primero, mientras el "toque" sigue fresco)
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted')
    throw new Error('No diste permiso de notificaciones. Actívalo en la configuración del navegador o del teléfono.')
  // 2) Service worker y clave pública del servidor
  const reg = await registro()
  const { clave } = await llamar({ accion: 'clave' })
  const bytes = aBytes(clave)
  // 3) La suscripción de este aparato (si la clave cambió, hacemos una nueva)
  let sub = await reg.pushManager.getSubscription()
  if (sub && !mismaClave(sub, bytes)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
  // 4) Guardarla en Supabase
  await guardar(sub, prefs)
}

export async function desactivarPush() {
  localStorage.removeItem(LLAVE)
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  try {
    await llamar({ accion: 'quitar', endpoint: sub.endpoint })
  } finally {
    await sub.unsubscribe()
  }
}

export async function probarPush(): Promise<string> {
  const reg = await registro()
  const sub = await reg.pushManager.getSubscription()
  if (!sub) throw new Error('Este aparato no tiene las notificaciones activas.')
  const { resultado } = await llamar({ accion: 'prueba', endpoint: sub.endpoint })
  if (resultado === 'ok') return 'Enviada. Debe llegar en unos segundos.'
  if (resultado === 'vencida') {
    localStorage.removeItem(LLAVE)
    throw new Error('El aparato ya no acepta avisos. Vuelve a activarlos.')
  }
  throw new Error(`El servicio de push respondió: ${resultado}`)
}

// Al abrir la app: si push está activo aquí, re-enviamos la suscripción
// (el navegador a veces la cambia, o cambiaste de zona horaria).
// Si algo falla, no pasa nada: se intenta la próxima vez.
export async function refrescarPush() {
  const prefs = prefsGuardadas()
  if (!prefs || !supabase || soporte() !== 'ok' || Notification.permission !== 'granted') return
  const { data } = await supabase.auth.getSession()
  if (!data.session) return
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await guardar(sub, prefs)
  } catch {
    /* sin internet: lo intentamos después */
  }
}
