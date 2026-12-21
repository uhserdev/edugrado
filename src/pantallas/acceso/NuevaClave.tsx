// ─────────────────────────────────────────────────────────────
// NuevaClave.tsx — Elige tu contraseña nueva (etapa 30).
// Aparece después del enlace o código de "Olvidé mi contraseña".
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { cambiarClave, fuerzaClave } from '../../nube/acceso'
import { terminarNuevaClave, useNube } from '../../nube/sync'
import { Boton, Campo, Mensaje } from '../../ui/controles'

export default function NuevaClave() {
  const nube = useNube()
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [error, setError] = useState('')
  const [esperando, setEsperando] = useState(false)
  const fuerza = fuerzaClave(clave)

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold text-slate-900">Elige tu contraseña nueva</h2>
        <p className="text-slate-600">Para {nube.correo ?? 'tu cuenta'}. La anterior deja de funcionar.</p>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          setError('')
          if (clave.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.')
          if (clave !== clave2) return setError('Las dos contraseñas no coinciden.')
          setEsperando(true)
          try {
            await cambiarClave(clave)
            terminarNuevaClave()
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
          ayuda={clave ? ['Muy corta', 'Aceptable', 'Buena', 'Muy buena', 'Excelente'][fuerza] : 'Mínimo 8 caracteres.'}
        />
        <Campo etiqueta="Repítela" type="password" autoComplete="new-password" value={clave2} onChange={(e) => setClave2(e.target.value)} />
        {error && <Mensaje tono="error">{error}</Mensaje>}
        <Boton ancho disabled={esperando}>{esperando ? 'Guardando…' : 'Guardar contraseña'}</Boton>
      </form>
      <button className="w-full text-center text-sm text-slate-600 hover:underline" onClick={terminarNuevaClave}>
        Ahora no
      </button>
    </div>
  )
}
