// ─────────────────────────────────────────────────────────────
// nube/acceso.ts — Todas las formas de entrar a tu cuenta (etapa 30).
//
// Supabase Auth hace el trabajo pesado; aquí solo hay funciones
// cortas que la pantalla de acceso llama:
//
//   • Correo + contraseña (crear cuenta y entrar)
//   • Código de un solo uso por correo (OTP): sin contraseña
//   • Google y Microsoft (si los activaste en Supabase)
//   • "Olvidé mi contraseña" (con enlace o con código)
//   • Verificación en dos pasos con una app de autenticación (TOTP)
//   • Códigos de recuperación por si pierdes el teléfono
//
// Cuando algo sale bien, Supabase avisa solo (onAuthStateChange) y
// nube/sync.ts decide qué mostrar. Por eso estas funciones casi
// nunca devuelven datos: si fallan, lanzan un error en español.
// ─────────────────────────────────────────────────────────────
import type { Factor, Session } from '@supabase/supabase-js'
import { supabase } from './cliente'

// A dónde regresa el navegador después de un enlace del correo o de Google/Microsoft
const volverA = () => window.location.origin

function sb() {
  if (!supabase) throw new Error('La nube no está configurada.')
  return supabase
}

// Convierte cualquier error de Supabase en un Error con texto en español
function revisar(error: { message: string; code?: string } | null | undefined) {
  if (error) throw new Error(traducir(error.message, error.code))
}

// ── 1) Proveedores (Google, Microsoft) ───────────────────────
// Solo mostramos los botones de los que activaste, porque si el
// proveedor está apagado en Supabase el botón daría error.
// Se eligen con la variable VITE_PROVEEDORES, ej. "google,azure".
export type Proveedor = 'google' | 'azure' // "azure" = cuentas Microsoft
export const proveedores: Proveedor[] = String(import.meta.env.VITE_PROVEEDORES ?? '')
  .split(',')
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is Proveedor => p === 'google' || p === 'azure')

export async function entrarCon(proveedor: Proveedor) {
  const { error } = await sb().auth.signInWithOAuth({
    provider: proveedor,
    // Microsoft no manda el correo si no lo pedimos con "email"
    options: { redirectTo: volverA(), scopes: proveedor === 'azure' ? 'email' : undefined },
  })
  revisar(error) // si todo va bien, el navegador se va a Google/Microsoft y regresa
}

// ── 2) Correo y contraseña ───────────────────────────────────
export async function entrarConClave(correo: string, clave: string) {
  const { error } = await sb().auth.signInWithPassword({ email: correo, password: clave })
  revisar(error)
}

// Devuelve true si hay que confirmar el correo antes de entrar
export async function crearCuenta(nombre: string, correo: string, clave: string): Promise<boolean> {
  const { data, error } = await sb().auth.signUp({
    email: correo,
    password: clave,
    options: { emailRedirectTo: volverA(), data: { nombre } }, // "data" = datos extra del usuario
  })
  revisar(error)
  // Truco de Supabase: si el correo YA tenía cuenta, no da error (para no
  // revelar quién está registrado) pero regresa un usuario sin "identidades".
  if (data.user && data.user.identities?.length === 0) throw new Error('Ese correo ya tiene cuenta. Usa "Entrar" o "Olvidé mi contraseña".')
  return !data.session
}

export async function reenviarConfirmacion(correo: string) {
  const { error } = await sb().auth.resend({ type: 'signup', email: correo, options: { emailRedirectTo: volverA() } })
  revisar(error)
}

// ── 3) Códigos por correo (OTP) ───────────────────────────────
// El mismo correo trae un enlace Y un código de 6 dígitos. El código
// sirve cuando el enlace se abre en otro navegador (muy común con la
// app instalada en el teléfono).
export async function enviarCodigo(correo: string) {
  const { error } = await sb().auth.signInWithOtp({
    email: correo,
    options: { shouldCreateUser: true, emailRedirectTo: volverA() }, // si no tiene cuenta, se crea
  })
  revisar(error)
}

// tipo 'email' = entrar con código o confirmar una cuenta nueva
// tipo 'recovery' = el código de "Olvidé mi contraseña"
export async function verificarCodigo(correo: string, codigo: string, tipo: 'email' | 'recovery') {
  const { error } = await sb().auth.verifyOtp({ email: correo, token: soloDigitos(codigo), type: tipo })
  revisar(error)
}

export const soloDigitos = (t: string) => t.replace(/\D/g, '')

