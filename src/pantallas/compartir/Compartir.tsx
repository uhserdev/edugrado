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
import { Download, Upload } from 'lucide-react'
import { Pestanas, Regresar, TituloPantalla } from '../../ui/navegacion'

type Props = { volver: Pantalla; ir: (p: Pantalla) => void }

export default function Compartir({ volver, ir }: Props) {
  const [pestana, setPestana] = useState<'enviar' | 'recibir'>('enviar')

  return (
    <section>
      <Regresar onClick={() => ir(volver)} />
      <TituloPantalla detalle="Comparte tus rúbricas, plantillas de avisos y planeaciones. Solo viaja el contenido: nunca tus grupos, alumnos ni calificaciones.">
        Compartir con otros docentes
      </TituloPantalla>
      <Pestanas
        opciones={[
          { id: 'enviar' as const, texto: 'Enviar', icono: <Upload size={17} /> },
          { id: 'recibir' as const, texto: 'Recibir', icono: <Download size={17} /> },
        ]}
        activa={pestana}
        elegir={setPestana}
      />
      {pestana === 'enviar' ? <EnviarPaquete /> : <RecibirPaquete />}
    </section>
  )
}
