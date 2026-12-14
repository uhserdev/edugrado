// Asistente: la primera vez que abres Calificaciones en un grupo,
// eliges escala, periodos y criterios en 3 clics. Todo se puede cambiar después.
import { useState } from 'react'
import { crearConfiguracion, plantillasCriterios, plantillasPeriodos } from '../../calificaciones/datos'

type Props = { grupoId: number; nombreGrupo: string }

export default function Asistente({ grupoId, nombreGrupo }: Props) {
  const [escala, setEscala] = useState(10)
  const [iPeriodos, setIPeriodos] = useState(0)
  const [iCriterios, setICriterios] = useState(0)

  const opcion = (activa: boolean) =>
    `w-full text-left border-2 rounded-xl p-3 ${activa ? 'border-blue-600 bg-blue-50' : 'border-slate-200 bg-white'}`

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Configurar calificaciones · {nombreGrupo}</h2>
        <p className="text-sm text-slate-600">
          Elige cómo evalúas. Es solo un punto de partida: después puedes cambiar nombres, porcentajes y fechas.
        </p>
      </div>

      <div>
        <h3 className="font-medium mb-2">1. Escala</h3>
        <div className="grid grid-cols-2 gap-2">
          <button className={opcion(escala === 10)} onClick={() => setEscala(10)}>
            <b>0 a 10</b>
            <span className="block text-sm text-slate-600">Mínimo 6 · 1 decimal truncado (SEP)</span>
          </button>
          <button className={opcion(escala === 100)} onClick={() => setEscala(100)}>
            <b>0 a 100</b>
            <span className="block text-sm text-slate-600">Mínimo 60 · sin decimales</span>
          </button>
        </div>
      </div>

      <div>
        <h3 className="font-medium mb-2">2. Periodos de evaluación</h3>
        <div className="grid sm:grid-cols-2 gap-2">
          {plantillasPeriodos.map((p, i) => (
            <button key={p.nombre} className={opcion(i === iPeriodos)} onClick={() => setIPeriodos(i)}>
              <b>{p.nombre}</b>
              <span className="block text-sm text-slate-600">{p.periodos.join(' · ')}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-medium mb-2">3. Criterios y porcentajes</h3>
        <div className="grid sm:grid-cols-3 gap-2">
          {plantillasCriterios.map((p, i) => (
            <button key={p.nombre} className={opcion(i === iCriterios)} onClick={() => setICriterios(i)}>
              <b>{p.nombre}</b>
              <ul className="text-sm text-slate-600 mt-1">
                {p.criterios.map((c) => (
                  <li key={c.nombre}>
                    {c.nombre}: {c.peso} %
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </div>

      <button
        className="bg-blue-600 text-white rounded-lg px-5 py-3 font-medium"
        onClick={() =>
          crearConfiguracion(
            grupoId,
            escala,
            plantillasPeriodos[iPeriodos].periodos,
            plantillasCriterios[iCriterios].criterios,
          )
        }
      >
        Empezar a calificar
      </button>
    </div>
  )
}
