import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { EmpresaConfig } from '@/lib/empresa'

export interface FacturaLineaPDF {
  descripcion: string
  unidad?: string
  cantidad: number
  precio_unitario: number
  total: number
}

export interface FacturaAnteriorPDF {
  numero: string
  base: number
}

export interface FacturaPDFData {
  numero_factura: string
  fecha_emision: string
  cliente_nombre: string
  cliente_cif?: string | null
  cliente_direccion?: string | null
  cliente_email?: string | null
  obra?: string | null
  presupuesto?: string | null
  lineas: FacturaLineaPDF[]
  subtotal: number
  anteriores: FacturaAnteriorPDF[]
  base_pendiente: number
  iva: number
  total_cobrar: number
  notas?: string | null
  empresa: EmpresaConfig
}

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Factura de obra con la estética de la proforma de ODEPLAC:
 * cabecera, transferencia, tabla azul, subtotal amarillo y fracciones anteriores.
 */
export function generarPDFFacturaObra(data: FacturaPDFData) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const AZUL: [number, number, number] = [46, 111, 158]
  const AZUL_OSCURO: [number, number, number] = [30, 61, 107]
  const AMARILLO: [number, number, number] = [255, 255, 153]
  const GRIS: [number, number, number] = [120, 120, 120]
  const empresa = data.empresa

  // ── Cabecera ──────────────────────────────────────────────────────────────
  doc.setTextColor(...AZUL_OSCURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(26)
  doc.text('ODEPLAC', 14, 20)

  doc.setFontSize(7.5)
  doc.text('CONSTRUCCIONES EN SECO S.L.', 14, 26)

  doc.setDrawColor(...AZUL)
  doc.setLineWidth(0.6)
  doc.line(14, 30, 196, 30)

  doc.setTextColor(0)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.8)
  doc.text(`DIRECCION: ${empresa.direccion}`, 14, 35)
  doc.text(`CIF: ${empresa.cif}`, 196, 35, { align: 'right' })
  doc.text(`Telefono: ${empresa.telefono}`, 14, 39)
  doc.text(`E-mail: ${empresa.email}`, 70, 39)
  doc.text(empresa.web, 196, 39, { align: 'right' })

  doc.setTextColor(...AZUL_OSCURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.text('PAGO TRANSFERENCIA BANCARIA', 14, 47)
  doc.text(empresa.iban, 14, 51)

  // Documento
  doc.setFontSize(9)
  doc.text('FACTURA', 196, 47, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(`Nº: ${data.numero_factura}`, 196, 52, { align: 'right' })
  doc.text(`Fecha: ${new Date(data.fecha_emision).toLocaleDateString('es-ES')}`, 196, 57, { align: 'right' })

  // ── Cliente ───────────────────────────────────────────────────────────────
  doc.setDrawColor(220, 225, 232)
  doc.setLineWidth(0.25)
  doc.line(14, 58, 196, 58)

  doc.setTextColor(0)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text((data.cliente_nombre || '').toUpperCase(), 14, 65)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  doc.text(`CIF: ${data.cliente_cif || ''}`, 14, 70)
  doc.text(`DIRECCION: ${data.cliente_direccion || ''}`, 14, 74)
  if (data.cliente_email) doc.text(`E-mail: ${data.cliente_email}`, 14, 78)
  doc.text(`OBRA: ${(data.obra || '').toUpperCase()}`, 14, 82)
  if (data.presupuesto) doc.text(`Presupuesto: ${data.presupuesto}`, 14, 86)

  // ── Tabla ─────────────────────────────────────────────────────────────────
  const body = data.lineas.map(l => [
    l.descripcion,
    `${l.unidad ? l.unidad + ' · ' : ''}${fmt(l.cantidad)}`,
    fmt(l.precio_unitario),
    `${fmt(l.total)} €`,
  ])

  autoTable(doc, {
    startY: 92,
    head: [['Descripción', 'Cantidad', 'Precio unitario', 'Coste']],
    body,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, lineColor: [225, 230, 236], lineWidth: 0.15 },
    headStyles: { fillColor: AZUL, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 102 },
      1: { cellWidth: 24, halign: 'right' },
      2: { cellWidth: 28, halign: 'right' },
      3: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  })

  // ── Resumen ───────────────────────────────────────────────────────────────
  let y = ((doc as any).lastAutoTable?.finalY || 150) + 8
  const ensure = (needed = 8) => {
    if (y + needed > 280) {
      doc.addPage()
      y = 20
    }
  }

  ensure(10)
  doc.setFillColor(...AMARILLO)
  doc.rect(126, y - 4.5, 70, 7, 'F')
  doc.setTextColor(0)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text('Subtotal', 129, y)
  doc.text(`${fmt(data.subtotal)} €`, 194, y, { align: 'right' })
  y += 8

  for (const ant of data.anteriores) {
    ensure(6)
    doc.setTextColor(100)
    doc.text(`A cuenta ${ant.numero}`, 129, y)
    doc.text(`-${fmt(ant.base)} €`, 194, y, { align: 'right' })
    y += 5.5
  }

  if (data.anteriores.length > 0) {
    ensure(7)
    doc.setTextColor(0)
    doc.setFont('helvetica', 'bold')
    doc.text('Base pendiente', 129, y)
    doc.text(`${fmt(data.base_pendiente)} €`, 194, y, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    y += 7
  }

  ensure(7)
  doc.text('IVA 21%', 129, y)
  doc.text(`${fmt(data.iva)} €`, 194, y, { align: 'right' })
  y += 8

  ensure(10)
  doc.setDrawColor(...AZUL_OSCURO)
  doc.setLineWidth(0.4)
  doc.line(126, y - 4, 196, y - 4)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('TOTAL A COBRAR', 129, y + 2)
  doc.text(`${fmt(data.total_cobrar)} €`, 194, y + 2, { align: 'right' })

  // ── Notas ─────────────────────────────────────────────────────────────────
  if (data.notas) {
    y += 12
    ensure(12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...GRIS)
    doc.text(doc.splitTextToSize(data.notas, 180), 14, y)
  }

  // ── Pie ───────────────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(150)
    doc.text(`ODEPLAC · ${empresa.nombre_fiscal}`, 14, 290)
    doc.text(`${i} / ${pages}`, 196, 290, { align: 'right' })
  }

  const safe = (data.numero_factura || 'factura').replace(/[^\w.-]+/g, '_')
  doc.save(`Factura_${safe}.pdf`)
}
