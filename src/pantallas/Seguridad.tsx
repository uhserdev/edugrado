// ─────────────────────────────────────────────────────────────
// Seguridad.tsx — Contraseña, verificación en dos pasos y
// sesiones (etapa 30). Vive dentro de Cuenta, con sesión abierta.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import type { Factor } from '@supabase/supabase-js'
import { KeyRound, LogOut, ShieldCheck, Smartphone } from 'lucide-react'
import {
  cambiarClave,
  cerrarEnTodos,
  codigosQueQuedan,
  confirmarApp,
  fuerzaClave,
  generarCodigos,
  iniciarApp,
  misApps,
  quitarApp,
  textoCodigos,
  type AppNueva,
} from '../nube/acceso'
import { useNube } from '../nube/sync'
import { entregarArchivo } from '../archivos'
import { Boton, Campo, CampoCodigo, Mensaje, Tarjeta } from '../ui/controles'

export default function Seguridad() {
  return (
    <>
      <Tarjeta titulo="Verificación en dos pasos" icono={<ShieldCheck size={20} />}>
        <DosPasos />
      </Tarjeta>
      <Tarjeta titulo="Contraseña" icono={<KeyRound size={20} />}>
        <Clave />
      </Tarjeta>
      <Tarjeta titulo="Sesiones" icono={<LogOut size={20} />}>
        <Sesiones />
      </Tarjeta>
    </>
  )
}

// ── Contraseña ───────────────────────────────────────────────
function Clave() {
  const [abierto, setAbierto] = useState(false)
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const [esperando, setEsperando] = useState(false)

  if (!abierto)
    return (
      <div className="space-y-3">
        {ok && <Mensaje tono="ok">Contraseña guardada.</Mensaje>}
        <p className="text-sm text-slate-600">
          Si entraste con un código o con Google/Microsoft, aquí puedes crear una contraseña para entrar también con ella.
        </p>
        <Boton variante="secundario" onClick={() => { setAbierto(true); setOk(false) }}>Cambiar o crear contraseña</Boton>
      </div>
    )

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (clave.length < 8) return setError('Mínimo 8 caracteres.')
        setEsperando(true)
        setError('')
        try {
          await cambiarClave(clave)
          setOk(true)
          setAbierto(false)
          setClave('')
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err))
        } finally {
          setEsperando(false)
        }
      }}
    >
      <Campo
        etiqueta="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        autoFocus
        value={clave}
        onChange={(e) => setClave(e.target.value)}
        ayuda={clave ? ['Muy corta', 'Aceptable', 'Buena', 'Muy buena', 'Excelente'][fuerzaClave(clave)] : 'Mínimo 8 caracteres.'}
      />
      {error && <Mensaje tono="error">{error}</Mensaje>}
      <div className="flex gap-2">
        <Boton disabled={esperando}>Guardar</Boton>
        <Boton type="button" variante="tenue" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </form>
  )
}

// ── Dos pasos (app de autenticación) ─────────────────────────
type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'lista' } // muestra apps activadas (o el botón de activar)
  | { tipo: 'nueva'; app: AppNueva } // escanear el QR y confirmar
  | { tipo: 'codigos'; codigos: string[] } // los 10 códigos, una sola vez

