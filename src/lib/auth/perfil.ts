import type { SupabaseClient } from '@supabase/supabase-js'

export interface PerfilActual {
  id: string
  rol: 'admin' | 'cliente' | 'encargado' | string
  cliente_id?: string | null
  email?: string | null
}

/** Devuelve el perfil del usuario autenticado, o null si no hay sesión. */
export async function getPerfilActual(supabase: SupabaseClient): Promise<PerfilActual | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase
    .from('perfiles')
    .select('id, rol, cliente_id, email')
    .eq('id', user.id)
    .single()
  return data ? (data as PerfilActual) : null
}
