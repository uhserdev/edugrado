// ─────────────────────────────────────────────────────────────
// App.tsx — Decide qué pantalla mostrar.
// Para empezar no usamos un "router": guardamos en una variable
// en qué pantalla estamos y qué grupo está abierto.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import Grupos from './pantallas/Grupos'
import Alumnos from './pantallas/Alumnos'
import PasarLista from './pantallas/PasarLista'

export type Pantalla =
  | { tipo: 'grupos' }
  | { tipo: 'alumnos'; grupoId: number }
  | { tipo: 'lista'; grupoId: number }

export default function App() {
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'grupos' })

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="bg-blue-600 text-white p-4 shadow">
        <h1
          className="text-xl font-bold cursor-pointer"
          onClick={() => setPantalla({ tipo: 'grupos' })}
        >
          📘 EduGrado
        </h1>
      </header>

      <main className="max-w-2xl mx-auto p-4">
        {pantalla.tipo === 'grupos' && <Grupos ir={setPantalla} />}
        {pantalla.tipo === 'alumnos' && (
          <Alumnos grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
        {pantalla.tipo === 'lista' && (
          <PasarLista grupoId={pantalla.grupoId} ir={setPantalla} />
        )}
      </main>
    </div>
  )
}