// ── 4) Olvidé mi contraseña ──────────────────────────────────
export async function olvideClave(correo: string) {
  const { error } = await sb().auth.resetPasswordForEmail(correo, { redirectTo: volverA() })
  revisar(error)
}

// También sirve para CREAR contraseña si entraste con código o con Google
export async function cambiarClave(nueva: string) {
  const { error } = await sb().auth.updateUser({ password: nueva })
  revisar(error)
}

// Etapa 32: tu nombre (se ve en Cuenta y en el menú). Se guarda en tu
// cuenta de Supabase, así aparece igual en todos tus aparatos.
export async function cambiarNombre(nombre: string) {
  const { error } = await sb().auth.updateUser({ data: { nombre: nombre.trim() } })
  revisar(error)
}

// Qué tan buena es una contraseña: 0 (mala) a 4 (muy buena). Simple, sin librerías.
export function fuerzaClave(c: string): number {
  if (c.length < 8) return 0
  let p = 1
  if (c.length >= 12) p++
  if (/[a-z]/.test(c) && /[A-Z]/.test(c)) p++
  if (/\d/.test(c) && /[^A-Za-z0-9]/.test(c)) p++
  return Math.min(p, 4)
}

// ── 5) Verificación en dos pasos (app de autenticación) ──────
// Nivel de seguridad de la sesión, leído del "pase" (JWT) que ya
// tenemos guardado: no necesita internet.
//   aal1 = entraste con un método (contraseña, código, Google…)
//   aal2 = además pusiste el código de tu app de autenticación
export function faltaSegundoPaso(sesion: Session): boolean {
  const verificados = (sesion.user.factors ?? []).filter((f) => f.status === 'verified' && f.factor_type === 'totp')
  if (verificados.length === 0) return false
  return leerPase(sesion.access_token).aal !== 'aal2'
}

function leerPase(jwt: string): { aal?: string } {
  try {
    const parte = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(parte))
  } catch {
    return {}
  }
}

// Tus apps de autenticación ya activadas
export async function misApps(): Promise<Factor[]> {
  const { data, error } = await sb().auth.mfa.listFactors()
  revisar(error)
  return data?.totp ?? []
}

export interface AppNueva {
  id: string
  qr: string // imagen del código QR (para escanear con el teléfono)
  secreto: string // el mismo código en texto (por si no puedes escanear)
}

// Paso 1 de activar: Supabase crea la "semilla" y nos da el QR
export async function iniciarApp(nombre: string): Promise<AppNueva> {
  const auth = sb().auth
  // Si antes empezaste a activar una y no terminaste, la quitamos
  const { data: lista } = await auth.mfa.listFactors()
  for (const f of lista?.all ?? []) if (f.status === 'unverified') await auth.mfa.unenroll({ factorId: f.id })

  // Supabase no acepta dos apps con el mismo nombre: "Mi teléfono", "Mi teléfono 2"…
  const usados = new Set((lista?.totp ?? []).map((f) => f.friendly_name))
  let unico = nombre.trim() || 'Mi teléfono'
  for (let n = 2; usados.has(unico); n++) unico = `${nombre.trim() || 'Mi teléfono'} ${n}`

  const { data, error } = await auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: unico,
    issuer: 'EduGrado', // el nombre que verás dentro de tu app
  })
  revisar(error)
  if (!data || data.type !== 'totp') throw new Error('No se pudo iniciar la verificación en dos pasos.')
  return { id: data.id, qr: data.totp.qr_code, secreto: data.totp.secret }
}

// Paso 2 de activar: escribes el código que muestra tu app
export async function confirmarApp(factorId: string, codigo: string) {
  const { error } = await sb().auth.mfa.challengeAndVerify({ factorId, code: soloDigitos(codigo) })
  revisar(error)
}

// Al entrar: probamos el código con cada app activada (puedes tener 2 teléfonos)
export async function verificarSegundoPaso(codigo: string) {
  const apps = await misApps()
  let ultimo: unknown
  for (const app of apps) {
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: app.id, code: soloDigitos(codigo) })
    if (!error) return
    ultimo = error
  }
  revisar(ultimo as { message: string } | undefined)
  throw new Error('No tienes ninguna app de autenticación activada.')
}

export async function quitarApp(factorId: string) {
  const { error } = await sb().auth.mfa.unenroll({ factorId })
  revisar(error)
  await sb().auth.refreshSession() // el pase nuevo ya no pide segundo paso si no quedan apps
}

