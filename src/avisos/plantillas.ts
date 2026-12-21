// ─────────────────────────────────────────────────────────────
// avisos/plantillas.ts — Las plantillas "de fábrica" de los avisos.
//
// Una plantilla es un texto con huecos entre llaves, por ejemplo
// "Le informo que {alumno} acumula {faltas} faltas". Al preparar
// el aviso, la app rellena cada hueco con los datos de ESE alumno.
//
// Lo que va entre corchetes, como [día y hora], NO lo rellena la app:
// lo completas tú antes de enviar (la app te avisa si se te olvida).
// ─────────────────────────────────────────────────────────────

// Para qué alumnos sugiere la app cada plantilla (botón "Elegir sugeridos")
// 'diario' (etapa 29) = con anotaciones de conducta en las últimas 2 semanas
export type Sugerencia = 'faltas' | 'calificaciones' | 'tareas' | 'destacados' | 'diario' | 'todos'

export interface Plantilla {
  id: string // "faltas", o "propia-15" para las tuyas
  nombre: string
  icono: string
  asunto: string
  texto: string
  sugerir: Sugerencia
  propia?: number // id en la tabla plantillasAviso (solo las tuyas)
}

// Los huecos que la app sabe rellenar (se muestran como botones)
export const VARIABLES: { clave: string; ayuda: string }[] = [
  { clave: 'tutor', ayuda: 'Nombre del padre, madre o tutor' },
  { clave: 'alumno', ayuda: 'Nombre completo del alumno' },
  { clave: 'nombre', ayuda: 'Solo el primer nombre del alumno' },
  { clave: 'grupo', ayuda: 'Nombre del grupo' },
  { clave: 'faltas', ayuda: 'Total de faltas sin justificar' },
  { clave: 'fechasFaltas', ayuda: 'Las fechas de sus últimas faltas' },
  { clave: 'retardos', ayuda: 'Total de retardos' },
  { clave: 'promedio', ayuda: 'Promedio general del alumno' },
  { clave: 'pendientes', ayuda: 'Trabajos que no entregó (NE)' },
  { clave: 'diario', ayuda: 'Sus 3 anotaciones más recientes del diario' },
  { clave: 'fecha', ayuda: 'La fecha de hoy' },
  { clave: 'docente', ayuda: 'Tu nombre (de "Datos de la escuela")' },
  { clave: 'escuela', ayuda: 'Nombre de la escuela' },
]

// Huecos que cambian de alumno en alumno. Si un texto no usa ninguno,
// es el mismo para todos y se puede mandar UN correo con copia oculta.
export const VARIABLES_DE_ALUMNO = ['tutor', 'alumno', 'nombre', 'faltas', 'fechasFaltas', 'retardos', 'promedio', 'pendientes', 'diario']

const firma = '\n\nAtentamente,\n{docente}\n{escuela}'

export const PLANTILLAS: Plantilla[] = [
  {
    id: 'faltas',
    nombre: 'Faltas',
    icono: '📅',
    sugerir: 'faltas',
    asunto: 'Inasistencias de {alumno}',
    texto:
      'Estimado(a) {tutor}:\n\nLe informo que {alumno}, del grupo {grupo}, acumula {faltas} falta(s) sin justificar. ' +
      'Las más recientes fueron: {fechasFaltas}.\n\nLe pido de favor que me comente si hay algún motivo y que ' +
      'procure su asistencia diaria, ya que es muy importante para su aprendizaje.' +
      firma,
  },
  {
    id: 'calificaciones',
    nombre: 'Calificaciones bajas',
    icono: '📉',
    sugerir: 'calificaciones',
    asunto: 'Seguimiento académico de {alumno}',
    texto:
      'Estimado(a) {tutor}:\n\nLe escribo porque {alumno} lleva un promedio de {promedio} en {grupo}, ' +
      'por debajo de lo esperado. Me gustaría que juntos lo(a) apoyemos para que mejore: revisar sus tareas ' +
      'en casa y platicar con él/ella sobre sus clases ayuda mucho.\n\nQuedo a sus órdenes si desea platicarlo.' +
      firma,
  },
  {
    id: 'tareas',
    nombre: 'Trabajos sin entregar',
    icono: '📚',
    sugerir: 'tareas',
    asunto: 'Trabajos pendientes de {alumno}',
    texto:
      'Estimado(a) {tutor}:\n\nLe informo que {alumno} tiene pendientes los siguientes trabajos: {pendientes}.\n\n' +
      'Todavía puede entregarlos a más tardar el [fecha límite]. Le agradezco su apoyo.' +
      firma,
  },
  {
    id: 'junta',
    nombre: 'Citatorio / junta',
    icono: '🤝',
    sugerir: 'todos',
    asunto: 'Citatorio: {alumno}',
    texto:
      'Estimado(a) {tutor}:\n\nPor medio del presente le solicito de la manera más atenta presentarse el día ' +
      '[día y hora] en [lugar], para tratar asuntos relacionados con {alumno}, del grupo {grupo}.\n\n' +
      'Le agradeceré su puntual asistencia.' +
      firma,
  },
  {
    id: 'felicitacion',
    nombre: 'Felicitación',
    icono: '🌟',
    sugerir: 'destacados',
    asunto: '¡Felicidades a {nombre}!',
    texto:
      'Estimado(a) {tutor}:\n\nQuiero felicitarle porque {alumno} ha tenido un excelente desempeño en {grupo}, ' +
      'con un promedio de {promedio}. Su esfuerzo se nota. ¡Gracias por su apoyo en casa!' +
      firma,
  },
  // Etapa 29: con lo que anotaste en su diario
  {
    id: 'seguimiento',
    nombre: 'Seguimiento (diario)',
    icono: '📓',
    sugerir: 'diario',
    asunto: 'Seguimiento de {alumno}',
    texto:
      'Estimado(a) {tutor}:\n\nLe comparto algunas observaciones recientes de {alumno} en {grupo}:\n\n{diario}\n\n' +
      'Le agradeceré platicarlo con él/ella en casa. Quedo a sus órdenes si desea comentarlo.' +
      firma,
  },
  {
    id: 'general',
    nombre: 'Aviso general',
    icono: '📢',
    sugerir: 'todos',
    asunto: 'Aviso para padres de familia del grupo {grupo}',
    texto:
      'Estimados padres de familia del grupo {grupo}:\n\nLes informo que [escribe aquí tu aviso].' + firma,
  },
]
