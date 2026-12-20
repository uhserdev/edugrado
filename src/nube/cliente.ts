// ─────────────────────────────────────────────────────────────
// nube/cliente.ts — La conexión con Supabase (la "nube").
// Las dos claves vienen del archivo .env.local (ver docs/PASOS.md, etapa 18).
// Si no existen, "supabase" vale null y la app sigue funcionando
// igual que antes: solo en este dispositivo, sin cuenta.
// ─────────────────────────────────────────────────────────────
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase = url && clave ? createClient(url, clave) : null
