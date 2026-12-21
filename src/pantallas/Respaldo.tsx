// ─────────────────────────────────────────────────────────────
// Respaldo.tsx — Descargar TODOS tus datos a un archivo y
// restaurarlos después (etapa 27). Se ve en ☁️ Cuenta, abajo,
// con o sin cuenta de la nube.
// ─────────────────────────────────────────────────────────────
import { HardDriveDownload } from 'lucide-react'
import { useState } from 'react'
import { useNube } from '../nube/sync'
import { abrirRespaldo, conteosActuales, descargarRespaldo, restaurar, ultimoRespaldo, type ModoRestaurar } from '../respaldo/datos'
import { conteosDe, diasDesde, resumenRespaldo, type Respaldo as ArchivoRespaldo } from '../respaldo/formato'

const fechaHora = (ms: number) => new Date(ms).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })

export default function Respaldo() {
  const nube = useNube()
  const conCuenta = nube.fase !== 'sin-config' && nube.fase !== 'sin-sesion'
  const [ultimo, setUltimo] = useState(ultimoRespaldo)
  const [ocupado, setOcupado] = useState<'' | 'bajar' | 'abrir' | 'restaurar'>('')
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState('')
  // El respaldo que abriste y cuánto tienes ahora, para compararlos
  const [abierto, setAbierto] = useState<{ r: ArchivoRespaldo; nombre: string; actuales: Record<string, number> } | null>(null)
  const [modo, setModo] = useState<ModoRestaurar>('reemplazar')

  async function bajar() {
    setError('')
    setHecho('')
    setOcupado('bajar')
    try {
      await descargarRespaldo()
      setUltimo(ultimoRespaldo())
    } catch (e) {
      setError('No se pudo crear el respaldo: ' + (e as Error).message)
    } finally {
      setOcupado('')
    }
  }

  async function abrir(archivo: File | undefined) {
    if (!archivo) return
    setError('')
    setHecho('')
    setOcupado('abrir')
    try {
      const r = await abrirRespaldo(archivo)
      setAbierto({ r, nombre: archivo.name, actuales: await conteosActuales() })
      setModo('reemplazar')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado('')
    }
  }

  async function aplicar() {
    if (!abierto) return
    const aviso =
      modo === 'reemplazar'
        ? 'Tus datos de este aparato quedarán IGUAL que en el respaldo. Lo que hayas hecho después de esa fecha se pierde.' +
          (conCuenta ? ' También se cambian en tu cuenta y en tus otros aparatos.' : '') +
          '\n\n¿Seguir?'
        : 'Se agregará lo que te falte del respaldo. No se borra ni se cambia nada de lo que tienes. ¿Seguir?'
    if (!confirm(aviso)) return
    setOcupado('restaurar')
    try {
      const r = await restaurar(abierto.r, modo)
      setAbierto(null)
      setHecho(
        modo === 'reemplazar'
          ? `✅ Listo: restauraste ${r.agregados} registros${r.borrados ? ` y se quitaron ${r.borrados} que no venían en el respaldo` : ''}.`
          : r.agregados
            ? `✅ Listo: se agregaron ${r.agregados} registros que te faltaban.`
            : '✅ No faltaba nada: ya tenías todo lo del respaldo.',
      )
    } catch (e) {
      setError('No se pudo restaurar (no se cambió nada): ' + (e as Error).message)
    } finally {
      setOcupado('')
    }
  }

  const [ahora] = useState(() => Date.now()) // la hora al abrir la pantalla
  const dias = diasDesde(ultimo, ahora)

  return (
    <section className="bg-white rounded-xl shadow p-5 space-y-3 mt-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <HardDriveDownload size={20} className="text-blue-600" /> Respaldo en archivo
      </h2>
      <p className="text-sm text-slate-600">
        Descarga <b>todos</b> tus datos (grupos, alumnos, listas, calificaciones, agenda con sus PDF, planeaciones, avisos,
        diario…) en un solo archivo <code>.json</code>. Guárdalo en tu USB, Drive o correo. Con él recuperas todo en este
        aparato o en otro, <b>aunque no tengas cuenta</b>.
      </p>
      <p className="text-sm">
        Último respaldo en este aparato:{' '}
        <b>{ultimo ? `${fechaHora(ultimo)}${dias ? ` (hace ${dias} día${dias === 1 ? '' : 's'})` : ''}` : 'nunca'}</b>
      </p>
      <button
        className="w-full bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
        disabled={!!ocupado}
        onClick={() => void bajar()}
      >
        {ocupado === 'bajar' ? 'Preparando…' : 'Descargar respaldo'}
      </button>

      <label className={`block w-full border border-blue-600 text-blue-700 rounded-lg py-2 text-center cursor-pointer ${ocupado ? 'opacity-50 pointer-events-none' : ''}`}>
        {ocupado === 'abrir' ? 'Leyendo…' : 'Restaurar desde un archivo…'}
        <input
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            void abrir(e.target.files?.[0])
            e.target.value = '' // para poder elegir el mismo archivo otra vez
          }}
        />
      </label>

      {error && <p className="text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg p-2">⚠️ {error}</p>}
      {hecho && <p className="text-sm bg-green-50 border border-green-200 rounded-lg p-2">{hecho}</p>}

      {abierto && (
        <div className="border rounded-xl p-3 space-y-3 bg-slate-50">
          <p className="text-sm">
            📄 <b>{abierto.nombre}</b>
            <br />
            Creado el {abierto.r.creado ? fechaHora(Date.parse(abierto.r.creado)) : '(fecha desconocida)'}
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="font-normal">Qué</th>
                <th className="font-normal text-right">En el respaldo</th>
                <th className="font-normal text-right">Tienes ahora</th>
              </tr>
            </thead>
            <tbody>
              {resumenRespaldo(conteosDe(abierto.r)).map((x) => (
                <tr key={x.tabla} className="border-t">
                  <td className="py-0.5">{x.nombre}</td>
                  <td className="text-right">{x.n}</td>
                  <td className="text-right text-slate-500">{abierto.actuales[x.tabla] ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <fieldset className="space-y-2 text-sm">
            <label className="flex gap-2 items-start">
              <input type="radio" name="modo" checked={modo === 'reemplazar'} onChange={() => setModo('reemplazar')} />
              <span>
                <b>Reemplazar todo</b>: este aparato queda exactamente como en el respaldo. Úsalo en un aparato nuevo o
                para regresar a esa fecha.
              </span>
            </label>
            <label className="flex gap-2 items-start">
              <input type="radio" name="modo" checked={modo === 'combinar'} onChange={() => setModo('combinar')} />
              <span>
                <b>Solo agregar lo que me falta</b>: no borra ni cambia nada tuyo. Úsalo para recuperar algo que borraste
                por error.
              </span>
            </label>
          </fieldset>

          {modo === 'reemplazar' && (
            <p className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-2">
              💡 ¿Por si acaso? Toca primero <b>Descargar respaldo</b> (arriba) para guardar cómo está todo ahora.
              {conCuenta && ' Como tienes sesión abierta, el cambio también llega a tu cuenta y a tus otros aparatos.'}
            </p>
          )}

          <div className="flex gap-2">
            <button
              className="flex-1 bg-blue-600 text-white rounded-lg py-2 disabled:opacity-50"
              disabled={!!ocupado}
              onClick={() => void aplicar()}
            >
              {ocupado === 'restaurar' ? '⏳ Restaurando…' : modo === 'reemplazar' ? 'Reemplazar mis datos' : 'Agregar lo que falta'}
            </button>
            <button className="border rounded-lg px-3 py-2" disabled={!!ocupado} onClick={() => setAbierto(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
