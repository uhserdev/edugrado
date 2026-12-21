// ─────────────────────────────────────────────────────────────
// Acceso.tsx — Entrar o crear tu cuenta (etapa 30).
//
// Es un pequeño "asistente" con pasos. La variable "paso" dice
// cuál formulario se ve:
//   entrar → correo y contraseña (y los otros métodos)
//   crear → cuenta nueva → confirmar (código del correo)
//   codigo → te mandamos un código → codigo-enviado
//   olvide → te mandamos un código → olvide-enviado → contraseña nueva
// Cuando Supabase acepta, nube/sync.ts se entera solo y la app
// pasa a tus datos: aquí no hay que "navegar" a ningún lado.
// ─────────────────────────────────────────────────────────────
import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Mail } from 'lucide-react'
import {
  crearCuenta,
  enviarCodigo,
  entrarCon,
  entrarConClave,
  fuerzaClave,
  olvideClave,
  proveedores,
  reenviarConfirmacion,
  verificarCodigo,
  type Proveedor,
} from '../../nube/acceso'
import { Boton, Campo, CampoCodigo, Mensaje } from '../../ui/controles'

type Paso =
  | { tipo: 'entrar' }
  | { tipo: 'crear' }
  | { tipo: 'confirmar'; correo: string }
  | { tipo: 'codigo' }
  | { tipo: 'codigo-enviado'; correo: string }
  | { tipo: 'olvide' }
  | { tipo: 'olvide-enviado'; correo: string }

const correoValido = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.trim())

