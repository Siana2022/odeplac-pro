'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getPerfilActual } from '@/lib/auth/perfil'
import { ArrowRight, Briefcase, HardHat, Loader2, LogOut } from 'lucide-react'

export default function EncargadoPage() {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [obras, setObras] = useState<any[]>([])
  const [nombre, setNombre] = useState('')

  useEffect(() => {
    let activo = true
    const init = async () => {
      const perfil = await getPerfilActual(supabase)
      if (!activo) return
      if (!perfil) { router.replace('/login'); return }
      if (perfil.rol !== 'encargado' && perfil.rol !== 'admin') { router.replace('/portal'); return }
      setNombre(perfil.email || '')

      const { data } = await supabase
        .from('obras')
        .select('id, titulo, estado, porcentaje_avance, updated_at')
        .eq('estado', 'curso')
        .order('updated_at', { ascending: false })
      if (!activo) return
      setObras(data || [])
      setLoading(false)
    }
    init()
    return () => { activo = false }
  }, [router]) // eslint-disable-line react-hooks/exhaustive-deps

  const salir = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-zinc-100"><Loader2 className="animate-spin text-[#295693]" size={36} /></div>
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <header className="bg-[#1e3d6b] text-white px-5 py-5 shadow-lg sticky top-0 z-20">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <div>
            <p className="font-black text-xl uppercase italic tracking-tight">ODEPLAC</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/80">Parte de horas · Encargado</p>
          </div>
          <button onClick={salir} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest">
            <LogOut size={15} /> Salir
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-5 space-y-6">
        <div>
          <h1 className="text-2xl font-black uppercase italic tracking-tight text-[#295693]">Obras en curso</h1>
          <p className="text-xs font-bold uppercase tracking-widest text-zinc-400 mt-1">
            Elige una obra para apuntar el día y el trabajador
          </p>
        </div>

        {obras.length === 0 ? (
          <div className="bg-white rounded-3xl border-2 border-dashed border-zinc-200 p-10 text-center">
            <Briefcase className="mx-auto text-zinc-300 mb-3" size={34} />
            <p className="font-black uppercase tracking-widest text-zinc-400 text-xs">No hay obras en curso</p>
          </div>
        ) : (
          <div className="space-y-3">
            {obras.map(o => (
              <Link
                key={o.id}
                href={`/encargado/obras/${o.id}`}
                className="block bg-white rounded-3xl border-2 border-zinc-100 p-5 shadow-sm hover:border-[#295693] transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-2xl bg-blue-50 text-[#295693] flex items-center justify-center shrink-0">
                    <HardHat size={22} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black uppercase italic truncate">{o.titulo}</p>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mt-1">
                      {o.porcentaje_avance || 0}% de avance
                    </p>
                  </div>
                  <ArrowRight className="text-zinc-300" size={20} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
