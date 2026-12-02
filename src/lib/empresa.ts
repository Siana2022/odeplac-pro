import type { SupabaseClient } from '@supabase/supabase-js'

export interface EmpresaConfig {
  nombre_fiscal: string
  cif: string
  direccion: string
  telefono: string
  email: string
  web: string
  iban: string
}

export const EMPRESA_DEFAULT: EmpresaConfig = {
  nombre_fiscal: 'ODEPLAC CONSTRUCCIONES EN SECO S.L.',
  cif: 'B70725528',
  direccion: 'Av. del País Valencià, 25, 46910, Sedaví, Valencia',
  telefono: '645735319',
  email: 'info@odeplac.net / administracion@odeplac.net',
  web: 'www.odeplac.net',
  iban: 'ES18 3058 2237 9927 2001 4556',
}

/** Lee los datos fiscales de la empresa. Si la tabla no existe, usa los valores por defecto. */
export async function getEmpresaConfig(supabase: SupabaseClient): Promise<EmpresaConfig> {
  try {
    const { data, error } = await supabase.from('empresa_config').select('*').eq('id', 1).single()
    if (error || !data) return EMPRESA_DEFAULT
    return {
      nombre_fiscal: data.nombre_fiscal || EMPRESA_DEFAULT.nombre_fiscal,
      cif: data.cif || EMPRESA_DEFAULT.cif,
      direccion: data.direccion || EMPRESA_DEFAULT.direccion,
      telefono: data.telefono || EMPRESA_DEFAULT.telefono,
      email: data.email || EMPRESA_DEFAULT.email,
      web: data.web || EMPRESA_DEFAULT.web,
      iban: data.iban || EMPRESA_DEFAULT.iban,
    }
  } catch {
    return EMPRESA_DEFAULT
  }
}