function DosPasos() {
  const nube = useNube()
  const [apps, setApps] = useState<Factor[]>([])
  const [quedan, setQuedan] = useState<number | null>(null)
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [codigo, setCodigo] = useState('')
  const [nombre, setNombre] = useState('Mi teléfono')
  const [error, setError] = useState('')
  const [esperando, setEsperando] = useState(false)

  // Lee tus apps y cuántos códigos te quedan (sin tocar la pantalla)
  async function leer() {
    try {
      const lista = await misApps()
      const q = lista.length ? await codigosQueQuedan().catch(() => null) : null
      return { lista, q, error: '' }
    } catch (e) {
      return { lista: [] as Factor[], q: null, error: e instanceof Error ? e.message : String(e) }
    }
  }
  function mostrar(r: Awaited<ReturnType<typeof leer>>) {
    setApps(r.lista)
    setQuedan(r.q)
    if (r.error) setError(r.error)
    setEstado((s) => (s.tipo === 'cargando' ? { tipo: 'lista' } : s))
  }
  const recargar = async () => mostrar(await leer())
  useEffect(() => {
    let vivo = true // si sales de la pantalla antes de que conteste, no hacemos nada
    leer().then((r) => vivo && mostrar(r))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function hacer(fn: () => Promise<void>) {
    setError('')
    setEsperando(true)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setEsperando(false)
    }
  }

  if (estado.tipo === 'cargando') return <p className="text-sm text-slate-500">Cargando…</p>

  if (estado.tipo === 'nueva')
    return (
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>Instala una app de autenticación: Google Authenticator, Microsoft Authenticator, Authy o la de tu gestor de contraseñas.</li>
          <li>En la app, toca “agregar” y escanea este código.</li>
          <li>Escribe abajo el código de 6 dígitos que aparece.</li>
        </ol>
        <div className="flex flex-col items-center gap-3 rounded-lg bg-slate-50 p-4 sm:flex-row sm:items-start">
          <img src={estado.app.qr} alt="Código QR para tu app de autenticación" className="h-44 w-44 rounded-md bg-white p-2 ring-1 ring-slate-200" />
          <div className="min-w-0 space-y-1 text-sm">
            <p className="text-slate-600">¿No puedes escanear? Escribe esta clave en la app:</p>
            <p className="break-all rounded-md bg-white px-2 py-1.5 font-mono text-[0.8rem] ring-1 ring-slate-200 select-all">{estado.app.secreto}</p>
          </div>
        </div>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void hacer(async () => {
              await confirmarApp(estado.app.id, codigo)
              setCodigo('')
              // Primera app: creamos de una vez los códigos de recuperación
              if (apps.length === 0) {
                try {
                  const codigos = await generarCodigos()
                  await recargar()
                  setEstado({ tipo: 'codigos', codigos })
                  return
                } catch (err) {
                  setError(`Tu app quedó activada, pero no se pudieron crear los códigos de recuperación: ${(err as Error).message}`)
                }
              }
              await recargar()
              setEstado({ tipo: 'lista' })
            })
          }}
        >
          <CampoCodigo valor={codigo} cambiar={setCodigo} largo={6} />
          {error && <Mensaje tono="error">{error}</Mensaje>}
          <div className="flex gap-2">
            <Boton disabled={esperando || codigo.length !== 6}>Activar</Boton>
            <Boton type="button" variante="tenue" onClick={() => { setEstado({ tipo: 'lista' }); setError(''); void recargar() }}>Cancelar</Boton>
          </div>
        </form>
      </div>
    )

  if (estado.tipo === 'codigos')
    return (
      <div className="space-y-4">
        <Mensaje tono="ok">
          Guarda estos códigos fuera de tu teléfono (impresos o en tu gestor de contraseñas). Cada uno sirve <b>una vez</b> si pierdes tu
          app. No los volveremos a mostrar.
        </Mensaje>
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 font-mono text-[0.95rem] tracking-wider">
          {estado.codigos.map((c) => (
            <li key={c} className="rounded-md bg-white px-2 py-1.5 text-center ring-1 ring-slate-200">{c}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={() => void entregarArchivo(new Blob([textoCodigos(nube.correo ?? '', estado.codigos)], { type: 'text/plain' }), 'edugrado-codigos-recuperacion.txt')}>
            Descargar .txt
          </Boton>
          <Boton variante="secundario" onClick={() => void navigator.clipboard?.writeText(estado.codigos.join('\n'))}>Copiar</Boton>
          <Boton onClick={() => setEstado({ tipo: 'lista' })}>Ya los guardé</Boton>
        </div>
      </div>
    )

  // Lista
  return (
    <div className="space-y-4">
      {apps.length === 0 ? (
        <p className="text-sm text-slate-600">
          Además de tu contraseña (o código, o Google), te pediremos un código de tu teléfono al entrar en un aparato nuevo. Así
          nadie entra a tu cuenta aunque sepa tu contraseña.
        </p>
      ) : (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-green-800">
            <span className="h-2 w-2 rounded-full bg-green-600" /> Activada
          </p>
          <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
            {apps.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                <Smartphone size={18} className="text-slate-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.friendly_name || 'App de autenticación'}</p>
                  <p className="text-xs text-slate-500">Desde {new Date(a.created_at).toLocaleDateString('es-MX', { dateStyle: 'medium' })}</p>
                </div>
                <Boton
                  variante="peligro"
                  className="px-3 py-1.5 text-sm"
                  disabled={esperando}
                  onClick={() => {
                    const ultima = apps.length === 1
                    if (confirm(ultima ? '¿Quitar tu única app? La verificación en dos pasos se desactiva.' : `¿Quitar "${a.friendly_name}"?`))
                      void hacer(async () => {
                        await quitarApp(a.id)
                        await recargar()
                      })
                  }}
                >
                  Quitar
                </Boton>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="text-slate-600">
              Códigos de recuperación: {quedan === null ? 'sin información' : quedan === 0 ? <b className="text-red-700">no te quedan</b> : `te quedan ${quedan}`}
            </span>
            <button
              className="font-semibold text-blue-700 hover:underline disabled:opacity-50"
              disabled={esperando}
              onClick={() => {
                if (quedan && !confirm('Los códigos anteriores dejarán de servir. ¿Crear nuevos?')) return
                void hacer(async () => {
                  const codigos = await generarCodigos()
                  await recargar()
                  setEstado({ tipo: 'codigos', codigos })
                })
              }}
            >
              Crear nuevos
            </button>
          </div>
        </>
      )}
      {error && <Mensaje tono="error">{error}</Mensaje>}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void hacer(async () => setEstado({ tipo: 'nueva', app: await iniciarApp(nombre) }))
        }}
      >
        {apps.length > 0 && (
          <div className="min-w-40 flex-1">
            <Campo etiqueta="Nombre del otro teléfono" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
        )}
        <Boton disabled={esperando} variante={apps.length ? 'secundario' : 'principal'}>
          {apps.length ? 'Agregar otro teléfono' : 'Activar con una app'}
        </Boton>
      </form>
    </div>
  )
}

// ── Sesiones ─────────────────────────────────────────────────
function Sesiones() {
  const [error, setError] = useState('')
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        ¿Perdiste un aparato o entraste en una computadora ajena? Cierra la sesión en todos lados. Los datos de cada aparato no se
        borran, solo dejan de sincronizar.
      </p>
      {error && <Mensaje tono="error">{error}</Mensaje>}
      <Boton
        variante="peligro"
        onClick={() => {
          if (confirm('¿Cerrar la sesión en TODOS tus aparatos, incluido este?'))
            cerrarEnTodos().catch((e) => setError(e instanceof Error ? e.message : String(e)))
        }}
      >
        Cerrar sesión en todos mis aparatos
      </Boton>
    </div>
  )
}
