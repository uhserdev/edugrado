// Agenda.tsx — Pantalla con 5 pestañas: horario, planeaciones (etapa 22),
// calendario escolar (etapa 33), recordatorios y PDF.
import type { Pantalla, PestanaAgenda } from '../../App'
import Horario from './Horario'
import Recordatorios from './Recordatorios'
import MisPdf from './MisPdf'
import Planeaciones from '../planeaciones/Planeaciones'
import Calendario from './Calendario'
import { AlarmClock, CalendarClock, CalendarRange, FileText, NotebookPen } from 'lucide-react'
import { Pestanas } from '../../ui/navegacion'

type Props = { pestana: PestanaAgenda; ir: (p: Pantalla) => void }

// Etapa 32: íconos en vez de emojis
const pestanas = [
  { id: 'horario' as const, texto: 'Horario', icono: <CalendarClock size={17} /> },
  { id: 'planeaciones' as const, texto: 'Planeaciones', icono: <NotebookPen size={17} /> }, // etapa 22
  { id: 'calendario' as const, texto: 'Calendario', icono: <CalendarRange size={17} /> }, // etapa 33
  { id: 'recordatorios' as const, texto: 'Recordatorios', icono: <AlarmClock size={17} /> },
  { id: 'pdf' as const, texto: 'Mi agenda PDF', icono: <FileText size={17} /> },
]

export default function Agenda({ pestana, ir }: Props) {
  return (
    <section>
      <h2 className="mb-3 text-2xl font-bold text-slate-900">Agenda</h2>
      <Pestanas<PestanaAgenda> opciones={pestanas} activa={pestana} elegir={(id) => ir({ tipo: 'agenda', pestana: id })} />
      {pestana === 'horario' && <Horario ir={ir} />}
      {pestana === 'planeaciones' && <Planeaciones ir={ir} />}
      {pestana === 'calendario' && <Calendario ir={ir} />}
      {pestana === 'recordatorios' && <Recordatorios />}
      {pestana === 'pdf' && <MisPdf ir={ir} />}
    </section>
  )
}
