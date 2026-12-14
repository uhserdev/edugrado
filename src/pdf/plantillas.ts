// plantillas.ts — Lista de plantillas (archivo pequeño, se carga al instante).
// El código que las dibuja está en pdf.ts y se carga solo cuando hace falta.
export type TipoPlantilla = 'semanal' | 'planeacion' | 'renglones' | 'cuadricula' | 'blanco'

export const PLANTILLAS: { id: TipoPlantilla; nombre: string; desc: string }[] = [
  { id: 'semanal', nombre: '🗓️ Agenda semanal', desc: 'Lunes a viernes + notas (horizontal)' },
  { id: 'planeacion', nombre: '📝 Planeación de clase', desc: 'Objetivo, inicio, desarrollo, cierre…' },
  { id: 'renglones', nombre: '📒 Hojas con renglones', desc: 'Para notas y bitácora' },
  { id: 'cuadricula', nombre: '🔲 Cuadrícula', desc: 'Para tablas, croquis o matemáticas' },
  { id: 'blanco', nombre: '⬜ Hojas en blanco', desc: 'Libertad total' },
]
