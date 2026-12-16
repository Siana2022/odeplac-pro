'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getPerfilActual } from '@/lib/auth/perfil'
import { saveOrQueue } from '@/lib/offline/queue'
import { toast } from 'sonner'
import { ArrowLeft, CalendarDays, HardHat, Loader2, Plus, Trash2 } from 'lucide-react'

export default function EncargadoObraPage() {
  const supabase = createClient()
  const router = useRouter()
  const { obraId } = useParams<{ obraId: string }>()

  const [loading, setLoading] = useState(true)
  const [noDisponible, setNoDisponible] = useState(false)
  const [obra, setObra] = useState<any>(null)
  const [trabajadores, setTrabajadores] = useState<any[]>([])
  const [horas, setHoras] = useState<any[]>([])
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10))
  const [trabajadorId, setTrabajadorId] = useState('')
  const [horasDia, setHorasDia] = useState(8)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    let activo = true
    const init = async () => {
      const perfil = await getPerfilActual(supabase)
      if (!activo) return
      if (!perfil) { router.replace('/login'); return }
      if (perfil.rol !== 'encargado' && perfil.rol !== 'admin') { router.replace('/portal'); return }

      const { data: o, error } = await supabase.from('obras').select('id, titulo, estado').eq('id', obraId).single()
      if (!activo) return
      if (error || !o || o.estado !== 'curso') {
        setNoDisponible(true)
        setLoading(false)
        return
      }
      setObra(o)

      const [{ data: t }, { data: h }] = await Promise.all([
        supabase.from('trabajadores').select('id, nombre, activo').order('nombre'),
        supabase.from('obra_horas')
          .select('id, fecha, trabajador, trabajador_id, horas, created_at')
          .eq('obra_id', obraId)
          .order('fecha', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(500),
      ])
      if (!activo) return
      setTrabajadores((t || []).filter(x => x.activo))
      setHoras(h || [])
      setLoading(false)
    }
    init()
    return () => { activo = false }
  }, [obraId, router]) // eslint-disable-line react-hooks/exhaustive-deps

  const recargar = async () => {
    const { data } = await supabase.from('obra_horas')
      .select('id, fecha, trabajador, trabajador_id, horas, created_at')
      .eq('obra_id', obraId)
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500)
    setHoras(data || [])
  }

  const agregar = async () => {
    if (!obra) return
    if (!fecha) return toast.error('Elige el día')
    if (!trabajadorId) return toast.error('Elige el trabajador')
    if (!(horasDia > 0)) return toast.error('Indica las horas')

    const trabajador = trabajadores.find(t => t.id === trabajadorId)
    if (!trabajador) return toast.error('Trabajador no encontrado')

    setGuardando(true)
    const row = {
      id: crypto.randomUUID(),
      obra_id: obra.id,
      fecha,
      trabajador_id: trabajador.id,
      trabajador: trabajador.nombre,
      horas: horasDia,
      created_at: new Date().toISOString(),
    }
    try {
      const { queued, error } = await saveOrQueue(supabase, 'obra_horas', row, 'Registro de horas')
      if (error) { toast.error('Error: ' + error); return }
      setTrabajadorId('')
      if (queued) {
        setHoras(prev => [row, ...prev])
        toast.success('Guardado sin conexión. Se enviará al recuperar cobertura.')
      } else {
        toast.success('Jornada añadida')
        await recargar()
      }
    } finally {
      setGuardando(false)
    }
  }

  const eliminar = async (h: any) => {
    if (!confirm(`¿Borrar la jornada de ${h.trabajador} del ${new Date(h.fecha + 'T00:00:00').toLocaleDateString('es-ES')}?`)) return
    const { error } = await supabase.from('obra_horas').delete().eq('id', h.id)
    if (error) return toast.error('Error: ' + error.message)
    toast.success('Jornada eliminada')
    recargar()
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-zinc-100"><Loader2 className="animate-spin text-[#295693]" size={36} /></div>
  }

  if (noDisponible) {
    return (
      <div className="min-h-screen bg-zinc-100 p-6">
        <div className="max-w-lg mx-auto bg-white rounded-3xl p-8 text-center space-y-4">
          <HardHat className="mx-auto text-zinc-300" size={40} />
          <p className="font-black uppercase tracking-widest text-zinc-500">Esta obra no está en curso</p>
          <Link href="/encargado" className="inline-flex items-center gap-2 text-[#295693] font-black uppercase text-xs tracking-widest">
            <ArrowLeft size={14} /> Volver
          </Link>
        </div>
      </div>
    )
  }

  const total = horas.reduce((a, h) => a + Number(h.horas || 0), 0)

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <header className="bg-[#1e3d6b] text-white px-5 py-5 shadow-lg sticky top-0 z-20">
        <div className="max-w-3xl mx-auto">
          <Link href="/encargado" className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-blue-200/80 hover:text-white mb-2">
            <ArrowLeft size={14} /> Obras en curso
          </Link>
          <h1 className="font-black text-xl uppercase italic leading-tight">{obra?.titulo}</h1>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/80">Parte de horas</p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-5 space-y-6">
        <section className="bg-white rounded-3xl border-2 border-zinc-100 p-5 space-y-4">
          <h2 className="font-black uppercase tracking-widest text-xs text-[#295693] flex items-center gap-2">
            <Plus size={16} /> Añadir jornada
          </h2>

          {trabajadores.length === 0 ? (
            <p className="text-xs font-bold text-amber-700 bg-amber-50 rounded-xl p-4">
              No hay trabajadores activos. Avisa a administración para que cree la ficha.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Día</label>
                  <input
                    type="date"
                    value={fecha}
                    onChange={e => setFecha(e.target.value)}
                    className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-bold text-zinc-800 outline-none focus:border-[#295693]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Trabajador</label>
                  <select
                    value={trabajadorId}
                    onChange={e => setTrabajadorId(e.target.value)}
                    className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-bold text-zinc-800 outline-none focus:border-[#295693]"
                  >
                    <option value="">Selecciona...</option>
                    {trabajadores.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Horas</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24"
                    value={horasDia}
                    onChange={e => setHorasDia(parseFloat(e.target.value) || 0)}
                    className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-bold text-zinc-800 outline-none focus:border-[#295693]"
                  />
                </div>
              </div>

              <button
                onClick={agregar}
                disabled={guardando}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-[#295693] text-white px-6 py-3.5 rounded-xl font-black text-[10px] uppercase tracking-widest disabled:opacity-50"
              >
                {guardando ? <Loader2 className="animate-spin" size={15} /> : <Plus size={15} />}
                Apuntar jornada
              </button>
            </>
          )}
        </section>

        <section className="bg-white rounded-3xl border-2 border-zinc-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-black uppercase tracking-widest text-xs text-[#295693] flex items-center gap-2">
              <CalendarDays size={16} /> Jornadas cargadas
            </h2>
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
              {horas.length} · {total.toLocaleString('es-ES')} h
            </span>
          </div>

          {horas.length === 0 ? (
            <p className="text-xs font-bold text-zinc-400 text-center py-8">Todavía no hay jornadas en esta obra.</p>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {horas.map(h => (
                <div key={h.id} className="flex items-center gap-3 rounded-2xl bg-zinc-50 border border-zinc-100 p-3">
                  <div className="text-center min-w-[54px]">
                    <p className="text-[9px] font-black uppercase text-zinc-400">
                      {new Date(h.fecha + 'T00:00:00').toLocaleDateString('es-ES', { month: 'short' })}
                    </p>
                    <p className="text-lg font-black text-[#295693] leading-none">
                      {new Date(h.fecha + 'T00:00:00').getDate()}
                    </p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black uppercase italic truncate">{h.trabajador}</p>
                    <p className="text-[10px] font-bold text-zinc-400">{h.horas} h</p>
                  </div>
                  <button onClick={() => eliminar(h)} className="p-2.5 rounded-xl text-red-300 hover:bg-red-50 hover:text-red-600">
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
