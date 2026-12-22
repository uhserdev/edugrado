// ─────────────────────────────────────────────────────────────
// Cuenta.tsx — Tu cuenta y la sincronización (etapa 18).
// Etapa 30: entrar/crear cuenta usa la pantalla de acceso nueva
// (pantallas/acceso) y se agregó la tarjeta de Seguridad.
// Etapa 31: rediseño (tarjetas, iconos y tu nombre).
// Toda la lógica vive en nube/sync.ts y nube/acceso.ts.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Check, CloudOff, Pencil, RefreshCw, X } from 'lucide-react'
import { cambiarNombre } from '../nube/acceso'
import { elegir, salir, sincronizar, useNube } from '../nube/sync'
import { desactivarPush, pushActivo } from '../nube/push'
import Notificaciones from './Notificaciones'
import Acceso from './acceso/Acceso'
import Seguridad from './Seguridad'
import { Boton, Mensaje, Tarjeta } from '../ui/controles'

const hora = (ms?: number) =>
  ms ? new Date(ms).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca'

// "Laura Gómez" → "LG"; sin nombre, la primera letra del correo
function iniciales(nombre?: string, correo?: string) {
  // filter(Boolean) quita los pedazos vacíos: sin nombre, "".split() da [""] y salía "UNDEFINED"
  const partes = (nombre ?? '').trim().split(/\s+/).filter(Boolean).filter((p) => !/^(mtr[oa]|prof[a]?|lic|dr[a]?)\.?$/i.test(p))
  if (partes.length) return (partes[0][0] + (partes[1]?.[0] ?? '')).toUpperCase()
  return (correo || '?')[0].toUpperCase()
}

