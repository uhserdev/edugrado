// ─────────────────────────────────────────────────────────────
// recuperar — Función de Supabase (Edge Function) · Etapa 30
//
// Códigos de recuperación para la verificación en dos pasos.
// Si pierdes el teléfono con tu app de autenticación, uno de estos
// códigos te deja entrar: la función QUITA tus apps de autenticación
// y luego tú activas la nueva desde Cuenta → Verificación en dos pasos.
//
// La app la llama con { accion: ... }:
//   'generar' → crea 10 códigos nuevos (borra los anteriores).
//               Solo con sesión COMPLETA (aal2: ya pusiste el código de tu app).
//   'estado'  → cuántos códigos te quedan sin usar.
//   'usar'    → { codigo } con sesión a medias (aal1): si es válido,
//               lo marca como usado y quita tus apps de autenticación.
//
// Seguridad:
//   • Los códigos se guardan "picados" con SHA-256: si alguien viera la
//     tabla, no podría usarlos.
//   • Máximo 5 intentos fallidos por hora por cuenta.
//   • La tabla no tiene políticas RLS: solo esta función (con la llave
//     de administrador) puede leerla. Ver supabase/seguridad.sql.
//
// Cómo se publica: docs/PASOS.md, etapa 30 (se pega en el editor de Supabase,
// igual que "avisar" en la etapa 24).
// ─────────────────────────────────────────────────────────────
import { withSupabase } from 'npm:@supabase/server@1'

// Sin 0/O ni 1/I/L para que no se confundan al escribirlos
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CUANTOS = 10
const MAX_FALLOS = 5 // por hora

// "k7qd m2xp" → "K7QDM2XP" (sin guiones ni espacios)
export function normalizar(c: string): string {
  return c.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

// Un código al azar con forma "K7QD-M2XP"
export function nuevoCodigo(): string {
  const azar = crypto.getRandomValues(new Uint8Array(8))
  let t = ''
  for (const b of azar) t += LETRAS[b % LETRAS.length]
  return `${t.slice(0, 4)}-${t.slice(4)}`
}

// Picadillo (hash) del código, mezclado con el id del usuario
export async function picar(uid: string, codigo: string): Promise<string> {
  const datos = new TextEncoder().encode(`${uid}:${normalizar(codigo)}`)
  const h = await crypto.subtle.digest('SHA-256', datos)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Lee el nivel de la sesión (aal1/aal2) del pase (JWT) que mandó la app.
// withSupabase ya comprobó que el pase es auténtico; aquí solo lo leemos.
function nivelDe(req: Request): string | undefined {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  try {
    const parte = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(parte)).aal
  } catch {
    return undefined
  }
}

const json = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status })

export default {
  fetch: withSupabase({ auth: ['user'] }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    const uid = ctx.userClaims!.id
    const body = await req.json().catch(() => ({}))

    switch (body.accion) {
      case 'generar': {
        if (nivelDe(req) !== 'aal2')
          return json({ error: 'Primero confirma con el código de tu app de autenticación.' }, 403)
        const codigos = Array.from({ length: CUANTOS }, nuevoCodigo)
        const filas = await Promise.all(codigos.map(async (c) => ({ user_id: uid, hash: await picar(uid, c) })))
        // Los anteriores dejan de servir
        await admin.from('codigos_recuperacion').delete().eq('user_id', uid)
        const { error } = await admin.from('codigos_recuperacion').insert(filas)
        if (error) return json({ error: error.message }, 500)
        return json({ codigos }) // la ÚNICA vez que viajan sin picar
      }

      case 'estado': {
        const { count, error } = await admin
          .from('codigos_recuperacion')
          .select('hash', { count: 'exact', head: true })
          .eq('user_id', uid)
          .is('usado_en', null)
        if (error) return json({ error: error.message }, 500)
        return json({ quedan: count ?? 0 })
      }

      case 'usar': {
        // ¿Demasiados intentos fallidos en la última hora?
        const haceUnaHora = new Date(Date.now() - 3600_000).toISOString()
        const { count: fallos } = await admin
          .from('recuperacion_intentos')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid)
          .gte('en', haceUnaHora)
        if ((fallos ?? 0) >= MAX_FALLOS)
          return json({ error: 'Demasiados intentos. Espera una hora y vuelve a intentar.' }, 429)

        const codigo = String(body.codigo ?? '')
        if (normalizar(codigo).length !== 8) return json({ error: 'El código tiene 8 letras y números, como K7QD-M2XP.' }, 400)

        const hash = await picar(uid, codigo)
        // Lo marcamos como usado SOLO si existía y no estaba usado (en un solo paso)
        const { data, error } = await admin
          .from('codigos_recuperacion')
          .update({ usado_en: new Date().toISOString() })
          .eq('user_id', uid)
          .eq('hash', hash)
          .is('usado_en', null)
          .select('hash')
        if (error) return json({ error: error.message }, 500)
        if (!data || data.length === 0) {
          await admin.from('recuperacion_intentos').insert({ user_id: uid })
          return json({ error: 'Ese código no es válido o ya se usó.' }, 400)
        }

        // Código correcto: quitamos sus apps de autenticación
        const { data: lista, error: e2 } = await admin.auth.admin.mfa.listFactors({ userId: uid })
        if (e2) return json({ error: e2.message }, 500)
        for (const f of lista?.factors ?? []) {
          if (f.factor_type === 'totp') await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: uid })
        }
        await admin.from('recuperacion_intentos').delete().eq('user_id', uid)
        return json({ ok: true })
      }

      default:
        return json({ error: 'Acción desconocida' }, 400)
    }
  }),
}
