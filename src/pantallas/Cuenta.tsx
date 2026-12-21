// ─────────────────────────────────────────────────────────────
// Cuenta.tsx — Entrar con tu correo y ver la sincronización (etapa 18).
// Toda la lógica vive en nube/sync.ts; aquí solo hay botones.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { crearCuenta, elegir, entrar, salir, sincronizar, useNube } from '../nube/sync'
import { desactivarPush, pushActivo } from '../nube/push'
import Notificaciones from './Notificaciones'

const hora = (ms?: number) =>
  ms ? new Date(ms).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca'

export default function Cuenta() {
  const nube = useNube()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [aviso, setAviso] = useState('')
  const [esperando, setEsperando] = useState(false)

  if (nube.fase === 'sin-config') {
    return (
      <section className="bg-white rounded-xl shadow p-4 space-y-2">
        <h2 className="text-lg font-semibold">☁️ Cuenta y respaldo</h2>
        <p>La nube todavía no está configurada. La app funciona igual, pero tus datos solo viven en este dispositivo.</p>
        {import.meta.env.PROD ? (
          // Versión publicada (Vercel): las claves van en el panel de Vercel, no en un archivo.
          <p className="text-sm text-slate-500">
            Para activarla en la versión publicada, agrega las variables <code>VITE_SUPABASE_URL</code> y{' '}
            <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> en Vercel → Settings → Environment Variables y vuelve a
            publicar (docs/PASOS.md, etapa 19).
          </p>
        ) : (
          <p className="text-sm text-slate-500">
            Para activarla, crea el archivo <code>.env.local</code> con las claves de Supabase (docs/PASOS.md, etapa 18)
            y vuelve a correr <code>npm run dev</code>.
          </p>
        )}
      </section>
    )
  }

  async function enviar(accion: 'entrar' | 'crear') {
    setAviso('')
    if (!correo.includes('@') || clave.length < 6) {
      setAviso('Escribe tu correo y una contraseña de al menos 6 caracteres.')
      return
    }
    setEsperando(true)
    try {
      if (accion === 'entrar') await entrar(correo.trim(), clave)
      else if (await crearCuenta(correo.trim(), clave))
        setAviso('📧 Te enviamos un correo. Abre el enlace para confirmar tu cuenta y luego entra aquí.')
    } catch (e) {
      setAviso(traducir(e instanceof Error ? e.message : String(e)))
    } finally {
      setEsperando(false)
    }
  }

  if (nube.fase === 'sin-sesion') {
    return (
      <section className="bg-white rounded-xl shadow p-4 space-y-3 max-w-md mx-auto">
        <h2 className="text-lg font-semibold">☁️ Cuenta y respaldo</h2>
        <p className="text-sm text-slate-600">
          Entra para respaldar tus datos en la nube y verlos en tu teléfono, tablet y PC. Sin cuenta la app sigue
          funcionando solo en este dispositivo.
        </p>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void enviar('entrar')
          }}
        >
          <input
            className="w-full border rounded-lg px-3 py-2"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.com"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
          <input
            className="w-full border rounded-lg px-3 py-2"
            type="password"
            autoComplete="current-password"
            placeholder="Contraseña (mínimo 6)"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          <div className="flex gap-2">
            <button disabled={esperando} className="flex-1 bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50">
              Entrar
            </button>
            <button
              type="button"
              disabled={esperando}
              className="flex-1 border border-blue-600 text-blue-700 rounded-lg py-2 disabled:opacity-50"
              onClick={() => void enviar('crear')}
            >
              Crear cuenta
            </button>
          </div>
        </form>
        {aviso && <p className="text-sm bg-amber-50 border border-amber-200 rounded-lg p-2">{aviso}</p>}
      </section>
    )
  }

  return (
    <section className="space-y-3 max-w-md mx-auto">
      <div className="bg-white rounded-xl shadow p-4 space-y-2">
        <h2 className="text-lg font-semibold">☁️ Cuenta y respaldo</h2>
        <p>
          Sesión abierta: <b>{nube.correo}</b>
        </p>
        <p className="text-sm">
          {nube.fase === 'sincronizando' && `🔄 Sincronizando… ${nube.pdf ?? ''}`}
          {nube.fase === 'listo' && `✅ Al día. Última sincronización: ${hora(nube.ultima)}`}
          {nube.fase === 'error' && `⚠️ No se pudo sincronizar: ${nube.error}`}
        </p>
        {/* Etapa 20: los PDF fallaron, pero lo demás sí se sincronizó */}
        {nube.errorPdf && (
          <p className="text-sm bg-amber-50 border border-amber-200 rounded-lg p-2">⚠️ PDF de la agenda: {nube.errorPdf}</p>
        )}
        <p className="text-xs text-slate-500">
          Se sincroniza sola cada 2 minutos, poco después de cada cambio y cuando vuelve el internet. Sin internet
          puedes seguir trabajando: los cambios suben después. Los PDF de la agenda también se respaldan (y se
          descargan solos en tus otros aparatos).
        </p>
        <div className="flex gap-2 pt-1">
          <button
            disabled={nube.fase === 'sincronizando' || nube.fase === 'elegir'}
            className="flex-1 bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
            onClick={() => void sincronizar()}
          >
            🔄 Sincronizar ahora
          </button>
          <button
            className="flex-1 border rounded-lg py-2"
            onClick={async () => {
              // Etapa 24: al salir, este aparato deja de recibir avisos de tu cuenta
              if (pushActivo()) await desactivarPush().catch(() => {})
              await salir()
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {nube.fase === 'elegir' && nube.conteos && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2">
          <h3 className="font-semibold">Primera vez en este dispositivo</h3>
          <p className="text-sm">
            Hay <b>{nube.conteos.local}</b> registros en este dispositivo y <b>{nube.conteos.nube}</b> en tu cuenta.
            ¿Con cuáles te quedas? Los otros se reemplazan.
          </p>
          <button
            className="w-full bg-blue-600 text-white rounded-lg py-2"
            onClick={() => {
              if (confirm('Se borrarán los datos de ESTE dispositivo y se bajarán los de tu cuenta. ¿Seguir?'))
                void elegir('nube')
            }}
          >
            ⬇️ Usar los de mi cuenta (nube)
          </button>
          <button
            className="w-full border border-blue-600 text-blue-700 rounded-lg py-2"
            onClick={() => {
              if (confirm('Se reemplazarán los datos de tu CUENTA por los de este dispositivo. ¿Seguir?'))
                void elegir('dispositivo')
            }}
          >
            ⬆️ Usar los de este dispositivo
          </button>
        </div>
      )}

      {/* Etapa 24: avisos con la app cerrada */}
      <Notificaciones />

      <p className="text-xs text-slate-500 text-center">
        Al cerrar sesión tus datos se quedan en este dispositivo; solo se deja de sincronizar.
      </p>
    </section>
  )
}

// Los errores de Supabase vienen en inglés: traducimos los más comunes
function traducir(m: string): string {
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.'
  if (/email not confirmed/i.test(m)) return 'Aún no confirmas tu correo. Busca el mensaje de Supabase (revisa spam).'
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Usa "Entrar".'
  if (/failed to fetch|network/i.test(m)) return 'Sin conexión. Revisa tu internet.'
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera unos minutos.'
  return m
}