export default function Acceso({ sinCuenta }: { sinCuenta?: () => void }) {
  const [paso, setPaso] = useState<Paso>({ tipo: 'entrar' })
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [nombre, setNombre] = useState('')
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [esperando, setEsperando] = useState(false)

  function ir(p: Paso) {
    setPaso(p)
    setError('')
    setInfo('')
    setCodigo('')
  }

  // Corre una acción mostrando "esperando" y el error en español si falla
  async function hacer(accion: () => Promise<void>) {
    setError('')
    setInfo('')
    setEsperando(true)
    try {
      await accion()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setEsperando(false)
    }
  }

  const enviar = (fn: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault()
    void hacer(fn)
  }

  const c = correo.trim().toLowerCase()
  const fuerza = fuerzaClave(clave)

  return (
    <div className="space-y-5">
      {paso.tipo === 'entrar' && (
        <>
          <Encabezado titulo="Entra a tu cuenta" texto="Tus grupos, listas y calificaciones en tu teléfono, tablet y computadora." />
          <form className="space-y-4" onSubmit={enviar(async () => {
            if (!correoValido(c)) throw new Error('Escribe un correo válido.')
            if (!clave) throw new Error('Escribe tu contraseña.')
            await entrarConClave(c, clave)
          })}>
            <Campo etiqueta="Correo" type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="tu@correo.com" />
            <Campo
              etiqueta="Contraseña"
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              derecha={
                <button type="button" className="text-sm font-semibold text-blue-700 hover:underline" onClick={() => ir({ tipo: 'olvide' })}>
                  ¿La olvidaste?
                </button>
              }
            />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando}>{esperando ? 'Entrando…' : 'Entrar'}</Boton>
          </form>

          <Separador />

          <div className="space-y-2.5">
            <Boton variante="secundario" ancho type="button" onClick={() => ir({ tipo: 'codigo' })}>
              <Mail size={18} /> Entrar con un código por correo
            </Boton>
            {proveedores.map((p) => (
              <BotonProveedor key={p} proveedor={p} disabled={esperando} onClick={() => void hacer(() => entrarCon(p))} />
            ))}
          </div>

          <p className="text-center text-sm text-slate-600">
            ¿Primera vez aquí?{' '}
            <button className="font-semibold text-blue-700 hover:underline" onClick={() => ir({ tipo: 'crear' })}>
              Crea tu cuenta
            </button>
          </p>
        </>
      )}

      {paso.tipo === 'crear' && (
        <>
          <Volver onClick={() => ir({ tipo: 'entrar' })} />
          <Encabezado titulo="Crea tu cuenta" texto="Es gratis. Tus datos que ya están en este aparato se suben a tu cuenta." />
          <form className="space-y-4" onSubmit={enviar(async () => {
            if (!nombre.trim()) throw new Error('Escribe tu nombre.')
            if (!correoValido(c)) throw new Error('Escribe un correo válido.')
            if (clave.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.')
            if (clave !== clave2) throw new Error('Las dos contraseñas no coinciden.')
            const confirmar = await crearCuenta(nombre.trim(), c, clave)
            if (confirmar) ir({ tipo: 'confirmar', correo: c })
          })}>
            <Campo etiqueta="Tu nombre" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Mtra. Laura Gómez" />
            <Campo etiqueta="Correo" type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="tu@correo.com" />
            <Campo
              etiqueta="Contraseña"
              type="password"
              autoComplete="new-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              ayuda={<Fuerza valor={fuerza} vacia={!clave} />}
            />
            <Campo etiqueta="Repite la contraseña" type="password" autoComplete="new-password" value={clave2} onChange={(e) => setClave2(e.target.value)} />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando}>{esperando ? 'Creando…' : 'Crear cuenta'}</Boton>
          </form>
          {proveedores.length > 0 && (
            <>
              <Separador />
              <div className="space-y-2.5">
                {proveedores.map((p) => (
                  <BotonProveedor key={p} proveedor={p} disabled={esperando} onClick={() => void hacer(() => entrarCon(p))} />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {paso.tipo === 'confirmar' && (
        <>
          <Encabezado titulo="Confirma tu correo" texto={<>Te enviamos un mensaje a <b className="text-slate-900">{paso.correo}</b>. Abre el enlace o escribe aquí el código que trae.</>} />
          <form className="space-y-4" onSubmit={enviar(() => verificarCodigo(paso.correo, codigo, 'email'))}>
            <CampoCodigo valor={codigo} cambiar={setCodigo} />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            {info && <Mensaje tono="ok">{info}</Mensaje>}
            <Boton ancho disabled={esperando || codigo.length < 6}>Confirmar</Boton>
          </form>
          <Reenviar esperando={esperando} onClick={() => void hacer(async () => {
            await reenviarConfirmacion(paso.correo)
            setInfo('Listo, te enviamos otro correo.')
          })} />
          <Volver texto="Usar otro correo" onClick={() => ir({ tipo: 'crear' })} />
        </>
      )}

      {paso.tipo === 'codigo' && (
        <>
          <Volver onClick={() => ir({ tipo: 'entrar' })} />
          <Encabezado titulo="Entra sin contraseña" texto="Te enviamos un código de un solo uso a tu correo. Si no tienes cuenta, se crea al entrar." />
          <form className="space-y-4" onSubmit={enviar(async () => {
            if (!correoValido(c)) throw new Error('Escribe un correo válido.')
            await enviarCodigo(c)
            ir({ tipo: 'codigo-enviado', correo: c })
          })}>
            <Campo etiqueta="Correo" type="email" autoComplete="email" autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="tu@correo.com" />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando}>{esperando ? 'Enviando…' : 'Enviarme el código'}</Boton>
          </form>
        </>
      )}

      {paso.tipo === 'codigo-enviado' && (
        <>
          <Volver onClick={() => ir({ tipo: 'codigo' })} />
          <Encabezado titulo="Revisa tu correo" texto={<>Escribe el código que enviamos a <b className="text-slate-900">{paso.correo}</b>. También puedes abrir el enlace del mensaje.</>} />
          <form className="space-y-4" onSubmit={enviar(() => verificarCodigo(paso.correo, codigo, 'email'))}>
            <CampoCodigo valor={codigo} cambiar={setCodigo} />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            {info && <Mensaje tono="ok">{info}</Mensaje>}
            <Boton ancho disabled={esperando || codigo.length < 6}>{esperando ? 'Revisando…' : 'Entrar'}</Boton>
          </form>
          <Reenviar esperando={esperando} onClick={() => void hacer(async () => {
            await enviarCodigo(paso.correo)
            setInfo('Listo, te enviamos un código nuevo.')
          })} />
        </>
      )}

      {paso.tipo === 'olvide' && (
        <>
          <Volver onClick={() => ir({ tipo: 'entrar' })} />
          <Encabezado titulo="Recupera tu cuenta" texto="Te enviamos un código para que pongas una contraseña nueva. Tus datos no se pierden." />
          <form className="space-y-4" onSubmit={enviar(async () => {
            if (!correoValido(c)) throw new Error('Escribe un correo válido.')
            await olvideClave(c)
            ir({ tipo: 'olvide-enviado', correo: c })
          })}>
            <Campo etiqueta="Correo de tu cuenta" type="email" autoComplete="email" autoFocus value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="tu@correo.com" />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando}>{esperando ? 'Enviando…' : 'Enviarme el código'}</Boton>
          </form>
        </>
      )}

      {paso.tipo === 'olvide-enviado' && (
        <>
          <Volver onClick={() => ir({ tipo: 'olvide' })} />
          <Encabezado titulo="Revisa tu correo" texto={<>Si <b className="text-slate-900">{paso.correo}</b> tiene cuenta, te llegó un código. Escríbelo aquí o abre el enlace del mensaje.</>} />
          <form className="space-y-4" onSubmit={enviar(() => verificarCodigo(paso.correo, codigo, 'recovery'))}>
            <CampoCodigo valor={codigo} cambiar={setCodigo} />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando || codigo.length < 6}>Continuar</Boton>
          </form>
          <p className="text-center text-xs text-slate-500">Después de este paso eliges tu contraseña nueva.</p>
        </>
      )}

      {sinCuenta && (paso.tipo === 'entrar' || paso.tipo === 'crear') && (
        <div className="border-t border-slate-200 pt-4 text-center">
          <button className="text-sm text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline" onClick={sinCuenta}>
            Seguir sin cuenta (solo en este aparato)
          </button>
        </div>
      )}
    </div>
  )
}

// ── Piezas pequeñas de esta pantalla ─────────────────────────

function Encabezado({ titulo, texto }: { titulo: string; texto: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h2 className="text-2xl font-bold text-slate-900">{titulo}</h2>
      <p className="text-[0.95rem] leading-relaxed text-slate-600">{texto}</p>
    </div>
  )
}

function Separador() {
  return (
    <div className="flex items-center gap-3 text-xs text-slate-500" aria-hidden="true">
      <span className="h-px flex-1 bg-slate-200" />o<span className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

function Volver({ onClick, texto = 'Atrás' }: { onClick: () => void; texto?: string }) {
  return (
    <button type="button" onClick={onClick} className="-ml-1 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900">
      <ArrowLeft size={16} /> {texto}
    </button>
  )
}

function Reenviar({ onClick, esperando }: { onClick: () => void; esperando: boolean }) {
  return (
    <p className="text-center text-sm text-slate-600">
      ¿No llegó? Revisa en spam o{' '}
      <button disabled={esperando} className="font-semibold text-blue-700 hover:underline disabled:opacity-50" onClick={onClick}>
        envíalo de nuevo
      </button>
    </p>
  )
}

function Fuerza({ valor, vacia }: { valor: number; vacia: boolean }) {
  const textos = ['Muy corta: usa 8 caracteres o más', 'Aceptable', 'Buena', 'Muy buena', 'Excelente']
  const colores = ['bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-green-600', 'bg-green-700']
  if (vacia) return <>Mínimo 8 caracteres. Mejor si mezclas mayúsculas, números y símbolos.</>
  return (
    <span className="flex items-center gap-2">
      <span className="flex flex-1 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= valor ? colores[valor] : 'bg-slate-200'}`} />
        ))}
      </span>
      <span>{textos[valor]}</span>
    </span>
  )
}

// Botones de Google y Microsoft con sus logos oficiales (colores de marca)
function BotonProveedor({ proveedor, onClick, disabled }: { proveedor: Proveedor; onClick: () => void; disabled?: boolean }) {
  return (
    <Boton variante="secundario" ancho type="button" onClick={onClick} disabled={disabled}>
      {proveedor === 'google' ? <LogoGoogle /> : <LogoMicrosoft />}
      Continuar con {proveedor === 'google' ? 'Google' : 'Microsoft'}
    </Boton>
  )
}

function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function LogoMicrosoft() {
  return (
    <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  )
}

