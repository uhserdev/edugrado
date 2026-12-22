// ─────────────────────────────────────────────────────────────
// App.tsx — Decide qué pantalla mostrar.
// Para empezar no usamos un "router": guardamos en una variable
// en qué pantalla estamos y qué grupo está abierto.
// ─────────────────────────────────────────────────────────────
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { CalendarDays, House, ListChecks, UserRound, Users } from 'lucide-react'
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
import Portafolio from './pantallas/portafolio/Portafolio'
import Estadisticas from './pantallas/estadisticas/Estadisticas'
import type { Planeacion } from './db'
import { useNube } from './nube/sync'
import { useAvisos } from './pantallas/agenda/avisos'
import Marco from './pantallas/acceso/Marco'
import Acceso from './pantallas/acceso/Acceso'
import SegundoPaso from './pantallas/acceso/SegundoPaso'
import NuevaClave from './pantallas/acceso/NuevaClave'
import { Logo, Marca } from './ui/Marca'

// El editor de PDF se descarga solo la primera vez que se abre (carga diferida)
const EditorPdf = lazy(() => import('./pantallas/agenda/EditorPdf'))

export type PestanaAgenda = 'horario' | 'planeaciones' | 'calendario' | 'recordatorios' | 'pdf'
export type PestanaCalif = 'captura' | 'promedios' | 'participacion' | 'alertas' | 'boletas' | 'configurar'

export type Pantalla =
  | { tipo: 'inicio' } // panel "Hoy" con el resumen del día (etapa 21)
  | { tipo: 'grupos' }
  | { tipo: 'alumnos'; grupoId: number }
  | { tipo: 'lista'; grupoId: number; fecha?: string } // etapa 33: "fecha" abre la lista de otro día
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
  | { tipo: 'compartir'; volver: Pantalla; inicial?: 'calendario' | 'recibir' } // compartir con otros docentes (etapa 25; calendario: etapa 34)
  | { tipo: 'ciclo' } // cerrar el ciclo escolar (etapa 28)
  // Diario de seguimiento de un grupo (etapa 29). Con alumnoId: solo ese alumno.
  | { tipo: 'diario'; grupoId: number; alumnoId?: number; volver?: Pantalla }
  // Portafolio de evidencias (etapa 35). Con alumnoId: solo ese alumno.
  | { tipo: 'portafolio'; grupoId: number; alumnoId?: number; volver?: Pantalla }
  | { tipo: 'estadisticas'; grupoId: number } // gráficas del grupo (etapa 36)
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

// Etapa 30: "Seguir sin cuenta" se recuerda en este aparato
const SIN_CUENTA = 'edugrado-sin-cuenta'

