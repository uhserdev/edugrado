// MisPdf.tsx — Lista de agendas PDF: subir una propia, crear una desde
// plantilla, abrirla para escribir encima, exportarla o borrarla.
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoy, type AgendaPdf } from '../../db'
import { useNube } from '../../nube/sync'
import type { Pantalla } from '../../App'
import { PLANTILLAS, type TipoPlantilla } from '../../pdf/plantillas'

// Las librerías de PDF pesan bastante: las cargamos solo al usarlas
// con import() ("carga diferida"). Así la app abre más rápido.
const libPdf = () => import('../../pdf/pdf')
const libExportar = () => import('../../pdf/exportar')

// Etapa 20: una etiquetita que dice si el PDF ya está respaldado en la nube
function etiquetaNube(a: AgendaPdf): string {
  if (!a.archivo) return '⬇️ descargando de la nube…'
  if (a._subido && a._subido === a.archivoVer) return '☁️ en la nube'
  return '⏫ falta subir a la nube'
}

export default function MisPdf({ ir }: { ir: (p: Pantalla) => void }) {
  const agendas = useLiveQuery(() => db.agendas.orderBy('nombre').toArray())
  const [tipo, setTipo] = useState<TipoPlantilla>('semanal')
  const [paginas, setPaginas] = useState(5)
  const [ocupado, setOcupado] = useState('')
  const nube = useNube()
  const conCuenta = nube.fase !== 'sin-config' && nube.fase !== 'sin-sesion'

  // Etapa 20: no se puede abrir un PDF que aún no termina de descargarse
  function abrir(a: AgendaPdf) {
    if (!a.archivo) return alert('Este PDF todavía se está descargando de la nube. Conéctate a internet y espera un momento.')
    ir({ tipo: 'editor', agendaId: a.id })
  }

  // Pide al navegador que NO borre nuestros datos si falta espacio
  const proteger = () => navigator.storage?.persist?.()

  async function guardar(nombre: string, archivo: Blob) {
    const n = await (await libPdf()).contarPaginas(archivo)
    const id = await db.agendas.add({ nombre, creada: hoy(), paginas: n, archivo })
    proteger()
    ir({ tipo: 'editor', agendaId: id })
  }

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite volver a elegir el mismo archivo
    if (!archivo) return
    setOcupado('Leyendo PDF…')
    try {
      await guardar(archivo.name.replace(/\.pdf$/i, ''), archivo)
    } catch {
      alert('No pude abrir ese archivo. ¿Es un PDF válido y sin contraseña?')
    } finally {
      setOcupado('')
    }
  }

  async function desdePlantilla() {
    setOcupado('Creando agenda…')
    const p = PLANTILLAS.find((x) => x.id === tipo)!
    const { crearPlantilla } = await libPdf()
    await guardar(p.nombre.replace(/^\S+\s/, ''), await crearPlantilla(tipo, paginas))
    setOcupado('')
  }

  async function exportar(id: number, nombre: string) {
    setOcupado('Preparando PDF…')
    try {
      const { entregarArchivo, exportarPdf } = await libExportar()
      await entregarArchivo(await exportarPdf(id), `${nombre} (anotada).pdf`)
    } catch (err) {
      alert('No se pudo exportar: ' + (err as Error).message)
    } finally {
      setOcupado('')
    }
  }

  async function renombrar(id: number, actual: string) {
    const nombre = prompt('Nuevo nombre', actual)?.trim()
    if (nombre) await db.agendas.update(id, { nombre })
  }

  async function borrar(id: number, nombre: string) {
    if (!confirm(`¿Eliminar "${nombre}" y todo lo que escribiste en ella?`)) return
    // "transaction" = las dos cosas se hacen juntas o ninguna
    await db.transaction('rw', db.agendas, db.anotaciones, async () => {
      await db.anotaciones.where('agendaId').equals(id).delete()
      await db.agendas.delete(id)
    })
  }

  return (
    <div className="max-w-3xl">
      {ocupado && (
        <div className="fixed inset-0 bg-black/30 z-50 grid place-items-center">
          <div className="bg-white rounded-xl p-6 shadow-lg">⏳ {ocupado}</div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4 mb-6">
        <label className="bg-white rounded-xl shadow p-4 border-2 border-dashed border-blue-300 cursor-pointer hover:bg-blue-50 block">
          <div className="text-lg font-semibold">📤 Subir mi agenda (PDF)</div>
          <p className="text-sm text-slate-500">
            Tu planificador, formato de la escuela o cualquier PDF. Luego podrás escribir, dibujar y marcar encima.
          </p>
          <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={subir} />
        </label>

        <div className="bg-white rounded-xl shadow p-4 space-y-2">
          <div className="text-lg font-semibold">✨ Crear desde plantilla</div>
          <select className="w-full border rounded-lg px-2 py-2" value={tipo} onChange={(e) => setTipo(e.target.value as TipoPlantilla)}>
            {PLANTILLAS.map((p) => (
              <option key={p.id} value={p.id}>{p.nombre} — {p.desc}</option>
            ))}
          </select>
          <div className="flex gap-2 items-center">
            <label className="text-sm">Páginas</label>
            <input type="number" min={1} max={60} className="w-20 border rounded-lg px-2 py-1" value={paginas}
              onChange={(e) => setPaginas(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} />
            <button className="ml-auto bg-blue-600 text-white rounded-lg px-4 py-2" onClick={desdePlantilla}>Crear</button>
          </div>
        </div>
      </div>

      <h3 className="font-semibold mb-2">Mis agendas</h3>
      {agendas?.length === 0 && <p className="text-slate-500">Todavía no tienes agendas PDF.</p>}
      <ul className="space-y-2">
        {agendas?.map((a) => (
          <li key={a.id} className="bg-white rounded-xl shadow p-4 flex flex-wrap items-center gap-2">
            <button className="flex-1 text-left min-w-40" onClick={() => abrir(a)}>
              <div className="font-medium">📄 {a.nombre}</div>
              <div className="text-xs text-slate-500">
                {a.paginas} páginas · creada {a.creada}
                {conCuenta && ` · ${etiquetaNube(a)}`}
              </div>
            </button>
            <button className="text-sm bg-blue-600 text-white rounded-lg px-3 py-1" onClick={() => abrir(a)}>
              ✏️ Abrir
            </button>
            <button className="text-sm border rounded-lg px-3 py-1" onClick={() => exportar(a.id, a.nombre)}>⬇️ Exportar</button>
            <button className="text-sm border rounded-lg px-3 py-1" onClick={() => renombrar(a.id, a.nombre)}>Renombrar</button>
            <button className="text-sm text-red-600 border border-red-200 rounded-lg px-3 py-1" onClick={() => borrar(a.id, a.nombre)}>🗑️</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
