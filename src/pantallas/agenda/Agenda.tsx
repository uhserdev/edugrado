// Agenda.tsx — Pantalla con 4 pestañas: horario, planeaciones (etapa 22), recordatorios y PDF.
import type { Pantalla, PestanaAgenda } from '../../App'
import Horario from './Horario'
import Recordatorios from './Recordatorios'
import MisPdf from './MisPdf'
import Planeaciones from '../planeaciones/Planeaciones'

type Props = { pestana: PestanaAgenda; ir: (p: Pantalla) => void }

const pestanas: { id: PestanaAgenda; texto: string }[] = [
  { id: 'horario', texto: '🕘 Horario' },
  { id: 'planeaciones', texto: '📝 Planeaciones' }, // etapa 22
  { id: 'recordatorios', texto: '⏰ Recordatorios' },
  { id: 'pdf', texto: '📄 Mi agenda PDF' },
]

export default function Agenda({ pestana, ir }: Props) {
  return (
    <section>
      <nav className="flex gap-2 mb-4 overflow-x-auto">
        {pestanas.map((p) => (
          <button
            key={p.id}
            onClick={() => ir({ tipo: 'agenda', pestana: p.id })}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium border ${
              pestana === p.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </nav>
      {pestana === 'horario' && <Horario ir={ir} />}
      {pestana === 'planeaciones' && <Planeaciones ir={ir} />}
      {pestana === 'recordatorios' && <Recordatorios />}
      {pestana === 'pdf' && <MisPdf ir={ir} />}
    </section>
  )
}