export default function App() {
  const [pantalla, setPantalla] = useState<Pantalla>(pantallaInicial)
  const [sinCuenta, setSinCuenta] = useState(() => localStorage.getItem(SIN_CUENTA) === '1')

  // Revisa cada minuto si hay recordatorios que avisar
  useAvisos()

  // Estado de la nube (sesión, sincronización)
  const nube = useNube()

  // ── Etapa 30: pantallas de acceso (ocupan toda la pantalla) ──
  if (nube.fase === 'cargando') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-papel" aria-label="Cargando">
        <Logo tam={56} />
      </div>
    )
  }
  if (nube.fase === 'segundo-paso') {
    return (
      <Marco>
        <SegundoPaso />
      </Marco>
    )
  }
  if (nube.nuevaClave) {
    return (
      <Marco>
        <NuevaClave />
      </Marco>
    )
  }
  if (nube.fase === 'sin-sesion' && !sinCuenta) {
    return (
      <Marco>
        <Acceso
          sinCuenta={() => {
            localStorage.setItem(SIN_CUENTA, '1')
            setSinCuenta(true)
          }}
        />
      </Marco>
    )
  }

  // El editor de PDF ocupa toda la pantalla (sin encabezado)
  if (pantalla.tipo === 'editor') {
    return (
      <Suspense fallback={<p className="p-6">Abriendo editor…</p>}>
        <EditorPdf
          agendaId={pantalla.agendaId}
          salir={() => setPantalla({ tipo: 'agenda', pestana: 'pdf' })}
        />
      </Suspense>
    )
  }

  // ¿Qué sección del menú está activa?
  const enAgenda = pantalla.tipo === 'agenda' || pantalla.tipo === 'planeacion'
  const enRubricas = pantalla.tipo === 'rubricas' || pantalla.tipo === 'compartir'
  const enCuenta = pantalla.tipo === 'cuenta'
  const enInicio = pantalla.tipo === 'inicio'
  const secciones: { nombre: string; icono: ReactNode; activa: boolean; ir: Pantalla }[] = [
    { nombre: 'Hoy', icono: <House size={21} />, activa: enInicio, ir: { tipo: 'inicio' } },
    { nombre: 'Grupos', icono: <Users size={21} />, activa: !enInicio && !enAgenda && !enRubricas && !enCuenta, ir: { tipo: 'grupos' } },
    { nombre: 'Agenda', icono: <CalendarDays size={21} />, activa: enAgenda, ir: { tipo: 'agenda', pestana: 'horario' } },
    { nombre: 'Rúbricas', icono: <ListChecks size={21} />, activa: enRubricas, ir: { tipo: 'rubricas' } },
    { nombre: 'Cuenta', icono: <UserRound size={21} />, activa: enCuenta, ir: { tipo: 'cuenta' } },
  ]
  // Puntito de color junto a "Cuenta": verde al día, ámbar sincronizando, rojo error
  const punto =
    nube.fase === 'error' || nube.fase === 'elegir'
      ? 'bg-red-500'
      : nube.fase === 'sincronizando'
        ? 'bg-amber-400'
        : nube.fase === 'listo'
          ? 'bg-green-500'
          : ''
  const textoNube =
    nube.fase === 'listo' ? 'Sincronizado' : nube.fase === 'sincronizando' ? 'Sincronizando…' : nube.fase === 'error' ? 'Sin sincronizar' : nube.fase === 'elegir' ? 'Elige tus datos' : 'Solo en este aparato'
  const ancha = pantalla.tipo === 'agenda' || pantalla.tipo === 'rubricas' || pantalla.tipo === 'calif' || pantalla.tipo === 'asistencia' || pantalla.tipo === 'portafolio' || pantalla.tipo === 'estadisticas' // pantallas con tablas, fotos o gráficas

  return (
    <div className="min-h-dvh bg-papel text-slate-800 md:pl-60 print:pl-0">
      {/* ── Menú lateral (computadora y tablet horizontal) ── */}
      <nav aria-label="Secciones" className="cuadricula fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-tinta-oscura px-3 py-5 text-blue-100 md:flex print:hidden">
        <button className="mb-7 px-3 text-left" onClick={() => setPantalla({ tipo: 'inicio' })}>
          <Marca claro />
        </button>
        <ul className="space-y-1">
          {secciones.map((s) => (
            <li key={s.nombre}>
              <button
                aria-current={s.activa ? 'page' : undefined}
                onClick={() => setPantalla(s.ir)}
                className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[0.95rem] font-semibold transition-colors ${
                  s.activa ? 'bg-white/12 text-white' : 'hover:bg-white/6 hover:text-white'
                }`}
              >
                {/* la marca de lápiz amarillo indica dónde estás */}
                {s.activa && <span className="absolute inset-y-2 -left-3 w-1 rounded-r-full bg-lapiz" />}
                {s.icono}
                {s.nombre}
              </button>
            </li>
          ))}
        </ul>
        <button
          onClick={() => setPantalla({ tipo: 'cuenta' })}
          className="mt-auto flex items-center gap-2.5 rounded-lg bg-white/6 px-3 py-2.5 text-left text-sm hover:bg-white/10"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${punto || 'bg-blue-300/60'}`} />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-white">{nube.nombre || nube.correo || 'Sin cuenta'}</span>
            <span className="block text-xs text-blue-200">{textoNube}</span>
          </span>
        </button>
      </nav>

      {/* ── Barra de arriba (teléfono) ── */}
      <header className="sticky top-0 z-20 flex items-center border-b border-slate-200 bg-papel/90 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur md:hidden print:hidden">
        <button className="flex-1 text-left" onClick={() => setPantalla({ tipo: 'inicio' })}>
          <Marca tam={26} />
        </button>
        <button onClick={() => setPantalla({ tipo: 'cuenta' })} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-300">
          <span className={`h-2 w-2 rounded-full ${punto || 'bg-slate-400'}`} />
          {textoNube}
        </button>
      </header>

      <main
        className={`${ancha ? 'max-w-6xl' : pantalla.tipo === 'planeacion' || pantalla.tipo === 'avisos' || pantalla.tipo === 'compartir' || pantalla.tipo === 'ciclo' || pantalla.tipo === 'diario' ? 'max-w-3xl' : 'max-w-2xl'} mx-auto p-4 pb-28 md:px-8 md:py-8 print:p-0`}
      >
        {pantalla.tipo === 'inicio' && <Inicio ir={setPantalla} />}
        {pantalla.tipo === 'grupos' && <Grupos ir={setPantalla} />}
        {pantalla.tipo === 'alumnos' && (
          <Alumnos grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
        {pantalla.tipo === 'lista' && (
          <PasarLista key={pantalla.fecha ?? ''} grupoId={pantalla.grupoId} fecha={pantalla.fecha} ir={setPantalla} />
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
        {pantalla.tipo === 'portafolio' && (
          <Portafolio
            key={`${pantalla.grupoId}-${pantalla.alumnoId ?? ''}`}
            grupoId={pantalla.grupoId}
            alumnoId={pantalla.alumnoId}
            volver={pantalla.volver}
            ir={setPantalla}
          />
        )}
        {pantalla.tipo === 'estadisticas' && <Estadisticas key={pantalla.grupoId} grupoId={pantalla.grupoId} ir={setPantalla} />}
        {pantalla.tipo === 'rubricas' && <Rubricas ir={setPantalla} />}
        {pantalla.tipo === 'compartir' && <Compartir key={pantalla.inicial ?? ''} volver={pantalla.volver} inicial={pantalla.inicial} ir={setPantalla} />}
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

      {/* ── Pestañas de abajo (teléfono): al alcance del pulgar ── */}
      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {secciones.map((s) => (
          <button
            key={s.nombre}
            aria-current={s.activa ? 'page' : undefined}
            onClick={() => setPantalla(s.ir)}
            className={`relative flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[0.7rem] font-semibold ${s.activa ? 'text-tinta' : 'text-slate-500'}`}
          >
            {s.activa && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-lapiz" />}
            <span className="relative">
              {s.icono}
              {s.nombre === 'Cuenta' && punto && <span className={`absolute -right-1 -top-0.5 h-2 w-2 rounded-full ring-2 ring-white ${punto}`} />}
            </span>
            {s.nombre}
          </button>
        ))}
      </nav>
    </div>
  )
}
