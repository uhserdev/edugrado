// ─────────────────────────────────────────────────────────────
// Notificaciones.tsx — Etapa 24. Activar los avisos en ESTE aparato
// y elegir qué avisar. Aparece en "Cuenta" cuando hay sesión.
// Toda la lógica vive en nube/push.ts.
// ─────────────────────────────────────────────────────────────
import { Bell } from 'lucide-react'
import { useState } from 'react'
import {
  activarPush,
  desactivarPush,
  esIphone,
  PREF_INICIAL,
  prefsGuardadas,
  probarPush,
  soporte,
  type Preferencias,
} from '../nube/push'

export default function Notificaciones() {
  const [prefs, setPrefs] = useState<Preferencias>(prefsGuardadas() ?? PREF_INICIAL)
  const [activo, setActivo] = useState(prefsGuardadas() !== null)
  const [cambios, setCambios] = useState(false) // hay preferencias sin guardar
  const [esperando, setEsperando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const sop = soporte()

  // Envuelve cada botón: muestra "esperando" y el mensaje de resultado
  async function hacer(accion: () => Promise<string>) {
    setEsperando(true)
    setAviso(null)
    try {
      setAviso({ ok: true, texto: await accion() })
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error ? e.message : String(e) })
    } finally {
      setEsperando(false)
    }
  }

  const cambiar = (p: Partial<Preferencias>) => {
    setPrefs({ ...prefs, ...p })
    setCambios(true)
  }

  if (sop === 'iphone-instalar') {
    return (
      <Caja>
        <p className="text-sm">
          En iPhone y iPad los avisos solo funcionan con la app <b>instalada</b> (iOS 16.4 o más nuevo):
        </p>
        <ol className="text-sm list-decimal pl-5 space-y-1">
          <li>Abre esta página en <b>Safari</b>.</li>
          <li>Toca el botón Compartir (el cuadro con la flecha ↑).</li>
          <li>Elige <b>“Agregar a pantalla de inicio”</b>.</li>
          <li>Abre EduGrado desde el ícono nuevo y vuelve aquí.</li>
        </ol>
      </Caja>
    )
  }
  if (sop === 'sin-soporte') {
    return (
      <Caja>
        <p className="text-sm">Este navegador no permite notificaciones push. Prueba con Chrome, Edge, Firefox o Safari.</p>
      </Caja>
    )
  }

  const bloqueado = Notification.permission === 'denied'

  return (
    <Caja>
      <p className="text-xs text-slate-500">
        Te avisan aunque la app esté cerrada. Se activan por aparato: hazlo en cada teléfono o PC donde los quieras.
      </p>

      {/* Qué avisar */}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="w-5 h-5 accent-blue-600"
          checked={prefs.recordatorios}
          onChange={(e) => cambiar({ recordatorios: e.target.checked })}
        />
        Recordatorios, a su hora
      </label>
      <label className="flex items-center gap-2 flex-wrap">
        Clases:
        <select
          className="border rounded-lg px-2 py-1"
          value={prefs.clases_min ?? 'no'}
          onChange={(e) => cambiar({ clases_min: e.target.value === 'no' ? null : Number(e.target.value) })}
        >
          <option value="no">no avisar</option>
          <option value="0">al empezar</option>
          <option value="5">5 min antes</option>
          <option value="10">10 min antes</option>
          <option value="15">15 min antes</option>
        </select>
      </label>
      {/* Etapa 26: aviso si una clase ya empezó y no has pasado lista */}
      <label className="flex items-center gap-2 flex-wrap">
        Si no pasé lista:
        <select
          className="border rounded-lg px-2 py-1"
          value={prefs.lista_min ?? 'no'}
          onChange={(e) => cambiar({ lista_min: e.target.value === 'no' ? null : Number(e.target.value) })}
        >
          <option value="no">no avisar</option>
          <option value="5">5 min después de empezar la clase</option>
          <option value="10">10 min después de empezar</option>
          <option value="20">20 min después de empezar</option>
          <option value="-1">al terminar la clase</option>
        </select>
      </label>
      <label className="flex items-center gap-2 flex-wrap">
        Resumen del día:
        <select
          className="border rounded-lg px-2 py-1"
          value={prefs.resumen ? 'si' : 'no'}
          onChange={(e) => cambiar({ resumen: e.target.value === 'si' ? (prefs.resumen ?? '07:00') : null })}
        >
          <option value="no">no</option>
          <option value="si">sí, a las</option>
        </select>
        {prefs.resumen && (
          <input
            type="time"
            className="border rounded-lg px-2 py-1"
            value={prefs.resumen}
            onChange={(e) => e.target.value && cambiar({ resumen: e.target.value })}
          />
        )}
      </label>

      {bloqueado && (
        <p className="text-sm bg-amber-50 border border-amber-200 rounded-lg p-2">
          Bloqueaste las notificaciones para esta app. Actívalas en el candado 🔒 junto a la dirección (PC) o en
          Ajustes → Notificaciones (teléfono), y vuelve a intentar.
        </p>
      )}

      {/* Botones */}
      {!activo ? (
        <button
          disabled={esperando || bloqueado}
          className="w-full bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
          onClick={() =>
            void hacer(async () => {
              await activarPush(prefs)
              setActivo(true)
              setCambios(false)
              return '✅ Listo. Este aparato recibirá los avisos. Prueba con “Enviar prueba”.'
            })
          }
        >
          Activar en este aparato
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-green-700">✅ Activas en este aparato.</p>
          {cambios && (
            <button
              disabled={esperando}
              className="w-full bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
              onClick={() =>
                void hacer(async () => {
                  await activarPush(prefs)
                  setCambios(false)
                  return '✅ Preferencias guardadas.'
                })
              }
            >
              💾 Guardar cambios
            </button>
          )}
          <div className="flex gap-2">
            <button
              disabled={esperando}
              className="flex-1 border border-blue-600 text-blue-700 rounded-lg py-2 disabled:opacity-50"
              onClick={() => void hacer(probarPush)}
            >
              📨 Enviar prueba
            </button>
            <button
              disabled={esperando}
              className="flex-1 border rounded-lg py-2 disabled:opacity-50"
              onClick={() =>
                void hacer(async () => {
                  await desactivarPush()
                  setActivo(false)
                  return 'Avisos apagados en este aparato.'
                })
              }
            >
              Desactivar
            </button>
          </div>
        </div>
      )}

      {aviso && (
        <p className={`text-sm rounded-lg p-2 border ${aviso.ok ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
          {aviso.texto}
        </p>
      )}

      <p className="text-xs text-slate-500">
        Los avisos salen de tus datos en la nube: un recordatorio creado sin internet avisa hasta que se sincroniza.
        El de “pasar lista” solo revisa clases de tu horario ligadas a un grupo; si pasaste lista sin internet, puede
        llegarte aunque ya la hayas pasado.
        {esIphone() && ' En iPhone, revisa que “Concentración / No molestar” no los esté ocultando.'}
      </p>
    </Caja>
  )
}

function Caja({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow p-5 space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Bell size={20} className="text-blue-600" /> Notificaciones
      </h2>
      {children}
    </div>
  )
}
