import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import './nube/registro' // Etapa 18: anota cada cambio (antes de cualquier escritura)
import { iniciarNube } from './nube/sync'

iniciarNube() // revisa si hay sesión abierta y empieza a sincronizar

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
