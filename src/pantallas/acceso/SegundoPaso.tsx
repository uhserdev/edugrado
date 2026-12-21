// ─────────────────────────────────────────────────────────────
// SegundoPaso.tsx — Pide el código de tu app de autenticación
// (etapa 30). Aparece cuando entraste con tu contraseña (o código,
// o Google) y tu cuenta tiene la verificación en dos pasos activada.
// Mientras no lo escribas, la app NO sincroniza con tu cuenta.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { LifeBuoy, ShieldCheck } from 'lucide-react'
import { usarCodigoRecuperacion, verificarSegundoPaso } from '../../nube/acceso'
import { salir, useNube } from '../../nube/sync'
import { Boton, CampoCodigo, Campo, Mensaje } from '../../ui/controles'

export default function SegundoPaso() {
  const nube = useNube()
  const [modo, setModo] = useState<'app' | 'recuperar'>('app')
  const [codigo, setCodigo] = useState('')
  const [respaldo, setRespaldo] = useState('')
  const [error, setError] = useState('')
  const [esperando, setEsperando] = useState(false)

  async function hacer(fn: () => Promise<void>) {
    setError('')
    setEsperando(true)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setCodigo('')
    } finally {
      setEsperando(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
        {modo === 'app' ? <ShieldCheck size={26} /> : <LifeBuoy size={26} />}
      </div>
      {modo === 'app' ? (
        <>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold text-slate-900">Verificación en dos pasos</h2>
            <p className="text-slate-600">
              Abre tu app de autenticación y escribe el código de 6 dígitos de <b className="text-slate-900">EduGrado</b>
              {nube.correo && <> ({nube.correo})</>}.
            </p>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void hacer(() => verificarSegundoPaso(codigo))
            }}
          >
            <CampoCodigo valor={codigo} cambiar={setCodigo} largo={6} />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando || codigo.length !== 6}>{esperando ? 'Revisando…' : 'Verificar'}</Boton>
          </form>
          <button className="w-full text-center text-sm font-semibold text-blue-700 hover:underline" onClick={() => { setModo('recuperar'); setError('') }}>
            No tengo mi teléfono
          </button>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold text-slate-900">Usa un código de recuperación</h2>
            <p className="text-slate-600">
              Son los 10 códigos que guardaste al activar la verificación (como <span className="font-mono">K7QD-M2XP</span>). Al
              usar uno, quitamos tu app de autenticación anterior para que puedas configurar la nueva.
            </p>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void hacer(() => usarCodigoRecuperacion(respaldo))
            }}
          >
            <Campo
              etiqueta="Código de recuperación"
              value={respaldo}
              onChange={(e) => setRespaldo(e.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="font-mono tracking-widest"
              placeholder="XXXX-XXXX"
              autoFocus
            />
            {error && <Mensaje tono="error">{error}</Mensaje>}
            <Boton ancho disabled={esperando || respaldo.replace(/[^A-Z0-9]/g, '').length < 8}>Recuperar mi cuenta</Boton>
          </form>
          <Mensaje>
            ¿Tampoco tienes los códigos? Pide a quien administra tu proyecto de Supabase que quite tu app de autenticación
            (docs/PASOS.md, etapa 30.9).
          </Mensaje>
          <button className="w-full text-center text-sm font-semibold text-blue-700 hover:underline" onClick={() => { setModo('app'); setError('') }}>
            Ya tengo mi teléfono
          </button>
        </>
      )}
      <div className="border-t border-slate-200 pt-4 text-center">
        <button className="text-sm text-slate-600 hover:text-slate-900 hover:underline" onClick={() => void salir()}>
          Cancelar y cerrar sesión
        </button>
      </div>
    </div>
  )
}