export default function Cuenta() {
  const nube = useNube()

  if (nube.fase === 'sin-config') {
    return (
      <Tarjeta titulo="Cuenta y sincronización" icono={<CloudOff size={20} />}>
        <div className="space-y-2">
          <p>La nube todavía no está configurada. La app funciona igual, pero tus datos solo viven en este aparato.</p>
          {import.meta.env.PROD ? (
            // Versión publicada (Vercel): las claves van en el panel de Vercel, no en un archivo.
            <p className="text-sm text-slate-500">
              Para activarla en la versión publicada, agrega las variables <code>VITE_SUPABASE_URL</code> y{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> en Vercel → Settings → Environment Variables y vuelve a publicar
              (docs/PASOS.md, etapa 19).
            </p>
          ) : (
            <p className="text-sm text-slate-500">
              Para activarla, crea el archivo <code>.env.local</code> con las claves de Supabase (docs/PASOS.md, etapa 18) y vuelve a
              correr <code>npm run dev</code>.
            </p>
          )}
        </div>
      </Tarjeta>
    )
  }

  // Sin sesión (elegiste "seguir sin cuenta"): el mismo formulario de acceso, dentro de una tarjeta
  if (nube.fase === 'sin-sesion' || nube.fase === 'cargando') {
    return (
      <section className="mx-auto max-w-md rounded-xl bg-white p-6 shadow">
        <Acceso />
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-white p-5 shadow">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-tinta font-titulo text-xl font-bold text-white">
            {iniciales(nube.nombre, nube.correo)}
          </div>
          <div className="min-w-0 flex-1">
            {/* Etapa 32: escribir o corregir tu nombre */}
            <Nombre nombre={nube.nombre} />
            <p className="truncate text-slate-600">{nube.correo}</p>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
          <span
            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
              nube.fase === 'error' ? 'bg-red-600' : nube.fase === 'sincronizando' ? 'animate-pulse bg-amber-500' : 'bg-green-600'
            }`}
          />
          <p>
            {nube.fase === 'sincronizando' && `Sincronizando… ${nube.pdf ?? ''}`}
            {nube.fase === 'listo' && `Al día. Última sincronización: ${hora(nube.ultima)}`}
            {nube.fase === 'error' && `No se pudo sincronizar: ${nube.error}`}
            {nube.fase === 'elegir' && 'Esperando que elijas qué datos conservar.'}
            {nube.fase === 'segundo-paso' && 'Falta el código de tu app de autenticación.'}
          </p>
        </div>
        {/* Etapa 20: los PDF fallaron, pero lo demás sí se sincronizó */}
        {nube.errorPdf && (
          <div className="mt-2">
            <Mensaje tono="error">PDF de la agenda: {nube.errorPdf}</Mensaje>
          </div>
        )}
        {/* Etapa 35: las fotos del portafolio fallaron (lo demás sí se sincronizó) */}
        {nube.errorFotos && (
          <div className="mt-2">
            <Mensaje tono="error">Fotos del portafolio: {nube.errorFotos}</Mensaje>
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          Se sincroniza sola cada 2 minutos, poco después de cada cambio y cuando vuelve el internet. Sin internet puedes seguir
          trabajando: los cambios suben después. Los PDF de la agenda también se respaldan.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Boton disabled={nube.fase === 'sincronizando' || nube.fase === 'elegir'} onClick={() => void sincronizar()}>
            <RefreshCw size={17} className={nube.fase === 'sincronizando' ? 'animate-spin' : ''} /> Sincronizar ahora
          </Boton>
          <Boton
            variante="secundario"
            onClick={async () => {
              // Etapa 24: al salir, este aparato deja de recibir avisos de tu cuenta
              if (pushActivo()) await desactivarPush().catch(() => {})
              await salir()
            }}
          >
            Cerrar sesión
          </Boton>
        </div>
      </div>

      {nube.fase === 'elegir' && nube.conteos && (
        <div className="space-y-2 rounded-xl bg-amber-50 p-5 ring-1 ring-amber-300">
          <h3 className="font-semibold">Primera vez en este aparato</h3>
          <p className="text-sm">
            Hay <b>{nube.conteos.local}</b> registros en este aparato y <b>{nube.conteos.nube}</b> en tu cuenta. ¿Con cuáles te
            quedas? Los otros se reemplazan.
          </p>
          <Boton
            ancho
            onClick={() => {
              if (confirm('Se borrarán los datos de ESTE aparato y se bajarán los de tu cuenta. ¿Seguir?')) void elegir('nube')
            }}
          >
            Usar los de mi cuenta (nube)
          </Boton>
          <Boton
            ancho
            variante="secundario"
            onClick={() => {
              if (confirm('Se reemplazarán los datos de tu CUENTA por los de este aparato. ¿Seguir?')) void elegir('dispositivo')
            }}
          >
            Usar los de este aparato
          </Boton>
        </div>
      )}

      {/* Etapa 30: contraseña, verificación en dos pasos y sesiones */}
      <Seguridad />

      {/* Etapa 24: avisos con la app cerrada */}
      <Notificaciones />

      <p className="text-center text-xs text-slate-500">
        Al cerrar sesión tus datos se quedan en este aparato; solo se deja de sincronizar.
      </p>
    </section>
  )
}

// Etapa 32: tu nombre, con un lápiz para cambiarlo. Sin nombre: "Agrega tu nombre".
function Nombre({ nombre }: { nombre?: string }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [esperando, setEsperando] = useState(false)

  if (!editando)
    return (
      <div className="flex items-center gap-1.5">
        <h2 className="truncate text-xl font-bold text-slate-900">{nombre || 'Tu cuenta'}</h2>
        <button
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-50"
          onClick={() => {
            setTexto(nombre ?? '')
            setError('')
            setEditando(true)
          }}
          aria-label={nombre ? 'Cambiar tu nombre' : 'Agregar tu nombre'}
        >
          <Pencil size={15} />
          {!nombre && 'Agrega tu nombre'}
        </button>
      </div>
    )

  return (
    <form
      className="space-y-1"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!texto.trim()) return setError('Escribe tu nombre.')
        setEsperando(true)
        try {
          await cambiarNombre(texto)
          setEditando(false)
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        } finally {
          setEsperando(false)
        }
      }}
    >
      <div className="flex items-center gap-1.5">
        <input
          autoFocus
          aria-label="Tu nombre"
          className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 font-semibold"
          placeholder="Ej. Mtra. Laura Gómez"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={60}
        />
        <button disabled={esperando} className="rounded-lg bg-tinta p-2 text-white hover:bg-blue-700 disabled:opacity-50" aria-label="Guardar nombre">
          <Check size={17} />
        </button>
        <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Cancelar" onClick={() => setEditando(false)}>
          <X size={17} />
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </form>
  )
}
