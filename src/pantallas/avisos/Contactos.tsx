// ─────────────────────────────────────────────────────────────
// Contactos.tsx — Teléfono y correo del padre, madre o tutor de
// cada alumno (hasta 2 por alumno). Se pueden escribir uno por uno
// o pegar desde Excel una lista completa.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import type { Tutor } from '../../db'
import { correoValido, leerPegado, nombreTutor, telefonoInternacional, type FilaImportada } from '../../avisos/calculo'
import { guardarContacto, guardarLada, importarContactos, leerLada, tutorVacio } from '../../avisos/datos'
import type { DatosAvisos } from './Avisos'

type Props = { av: DatosAvisos; grupoId: number }

export default function Contactos({ av, grupoId }: Props) {
  const [abierto, setAbierto] = useState<number | null>(null) // alumno que estás editando
  const [lada, setLada] = useState(leerLada())
  const conDatos = av.infos.filter((i) => i.tutores.length > 0).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="flex-1">
          <b>{conDatos}</b> de {av.infos.length} alumnos tienen contacto.
        </span>
        <label title="Se agrega a los teléfonos de 10 dígitos para WhatsApp">
          Clave de país:{' '}
          <span className="text-slate-500">+</span>
          <input
            className="w-14 border rounded px-1"
            inputMode="numeric"
            value={lada}
            onChange={(e) => setLada(e.target.value)}
            onBlur={() => {
              guardarLada(lada)
              setLada(leerLada())
            }}
          />
        </label>
      </div>

      <Pegar av={av} grupoId={grupoId} />

      <ul className="bg-white rounded-xl shadow divide-y">
        {av.infos.map((i) => (
          <li key={i.alumno.id} className="p-3">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <div className="font-medium">{i.alumno.nombre}</div>
                {i.tutores.length === 0 && <div className="text-sm text-slate-400">Sin contacto</div>}
                {i.tutores.map((t, n) => (
                  <div key={n} className="text-sm text-slate-600">
                    {nombreTutor(t) || 'Tutor'}
                    {t.telefono && <span className="ml-2">📱 {t.telefono}</span>}
                    {t.telefono && !telefonoInternacional(t.telefono, lada) && (
                      <span className="ml-1 text-red-600" title="Debe tener 10 dígitos (o empezar con + y la clave del país)">
                        ⚠️
                      </span>
                    )}
                    {t.correo && <span className="ml-2">📧 {t.correo}</span>}
                  </div>
                ))}
              </div>
              <button className="text-sm text-blue-600" onClick={() => setAbierto(abierto === i.alumno.id ? null : i.alumno.id)}>
                {abierto === i.alumno.id ? 'Cerrar' : i.tutores.length ? 'Editar' : '+ Agregar'}
              </button>
            </div>
            {abierto === i.alumno.id && (
              <Editor
                inicial={i.tutores}
                guardar={async (tutores) => {
                  await guardarContacto(i.alumno.id, grupoId, tutores)
                  setAbierto(null)
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Formulario de 1 o 2 tutores
function Editor({ inicial, guardar }: { inicial: Tutor[]; guardar: (t: Tutor[]) => void }) {
  const [tutores, setTutores] = useState<Tutor[]>(inicial.length ? inicial : [tutorVacio()])
  const cambiar = (n: number, campo: keyof Tutor, valor: string) =>
    setTutores(tutores.map((t, i) => (i === n ? { ...t, [campo]: valor } : t)))
  const campo = 'border rounded-lg px-2 py-1 w-full'

  return (
    <form
      className="mt-2 space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        guardar(tutores)
      }}
    >
      {tutores.map((t, n) => (
        <fieldset key={n} className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 rounded-lg p-2">
          <legend className="text-xs text-slate-500">Tutor {n + 1}</legend>
          <input className={campo} placeholder="Nombre" value={t.nombre} onChange={(e) => cambiar(n, 'nombre', e.target.value)} />
          <input
            className={campo}
            placeholder="Parentesco (Mamá, Papá…)"
            list="parentescos"
            value={t.parentesco}
            onChange={(e) => cambiar(n, 'parentesco', e.target.value)}
          />
          <input className={campo} type="tel" placeholder="Teléfono (10 dígitos)" value={t.telefono} onChange={(e) => cambiar(n, 'telefono', e.target.value)} />
          <input
            className={`${campo} ${t.correo && !correoValido(t.correo) ? 'border-red-400' : ''}`}
            type="email"
            placeholder="Correo"
            value={t.correo}
            onChange={(e) => cambiar(n, 'correo', e.target.value)}
          />
          {tutores.length > 1 && (
            <button type="button" className="text-xs text-red-600 text-left" onClick={() => setTutores(tutores.filter((_, i) => i !== n))}>
              Quitar este tutor
            </button>
          )}
        </fieldset>
      ))}
      <datalist id="parentescos">
        {['Mamá', 'Papá', 'Abuela', 'Abuelo', 'Tía', 'Tío', 'Tutor(a)'].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <div className="flex gap-2">
        <button className="bg-blue-600 text-white rounded-lg px-4 py-1">Guardar</button>
        {tutores.length < 2 && (
          <button type="button" className="border rounded-lg px-3 py-1 text-sm" onClick={() => setTutores([...tutores, tutorVacio()])}>
            + Otro tutor
          </button>
        )}
      </div>
    </form>
  )
}

// Pegar una lista desde Excel: Alumno | Tutor | Parentesco | Teléfono | Correo
function Pegar({ av, grupoId }: Props) {
  const [texto, setTexto] = useState('')
  const [hecho, setHecho] = useState('')
  const alumnos = av.infos.map((i) => i.alumno)
  const { filas, sinAlumno } = texto.trim() ? leerPegado(texto, alumnos) : { filas: [] as FilaImportada[], sinAlumno: [] }

  return (
    <details className="bg-white rounded-xl shadow p-3">
      <summary className="cursor-pointer font-medium">📋 Pegar contactos desde Excel</summary>
      <p className="text-sm text-slate-600 my-2">
        Copia de Excel las columnas <b>Alumno · Tutor · Parentesco · Teléfono · Correo</b> (el parentesco y el correo son
        opcionales) y pégalas aquí. El nombre del alumno debe ser igual al de tu lista (no importan acentos ni mayúsculas).
      </p>
      <textarea
        className="w-full border rounded-lg px-2 py-1 text-sm font-mono"
        rows={4}
        placeholder={'Ana López\tLaura Pérez\tMamá\t5512345678\tlaura@correo.com'}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          setHecho('')
        }}
      />
      {filas.length > 0 && (
        <p className="text-sm">
          Se reconocieron <b>{filas.length}</b> contacto(s).
        </p>
      )}
      {sinAlumno.length > 0 && <p className="text-sm text-amber-700">No encontré en el grupo a: {sinAlumno.join(', ')}</p>}
      {hecho && <p className="text-sm text-green-700">{hecho}</p>}
      <button
        className="mt-2 bg-blue-600 text-white rounded-lg px-4 py-1 disabled:opacity-40"
        disabled={filas.length === 0}
        onClick={async () => {
          await importarContactos(filas, grupoId)
          setTexto('')
          setHecho(`✓ ${filas.length} contacto(s) guardados.`)
        }}
      >
        Guardar contactos
      </button>
    </details>
  )
}
