// ─────────────────────────────────────────────────────────────
// App.tsx — Decide qué pantalla mostrar.
// Para empezar no usamos un "router": guardamos en una variable
// en qué pantalla estamos y qué grupo está abierto.
// ─────────────────────────────────────────────────────────────
import { lazy, Suspense, useState } from 'react'
import Inicio from './pantallas/Inicio'
import Grupos from './pantallas/Grupos'
import Alumnos from './pantallas/Alumnos'
import PasarLista from './pantallas/PasarLista'
import Agenda from './pantallas/agenda/Agenda'
import Calificaciones from './pantallas/calificaciones/Calificaciones'
import ReporteAsistencia from './pantallas/asistencia/ReporteAsistencia'
import Rubricas from './pantallas/rubricas/Rubricas'
import Cuenta from './pantallas/Cuenta'
import Respaldo from './pantallas/Respaldo'
import EditorPlaneacion from './pantallas/planeaciones/EditorPlaneacion'
import Avisos, { type PestanaAvisos } from './pantallas/avisos/Avisos'
import Compartir from './pantallas/compartir/Compartir'
import CierreCiclo from './pantallas/ciclo/CierreCiclo'
import Diario from './pantallas/diario/Diario'
import type { Planeacion } from './db'
import { useNube } from './nube/sync'
import { useAvisos } from './pantallas/agenda/avisos'

// El editor de PDF se descarga solo la primera vez que se abre (carga diferida)
const EditorPdf = lazy(() => import('./pantallas/agenda/EditorPdf'))

export type PestanaAgenda = 'horario' | 'planeaciones' | 'recordatorios' | 'pdf'
export type PestanaCalif = 'captura' | 'promedios' | 'participacion' | 'alertas' | 'boletas' | 'configurar'

export type Pantalla =
  | { tipo: 'inicio' } // panel "Hoy" con el resumen del día (etapa 21)
  | { tipo: 'grupos' }
  | { tipo: 'alumnos'; grupoId: number }
  | { tipo: 'lista'; grupoId: number }
  | { tipo: 'asistencia'; grupoId: number } // reportes de asistencia (etapa 16)
  | { tipo: 'agenda'; pestana: PestanaAgenda }
  | { tipo: 'editor'; agendaId: number }
  | { tipo: 'calif'; grupoId: number; pestana: PestanaCalif }
  | { tipo: 'rubricas' } // biblioteca de rúbricas (etapa 17)
  | { tipo: 'cuenta' } // inicio de sesión y sincronización (etapa 18)
  // Avisos para padres (etapa 23). Etapa 26: "alumnoId" y "plantilla" abren
  // el aviso ya preparado para ese alumno; "volver" = a dónde regresar.
  | { tipo: 'avisos'; grupoId: number; pestana: PestanaAvisos; alumnoId?: number; plantilla?: string; volver?: Pantalla }
  // Etapa 22: una planeación. Sin id = nueva (con datos de "base").
  // "volver" = a qué pantalla regresar (la Agenda o el panel Hoy).
  | { tipo: 'compartir'; volver: Pantalla } // compartir con otros docentes (etapa 25)
  | { tipo: 'ciclo' } // cerrar el ciclo escolar (etapa 28)
  // Diario de seguimiento de un grupo (etapa 29). Con alumnoId: solo ese alumno.
  | { tipo: 'diario'; grupoId: number; alumnoId?: number; volver?: Pantalla }
  | { tipo: 'planeacion'; id?: number; base?: Partial<Planeacion> & { fecha: string }; volver: Pantalla }

// Etapa 26: la notificación "te falta pasar lista" abre la app con
// "/?lista=7" para ir directo a pasar lista del grupo 7.
function pantallaInicial(): Pantalla {
  const lista = Number(new URLSearchParams(window.location.search).get('lista'))
  if (lista) {
    window.history.replaceState(null, '', '/') // limpiamos la dirección
    return { tipo: 'lista', grupoId: lista }
  }
  return { tipo: 'inicio' } // la app abre en el panel "Hoy"
}

