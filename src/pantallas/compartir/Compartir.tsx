// ─────────────────────────────────────────────────────────────
// Compartir.tsx — Compartir con otros docentes (etapa 25).
// Dos pestañas:
//   📤 Enviar:  eliges rúbricas, plantillas y planeaciones → archivo o código
//   📥 Recibir: abres el archivo o pegas el código → eliges qué agregar
// No necesita cuenta ni internet: el archivo viaja por donde quieras.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import type { Pantalla } from '../../App'
import EnviarPaquete from './EnviarPaquete'
import RecibirPaquete from './RecibirPaquete'

type Props = { volver: Pantalla; ir: (p: Pantalla) => void }

export default function Compartir({ volver, ir }: Props) {
  const [pestana, setPestana] = useState<'enviar' | 'recibir'>('enviar')

  const tab = (id: typeof pestana, texto: string) => (
    <button
      className={`px-3 py-2 text-sm font-medium -mb-px border-b-2 ${pestana === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}
      onClick={() => setPestana(id)}
    >
      {texto}
    </button>
  )

  return (
    <section>
      <button className="text-blue-600 mb-2" onClick={() => ir(volver)}>
        ← Volver
      </button>
      <h2 className="text-lg font-semibold mb-1">📦 Compartir con otros docentes</h2>
      <p className="text-sm text-slate-500 mb-3">
        Comparte tus rúbricas, plantillas de avisos y planeaciones. Solo viaja el contenido: nunca tus grupos, alumnos
        ni calificaciones.
      </p>
      <nav className="flex gap-1 mb-4 border-b">
        {tab('enviar', '📤 Enviar')}
        {tab('recibir', '📥 Recibir')}
      </nav>
      {pestana === 'enviar' ? <EnviarPaquete /> : <RecibirPaquete />}
    </section>
  )
}