// ── 6) Códigos de recuperación ────────────────────────────────
// Supabase todavía no los ofrece listos para usar, así que los
// maneja nuestra función "recuperar" (supabase/functions/recuperar).
// Los códigos se guardan "picados" (hash): ni siquiera en la base
// de datos se pueden leer.
async function recuperar<T>(cuerpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().functions.invoke('recuperar', { body: cuerpo })
  if (error) {
    // El mensaje útil viene dentro de la respuesta de la función
    let mensaje = error.message
    try {
      const r = await (error as { context?: Response }).context?.json()
      if (r?.error) mensaje = r.error
    } catch {
      /* sin detalle */
    }
    if (/failed to send|not found|404/i.test(mensaje))
      mensaje = 'La función "recuperar" no está publicada en Supabase (docs/PASOS.md, etapa 30).'
    throw new Error(traducir(mensaje))
  }
  return data as T
}

// Crea 10 códigos nuevos (los anteriores dejan de servir). Solo con sesión aal2.
export const generarCodigos = () => recuperar<{ codigos: string[] }>({ accion: 'generar' }).then((r) => r.codigos)
export const codigosQueQuedan = () => recuperar<{ quedan: number }>({ accion: 'estado' }).then((r) => r.quedan)

// Perdiste tu teléfono: un código de recuperación quita tus apps de
// autenticación; luego actualizamos el pase para poder entrar.
export async function usarCodigoRecuperacion(codigo: string) {
  await recuperar({ accion: 'usar', codigo })
  const { error } = await sb().auth.refreshSession()
  revisar(error)
}

// Un archivo .txt con tus códigos para guardarlo o imprimirlo
export function textoCodigos(correo: string, codigos: string[]): string {
  return [
    'EduGrado — Códigos de recuperación',
    `Cuenta: ${correo}`,
    `Creados: ${new Date().toLocaleString('es-MX')}`,
    '',
    'Cada código sirve UNA sola vez, si pierdes tu app de autenticación.',
    'Guárdalos en un lugar seguro (no en el mismo teléfono).',
    '',
    ...codigos.map((c, i) => `${String(i + 1).padStart(2, ' ')}. ${c}`),
    '',
  ].join('\n')
}

// ── 7) Sesiones ───────────────────────────────────────────────
// scope 'global' = cierra la sesión en TODOS tus aparatos (si perdiste uno)
export async function cerrarEnTodos() {
  const { error } = await sb().auth.signOut({ scope: 'global' })
  revisar(error)
}

// ── 8) Errores en español ────────────────────────────────────
export function traducir(m: string, codigo?: string): string {
  const t = `${codigo ?? ''} ${m}`
  if (/invalid login credentials|invalid_credentials/i.test(t)) return 'Correo o contraseña incorrectos.'
  if (/email not confirmed|email_not_confirmed/i.test(t)) return 'Aún no confirmas tu correo. Busca nuestro mensaje (revisa spam) o pide uno nuevo.'
  if (/already registered|user_already_exists/i.test(t)) return 'Ese correo ya tiene cuenta. Usa "Entrar".'
  if (/invalid totp|mfa_verification_failed|invalid code/i.test(t)) return 'El código de tu app no coincide. Revisa que la hora de tu teléfono sea automática.'
  if (/token has expired|otp_expired|invalid.*\botp|token.*invalid/i.test(t)) return 'El código no es correcto o ya caducó. Pide uno nuevo.'
  if (/weak_password|password should be|password is known/i.test(t)) return 'Esa contraseña es muy débil o aparece en filtraciones. Usa una más larga y única.'
  if (/same_password|should be different/i.test(t)) return 'La contraseña nueva debe ser distinta de la anterior.'
  if (/provider is not enabled|unsupported provider|validation_failed.*provider/i.test(t)) return 'Ese método todavía no está activado en Supabase (docs/PASOS.md, etapa 30).'
  if (/signups not allowed|signup_disabled/i.test(t)) return 'No se permiten cuentas nuevas en este momento.'
  if (/over_email_send_rate_limit|email rate limit/i.test(t)) return 'Ya enviamos varios correos. Espera unos minutos y vuelve a intentar.'
  if (/rate limit|too many/i.test(t)) return 'Demasiados intentos. Espera unos minutos.'
  if (/insufficient_aal|aal2/i.test(t)) return 'Primero confirma con el código de tu app de autenticación.'
  if (/failed to fetch|network|load failed/i.test(t)) return 'Sin conexión. Revisa tu internet.'
  return m
}
