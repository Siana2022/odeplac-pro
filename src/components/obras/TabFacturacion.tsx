'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import {
  AlertCircle, Check, FileDown, FileText, Loader2, Plus, Receipt, Trash2, X,
} from 'lucide-react'
import { EMPRESA_DEFAULT, getEmpresaConfig, type EmpresaConfig } from '@/lib/empresa'
import { generarPDFFacturaObra, type FacturaLineaPDF } from '@/lib/facturas/pdfFacturaObra'

type Modo = 'empty' | 'presupuesto' | 'continuar'

interface LineaEdit {
  descripcion: string
  unidad: string
  cantidad: string
  precio: string
}

interface Anterior {
  numero: string
  base: number
}

interface EditorState {
  modo: Modo
  numero: string
  fecha: string
  lineas: LineaEdit[]
  notas: string
  anteriores: Anterior[]
  anteriorBase: number
  facturaAnteriorId: string | null
  presupuestoNumero: string | null
}

const num = (s: string) => parseFloat(String(s ?? '').replace(',', '.')) || 0
const fmt = (n: number) =>
  Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function normalizarLineas(partidas: any[]): LineaEdit[] {
  const lista = Array.isArray(partidas) ? partidas : []
  const out = lista
    .filter(p => p && (p.descripcion || p.total_euros || p.precio_unitario))
    .map((p: any) => {
      const cantidad = Number(p.medicion ?? p.cantidad ?? 0) || 0
      const total = Number(p.total_euros ?? p.importe ?? 0) || 0
      let precio = Number(p.precio_unitario ?? 0) || 0
      if (!precio && cantidad > 0) precio = total / cantidad
      return {
        descripcion: p.descripcion || '',
        unidad: p.unidad || 'ud',
        cantidad: String(cantidad).replace('.', ','),
        precio: String(+precio.toFixed(2)).replace('.', ','),
      }
    })
  return out.length > 0 ? out : [{ descripcion: '', unidad: 'ud', cantidad: '1', precio: '' }]
}

function baseFacturada(f: any): number {
  const sub = Number(f?.subtotal)
  const total = Number(f?.importe_total)
  const base = Number.isFinite(sub) && sub !== 0 ? sub : (Number.isFinite(total) ? total / 1.21 : 0)
  return base - Number(f?.importe_anterior || 0)
}