export default function App() {
  const [pantalla, setPantalla] = useState<Pantalla>(pantallaInicial)

  // Revisa cada minuto si hay recordatorios que avisar
  useAvisos()

  // Estado de la nube, para el iconito del botón ☁️
  const nube = useNube()

  // El editor de PDF ocupa toda la pantalla (sin encabezado)
  if (pantalla.tipo === 'editor') {
    return (
      <Suspense fallback={<p className="p-6">⏳ Abriendo editor…</p>}>
        <EditorPdf
          agendaId={pantalla.agendaId}
          salir={() => setPantalla({ tipo: 'agenda', pestana: 'pdf' })}
        />
      </Suspense>
    )
  }

  const enAgenda = pantalla.tipo === 'agenda' || pantalla.tipo === 'planeacion'
  const enRubricas = pantalla.tipo === 'rubricas' || pantalla.tipo === 'compartir'
  const enCuenta = pantalla.tipo === 'cuenta'
  const enInicio = pantalla.tipo === 'inicio'
  const iconoNube = { 'sin-config': '☁️', 'sin-sesion': '☁️', listo: '✅', sincronizando: '🔄', elegir: '❓', error: '⚠️' }[nube.fase]
  const ancha = pantalla.tipo === 'agenda' || pantalla.tipo === 'rubricas' || pantalla.tipo === 'calif' || pantalla.tipo === 'asistencia' // pantallas con tablas grandes
  const pestanaBtn = (activa: boolean) =>
    `px-3 py-1 rounded-lg text-sm font-medium ${activa ? 'bg-white text-blue-700' : 'bg-blue-500/60'}`

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="print:hidden bg-blue-600 text-white p-4 shadow flex items-center gap-2">
        <h1
          className="text-xl font-bold cursor-pointer flex-1"
          onClick={() => setPantalla({ tipo: 'inicio' })}
        >
          📘 EduGrado
        </h1>
        {/* En teléfono solo se ve el emoji; desde tablet, también el texto */}
        <button aria-label="Hoy" className={pestanaBtn(enInicio)} onClick={() => setPantalla({ tipo: 'inicio' })}>
          🏠<span className="hidden sm:inline"> Hoy</span>
        </button>
        <button aria-label="Grupos" className={pestanaBtn(!enInicio && !enAgenda && !enRubricas && !enCuenta)} onClick={() => setPantalla({ tipo: 'grupos' })}>
          👥<span className="hidden sm:inline"> Grupos</span>
        </button>
        <button
          aria-label="Agenda"
          className={pestanaBtn(enAgenda)}
          onClick={() => setPantalla({ tipo: 'agenda', pestana: 'horario' })}
        >
          🗓️<span className="hidden sm:inline"> Agenda</span>
        </button>
        <button aria-label="Rúbricas" className={pestanaBtn(enRubricas)} onClick={() => setPantalla({ tipo: 'rubricas' })}>
          📐<span className="hidden sm:inline"> Rúbricas</span>
        </button>
        <button aria-label="Cuenta" className={pestanaBtn(enCuenta)} onClick={() => setPantalla({ tipo: 'cuenta' })}>
          {iconoNube}<span className="hidden sm:inline"> Cuenta</span>
        </button>
      </header>

      <main className={`${ancha ? 'max-w-6xl' : pantalla.tipo === 'planeacion' || pantalla.tipo === 'avisos' || pantalla.tipo === 'compartir' || pantalla.tipo === 'ciclo' || pantalla.tipo === 'diario' ? 'max-w-3xl' : 'max-w-2xl'} mx-auto p-4 print:p-0`}>
        {pantalla.tipo === 'inicio' && <Inicio ir={setPantalla} />}
        {pantalla.tipo === 'grupos' && <Grupos ir={setPantalla} />}
        {pantalla.tipo === 'alumnos' && (
          <Alumnos grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
        {pantalla.tipo === 'lista' && (
          <PasarLista grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
        {pantalla.tipo === 'asistencia' && (
          <ReporteAsistencia grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
        {pantalla.tipo === 'calif' && (
          <Calificaciones grupoId={pantalla.grupoId} pestana={pantalla.pestana} ir={setPantalla} />
        )}
        {pantalla.tipo === 'avisos' && (
          <Avisos
            // "key": si llegas con otro alumno o plantilla, la pantalla empieza de cero
            key={`${pantalla.grupoId}-${pantalla.alumnoId ?? ''}-${pantalla.plantilla ?? ''}`}
            grupoId={pantalla.grupoId}
            pestana={pantalla.pestana}
            alumnoId={pantalla.alumnoId}
            plantilla={pantalla.plantilla}
            volver={pantalla.volver}
            ir={setPantalla}
          />
        )}
        {pantalla.tipo === 'ciclo' && <CierreCiclo ir={setPantalla} />}
        {pantalla.tipo === 'diario' && (
          <Diario
            key={`${pantalla.grupoId}-${pantalla.alumnoId ?? ''}`}
            grupoId={pantalla.grupoId}
            alumnoId={pantalla.alumnoId}
            volver={pantalla.volver}
            ir={setPantalla}
          />
        )}
        {pantalla.tipo === 'rubricas' && <Rubricas ir={setPantalla} />}
        {pantalla.tipo === 'compartir' && <Compartir volver={pantalla.volver} ir={setPantalla} />}
        {pantalla.tipo === 'cuenta' && (
          <>
            <Cuenta />
            <Respaldo /> {/* etapa 27: respaldo en archivo, con o sin cuenta */}
          </>
        )}
        {pantalla.tipo === 'agenda' && <Agenda pestana={pantalla.pestana} ir={setPantalla} />}
        {pantalla.tipo === 'planeacion' && (
          <EditorPlaneacion
            id={pantalla.id}
            base={pantalla.base}
            salir={() => setPantalla(pantalla.volver)}
            abrir={(id) => setPantalla({ ...pantalla, id, base: undefined })}
          />
        )}
      </main>
    </div>
  )
}