export default function TabFacturacion({ obra }: { obra: any }) {
  const supabase = useMemo(() => createClient(), [])
  const [loading, setLoading] = useState(true)
  const [facturas, setFacturas] = useState<any[]>([])
  const [presupuesto, setPresupuesto] = useState<any>(null)
  const [cliente, setCliente] = useState<any>(null)
  const [empresa, setEmpresa] = useState<EmpresaConfig>(EMPRESA_DEFAULT)
  const [numeros, setNumeros] = useState<string[]>([])
  const [showOpciones, setShowOpciones] = useState(false)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [guardando, setGuardando] = useState(false)

  const cargar = useCallback(async () => {
    if (!obra?.id) return
    setLoading(true)
    try {
      const [{ data: facs }, { data: nums }, { data: pres }, { data: cli }, emp] = await Promise.all([
        supabase.from('facturas').select('*').eq('obra_id', obra.id).order('fecha_emision', { ascending: true }),
        supabase.from('facturas').select('numero_factura'),
        obra.presupuesto_vinculado_id
          ? supabase.from('presupuestos_generados').select('*').eq('id', obra.presupuesto_vinculado_id).single()
          : Promise.resolve({ data: null }),
        obra.cliente_id
          ? supabase.from('clientes').select('*').eq('id', obra.cliente_id).single()
          : Promise.resolve({ data: null }),
        getEmpresaConfig(supabase),
      ])
      setFacturas(facs || [])
      setNumeros((nums || []).map((x: any) => x.numero_factura).filter(Boolean))
      setPresupuesto(pres || null)
      setCliente(cli || null)
      setEmpresa(emp)
    } catch (e: any) {
      toast.error('Error al cargar facturación: ' + (e?.message || ''))
    } finally {
      setLoading(false)
    }
  }, [obra?.id, obra?.cliente_id, obra?.presupuesto_vinculado_id, supabase])

  useEffect(() => { cargar() }, [cargar])

  const ultima = facturas.length > 0 ? facturas[facturas.length - 1] : null
  const anteriores: Anterior[] = facturas
    .map(f => ({ numero: f.numero_factura || 'S/N', base: baseFacturada(f) }))
    .filter(a => Math.abs(a.base) > 0.005)
  const anteriorBase = anteriores.reduce((a, x) => a + x.base, 0)

  const totalFacturado = facturas.reduce((a, f) => a + (Number(f.importe_total) || 0), 0)
  const totalACobrar = facturas.reduce((a, f) => a + (Number(f.importe_cobrar ?? f.importe_total) || 0), 0)

  const siguienteNumero = () => {
    const usados = numeros
      .map(n => String(n).trim())
      .filter(n => /^\d{5}$/.test(n))
      .map(n => parseInt(n, 10))
    const ultimo = usados.length > 0 ? Math.max(...usados) : 26100
    return String(ultimo + 1).padStart(5, '0')
  }

  const abrir = (modo: Modo) => {
    let lineas: LineaEdit[]
    if (modo === 'presupuesto') lineas = normalizarLineas(presupuesto?.partidas_json || [])
    else if (modo === 'continuar') lineas = normalizarLineas(ultima?.partidas || [])
    else lineas = [{ descripcion: '', unidad: 'ud', cantidad: '1', precio: '' }]

    setEditor({
      modo,
      numero: siguienteNumero(),
      fecha: new Date().toISOString().slice(0, 10),
      lineas,
      notas: '',
      anteriores,
      anteriorBase,
      facturaAnteriorId: ultima?.id || null,
      presupuestoNumero: presupuesto?.numero_presupuesto || null,
    })
    setShowOpciones(false)
  }

  const actualizarLinea = (i: number, campo: keyof LineaEdit, valor: string) => {
    setEditor(prev => {
      if (!prev) return prev
      const lineas = [...prev.lineas]
      lineas[i] = { ...lineas[i], [campo]: valor }
      return { ...prev, lineas }
    })
  }

  const agregarLinea = () => setEditor(prev => prev ? {
    ...prev,
    lineas: [...prev.lineas, { descripcion: '', unidad: 'ud', cantidad: '1', precio: '' }],
  } : prev)

  const eliminarLinea = (i: number) => setEditor(prev => prev ? {
    ...prev,
    lineas: prev.lineas.filter((_, idx) => idx !== i),
  } : prev)

  const totalesEditor = useMemo(() => {
    if (!editor) return { base: 0, pendiente: 0, iva: 0, total: 0 }
    const base = editor.lineas.reduce((a, l) => a + num(l.cantidad) * num(l.precio), 0)
    const pendiente = base - editor.anteriorBase
    const iva = pendiente * 0.21
    return { base, pendiente, iva, total: pendiente + iva }
  }, [editor])

  const guardar = async (tambienPdf: boolean) => {
    if (!editor) return
    const lineasValidas = editor.lineas.filter(l => l.descripcion.trim())
    if (!editor.numero.trim()) return toast.error('Escribe el número de factura')
    if (lineasValidas.length === 0) return toast.error('Añade al menos una línea')
    if (totalesEditor.base <= 0) return toast.error('El importe de las líneas debe ser mayor que 0')
    if (totalesEditor.total <= 0) {
      return toast.error('El total a cobrar es 0 o negativo. Revisa las líneas o las facturas anteriores.')
    }

    const partidas = lineasValidas.map((l, i) => {
      const cantidad = num(l.cantidad)
      const precio = num(l.precio)
      return {
        item: i + 1,
        descripcion: l.descripcion.trim(),
        unidad: l.unidad.trim() || 'ud',
        medicion: cantidad,
        cantidad,
        precio_unitario: precio,
        total_euros: +(cantidad * precio).toFixed(2),
      }
    })

    const base = +totalesEditor.base.toFixed(2)
    const iva = +totalesEditor.iva.toFixed(2)
    const totalLineas = +(base + base * 0.21).toFixed(2)
    const totalCobrar = +totalesEditor.total.toFixed(2)

    setGuardando(true)
    try {
      const { data, error } = await supabase.from('facturas').insert([{
        obra_id: obra.id,
        numero_factura: editor.numero.trim(),
        fecha_emision: editor.fecha,
        tipo: 'Ordinaria',
        cliente_id: cliente?.id || obra.cliente_id || null,
        cliente_nombre: cliente?.nombre || presupuesto?.cliente_nombre || '',
        cliente_cif: cliente?.nif_cif || '',
        cliente_direccion: cliente?.direccion || '',
        cliente_email: cliente?.email || '',
        obra: obra.titulo,
        presupuesto_origen: null,
        presupuesto_numero: editor.presupuestoNumero,
        partidas,
        subtotal: base,
        total_iva: iva,
        importe_total: totalLineas,
        importe_anterior: +editor.anteriorBase.toFixed(2),
        importe_cobrar: totalCobrar,
        factura_anterior_id: editor.facturaAnteriorId,
        iban: empresa.iban,
        notas: editor.notas.trim() || null,
      }]).select('*').single()

      if (error || !data) throw new Error(error?.message || 'No se pudo guardar')

      if (tambienPdf) {
        try {
          generarPDFFacturaObra({
            numero_factura: data.numero_factura,
            fecha_emision: data.fecha_emision,
            cliente_nombre: data.cliente_nombre,
            cliente_cif: data.cliente_cif,
            cliente_direccion: data.cliente_direccion,
            cliente_email: data.cliente_email,
            obra: data.obra,
            presupuesto: data.presupuesto_numero,
            lineas: partidas.map((p): FacturaLineaPDF => ({
              descripcion: p.descripcion,
              unidad: p.unidad,
              cantidad: p.medicion,
              precio_unitario: p.precio_unitario,
              total: p.total_euros,
            })),
            subtotal: base,
            anteriores: editor.anteriores,
            base_pendiente: +totalesEditor.pendiente.toFixed(2),
            iva,
            total_cobrar: totalCobrar,
            notas: data.notas,
            empresa,
          })
        } catch (e: any) {
          toast.warning('Factura guardada, pero no se pudo generar el PDF: ' + (e?.message || ''))
        }
      }

      toast.success('Factura creada')
      setEditor(null)
      await cargar()
    } catch (e: any) {
      const msg = String(e?.message || '')
      if (msg.includes('duplicate') || msg.includes('unique')) {
        toast.error('Ya existe una factura con ese número')
      } else {
        toast.error('Error al guardar la factura: ' + msg)
      }
    } finally {
      setGuardando(false)
    }
  }

  const descargarPDF = (f: any) => {
    const idx = facturas.findIndex(x => x.id === f.id)
    const previas = idx > 0
      ? facturas.slice(0, idx).map(x => ({ numero: x.numero_factura || 'S/N', base: baseFacturada(x) }))
      : []
    const subtotal = Number(f.subtotal) || (Number(f.importe_total) || 0) / 1.21
    const ant = Number(f.importe_anterior || 0)
    const pendiente = subtotal - ant
    const iva = pendiente * 0.21
    const lineas = normalizarLineas(f.partidas || []).filter(l => l.descripcion.trim())
    generarPDFFacturaObra({
      numero_factura: f.numero_factura || 'S/N',
      fecha_emision: f.fecha_emision || new Date().toISOString(),
      cliente_nombre: f.cliente_nombre || '',
      cliente_cif: f.cliente_cif,
      cliente_direccion: f.cliente_direccion,
      cliente_email: f.cliente_email,
      obra: f.obra || obra.titulo,
      presupuesto: f.presupuesto_numero || null,
      lineas: lineas.map(l => ({
        descripcion: l.descripcion,
        unidad: l.unidad,
        cantidad: num(l.cantidad),
        precio_unitario: num(l.precio),
        total: num(l.cantidad) * num(l.precio),
      })),
      subtotal,
      anteriores: previas.length > 0 ? previas : (ant ? [{ numero: 'anteriores', base: ant }] : []),
      base_pendiente: pendiente,
      iva,
      total_cobrar: Number(f.importe_cobrar ?? (pendiente + iva)),
      notas: f.notas,
      empresa,
    })
  }

  const eliminarFactura = async (f: any) => {
    const idx = facturas.findIndex(x => x.id === f.id)
    const posteriores = idx >= 0 ? facturas.length - 1 - idx : 0
    const aviso = posteriores > 0
      ? ` Hay ${posteriores} factura(s) posterior(es) que conservarán sus importes ya calculados.`
      : ''
    if (!confirm(`¿Borrar la factura ${f.numero_factura}?${aviso}`)) return
    try {
      // Desvincular las facturas posteriores que apunten a esta
      await supabase.from('facturas').update({ factura_anterior_id: null }).eq('factura_anterior_id', f.id)
      const { error } = await supabase.from('facturas').delete().eq('id', f.id)
      if (error) throw new Error(error.message)
      toast.success('Factura eliminada')
      await cargar()
    } catch (e: any) {
      toast.error('Error al borrar la factura: ' + (e?.message || ''))
    }
  }

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="animate-spin h-10 w-10 text-[#295693]" /></div>

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h3 className="font-black text-[13px] uppercase tracking-[0.2em] text-[#295693] flex items-center gap-2">
            <Receipt size={18} /> Facturación de la obra
          </h3>
          <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mt-1">
            Facturas emitidas por ODEPLAC a {cliente?.nombre || 'la constructora'}
          </p>
        </div>
        <button
          onClick={() => setShowOpciones(true)}
          className="flex items-center justify-center gap-2 bg-[#295693] text-white px-6 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-700 transition-all"
        >
          <Plus size={15} /> Generar factura
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border-2 border-blue-50 rounded-2xl p-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Facturas</p>
          <p className="text-2xl font-black italic text-[#295693]">{facturas.length}</p>
        </div>
        <div className="bg-white border-2 border-blue-50 rounded-2xl p-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Facturado</p>
          <p className="text-2xl font-black italic text-[#295693]">{fmt(totalFacturado)} €</p>
        </div>
        <div className="bg-white border-2 border-green-100 rounded-2xl p-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-green-600">A cobrar</p>
          <p className="text-2xl font-black italic text-green-700">{fmt(totalACobrar)} €</p>
        </div>
      </div>

      {facturas.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed border-zinc-200 rounded-3xl">
          <Receipt className="mx-auto text-zinc-200 mb-3" size={34} />
          <p className="text-[11px] font-black uppercase tracking-widest text-zinc-400">Esta obra aún no tiene facturas</p>
        </div>
      ) : (
        <div className="space-y-3">
          {facturas.map((f, i) => (
            <div key={f.id} className="bg-white border-2 border-zinc-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-blue-50 text-[#295693] flex items-center justify-center shrink-0">
                  <FileText size={19} />
                </div>
                <div className="min-w-0">
                  <p className="font-black uppercase italic text-sm text-zinc-800">
                    Factura {f.numero_factura} <span className="text-[9px] font-bold text-zinc-400 not-italic">· {i + 1}/{facturas.length}</span>
                  </p>
                  <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    {new Date(f.fecha_emision).toLocaleDateString('es-ES')} · {f.presupuesto_numero ? `Presupuesto ${f.presupuesto_numero}` : 'Sin presupuesto'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 text-right">
                <div>
                  <p className="text-[8px] font-black uppercase text-zinc-400">Base</p>
                  <p className="text-xs font-black text-zinc-700">{fmt(Number(f.subtotal) || 0)} €</p>
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase text-zinc-400">Anterior</p>
                  <p className="text-xs font-black text-zinc-500">{fmt(Number(f.importe_anterior) || 0)} €</p>
                </div>
                <div>
                  <p className="text-[8px] font-black uppercase text-green-600">A cobrar</p>
                  <p className="text-sm font-black text-green-700">{fmt(Number(f.importe_cobrar ?? f.importe_total) || 0)} €</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => descargarPDF(f)} className="p-2.5 rounded-xl bg-zinc-100 text-zinc-500 hover:bg-[#295693] hover:text-white transition-all" title="Descargar PDF">
                  <FileDown size={16} />
                </button>
                <button onClick={() => eliminarFactura(f)} className="p-2.5 rounded-xl bg-red-50 text-red-400 hover:bg-red-600 hover:text-white transition-all" title="Borrar factura">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-300">
        Las facturas anteriores se descuentan de la base de la nueva factura; el IVA se aplica solo a lo pendiente.
      </p>

      {/* OPCIONES */}
      {showOpciones && (
        <div className="fixed inset-0 z-[600] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-[2rem] p-7 shadow-2xl space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-xl font-black uppercase italic text-[#295693]">Generar factura</h3>
                <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mt-1">
                  Elige de dónde salen las líneas
                </p>
              </div>
              <button onClick={() => setShowOpciones(false)} className="p-2 rounded-xl hover:bg-zinc-100"><X size={18} /></button>
            </div>

            <button onClick={() => abrir('empty')} className="w-full text-left p-4 rounded-2xl border-2 border-zinc-100 hover:border-[#295693] transition-all">
              <p className="font-black uppercase text-sm text-zinc-800">Factura vacía</p>
              <p className="text-[10px] font-bold text-zinc-400 mt-1">Para adelantos o partidas sin detallar. Empiezas con líneas en blanco.</p>
            </button>

            <button
              onClick={() => abrir('presupuesto')}
              disabled={!presupuesto}
              className="w-full text-left p-4 rounded-2xl border-2 border-zinc-100 hover:border-[#295693] transition-all disabled:opacity-40 disabled:hover:border-zinc-100"
            >
              <p className="font-black uppercase text-sm text-zinc-800">A partir del presupuesto</p>
              <p className="text-[10px] font-bold text-zinc-400 mt-1">
                {presupuesto
                  ? `Carga las partidas del presupuesto ${presupuesto.numero_presupuesto || ''} y se pueden editar.`
                  : 'Esta obra no tiene un presupuesto vinculado.'}
              </p>
            </button>

            {facturas.length > 0 && (
              <button onClick={() => abrir('continuar')} className="w-full text-left p-4 rounded-2xl border-2 border-zinc-100 hover:border-[#295693] transition-all">
                <p className="font-black uppercase text-sm text-zinc-800">Continuar con la última factura</p>
                <p className="text-[10px] font-bold text-zinc-400 mt-1">
                  Copia las líneas de {ultima?.numero_factura} y descuenta lo ya facturado.
                </p>
              </button>
            )}

            {anteriorBase > 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-3 flex items-start gap-2">
                <AlertCircle size={15} className="text-amber-600 mt-0.5 shrink-0" />
                <p className="text-[10px] font-bold text-amber-700">
                  Ya hay {fmt(anteriorBase)} € de base facturada en esta obra. Se descontará automáticamente.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDITOR */}
      {editor && (
        <div className="fixed inset-0 z-[610] bg-black/80 overflow-y-auto p-3 sm:p-6">
          <div className="bg-white w-full max-w-6xl mx-auto rounded-[2rem] shadow-2xl">
            <div className="flex items-start justify-between gap-3 p-5 sm:p-7 border-b border-zinc-100">
              <div>
                <h3 className="text-xl sm:text-2xl font-black uppercase italic text-[#295693]">
                  {editor.modo === 'empty' ? 'Factura vacía' : editor.modo === 'presupuesto' ? 'Factura desde presupuesto' : 'Continuar factura'}
                </h3>
                <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mt-1">
                  {cliente?.nombre || presupuesto?.cliente_nombre || 'Cliente'} · {obra.titulo}
                </p>
              </div>
              <button onClick={() => setEditor(null)} className="p-2 rounded-xl hover:bg-zinc-100"><X size={20} /></button>
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Nº factura</label>
                  <input
                    value={editor.numero}
                    onChange={e => setEditor({ ...editor, numero: e.target.value })}
                    className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-black text-zinc-800 outline-none focus:border-[#295693]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Fecha</label>
                  <input
                    type="date"
                    value={editor.fecha}
                    onChange={e => setEditor({ ...editor, fecha: e.target.value })}
                    className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-bold text-zinc-800 outline-none focus:border-[#295693]"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Presupuesto</label>
                  <div className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 font-bold text-zinc-600">
                    {editor.presupuestoNumero || 'Sin presupuesto'}
                  </div>
                </div>
              </div>

              {editor.anteriorBase > 0 && (
                <div className="bg-amber-50 border-2 border-amber-100 rounded-2xl p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 mb-2">Ya facturado anteriormente</p>
                  <div className="flex flex-wrap gap-2">
                    {editor.anteriores.map((a, i) => (
                      <span key={i} className="bg-white border border-amber-200 rounded-lg px-2.5 py-1 text-[10px] font-bold text-amber-800">
                        {a.numero}: {fmt(a.base)} €
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-zinc-100">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="bg-[#295693] text-white">
                      <th className="text-left p-3 text-[9px] font-black uppercase tracking-widest">Descripción</th>
                      <th className="p-3 text-[9px] font-black uppercase tracking-widest w-20">Ud</th>
                      <th className="p-3 text-[9px] font-black uppercase tracking-widest w-24">Cantidad</th>
                      <th className="p-3 text-[9px] font-black uppercase tracking-widest w-28">Precio</th>
                      <th className="p-3 text-[9px] font-black uppercase tracking-widest w-28 text-right">Importe</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {editor.lineas.map((l, i) => (
                      <tr key={i} className="border-t border-zinc-100">
                        <td className="p-2">
                          <input
                            value={l.descripcion}
                            onChange={e => actualizarLinea(i, 'descripcion', e.target.value)}
                            placeholder="Descripción"
                            className="w-full bg-zinc-50 border border-zinc-100 rounded-lg p-2 font-medium text-zinc-800 outline-none focus:border-[#295693]"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            value={l.unidad}
                            onChange={e => actualizarLinea(i, 'unidad', e.target.value)}
                            className="w-full bg-zinc-50 border border-zinc-100 rounded-lg p-2 text-center font-medium text-zinc-700 outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            inputMode="decimal"
                            value={l.cantidad}
                            onChange={e => actualizarLinea(i, 'cantidad', e.target.value)}
                            className="w-full bg-zinc-50 border border-zinc-100 rounded-lg p-2 text-right font-medium text-zinc-700 outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            inputMode="decimal"
                            value={l.precio}
                            onChange={e => actualizarLinea(i, 'precio', e.target.value)}
                            className="w-full bg-zinc-50 border border-zinc-100 rounded-lg p-2 text-right font-medium text-zinc-700 outline-none"
                          />
                        </td>
                        <td className="p-2 text-right font-black text-[#295693] whitespace-nowrap">
                          {fmt(num(l.cantidad) * num(l.precio))} €
                        </td>
                        <td className="p-1 text-center">
                          <button onClick={() => eliminarLinea(i)} className="p-2 text-red-300 hover:text-red-600"><Trash2 size={14} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button onClick={agregarLinea} className="flex items-center gap-2 bg-white border-2 border-zinc-200 text-zinc-600 px-4 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest hover:border-[#295693]">
                <Plus size={14} /> Añadir línea
              </button>

              <div className="flex flex-col sm:flex-row sm:justify-end">
                <div className="w-full sm:w-80 space-y-1.5 text-sm">
                  <div className="flex justify-between text-zinc-500"><span>Subtotal</span><span className="font-bold">{fmt(totalesEditor.base)} €</span></div>
                  {editor.anteriorBase > 0 && (
                    <div className="flex justify-between text-amber-700"><span>Ya facturado</span><span className="font-bold">-{fmt(editor.anteriorBase)} €</span></div>
                  )}
                  {editor.anteriorBase > 0 && (
                    <div className="flex justify-between text-zinc-700 font-black"><span>Base pendiente</span><span>{fmt(totalesEditor.pendiente)} €</span></div>
                  )}
                  <div className="flex justify-between text-zinc-500"><span>IVA 21%</span><span className="font-bold">{fmt(totalesEditor.iva)} €</span></div>
                  <div className="flex justify-between border-t-2 border-zinc-200 pt-2 text-lg font-black text-[#295693]">
                    <span>Total a cobrar</span><span>{fmt(totalesEditor.total)} €</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Notas (opcional)</label>
                <textarea
                  value={editor.notas}
                  onChange={e => setEditor({ ...editor, notas: e.target.value })}
                  rows={2}
                  className="mt-1 w-full bg-zinc-50 border-2 border-zinc-100 rounded-xl p-3 text-sm font-medium text-zinc-700 outline-none focus:border-[#295693]"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:justify-end gap-2 border-t border-zinc-100 pt-4">
                <button onClick={() => setEditor(null)} className="px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest text-zinc-500 hover:bg-zinc-100">
                  Cancelar
                </button>
                <button onClick={() => guardar(false)} disabled={guardando} className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest bg-zinc-100 text-zinc-700 hover:bg-zinc-200 disabled:opacity-50">
                  {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Guardar
                </button>
                <button onClick={() => guardar(true)} disabled={guardando} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest bg-[#295693] text-white hover:bg-blue-700 disabled:opacity-50">
                  {guardando ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} Guardar y PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
