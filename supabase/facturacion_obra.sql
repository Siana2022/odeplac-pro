-- ============================================================
-- Facturación por obra
-- Ejecutar en el SQL Editor de Supabase (idempotente).
-- ============================================================

-- 1) Campos para facturas acumulativas
ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS factura_anterior_id UUID REFERENCES public.facturas(id);

ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS importe_anterior NUMERIC NOT NULL DEFAULT 0;

ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS importe_cobrar NUMERIC;

ALTER TABLE public.facturas
  ADD COLUMN IF NOT EXISTS presupuesto_numero TEXT;

-- 2) Rellenar las facturas existentes (no se borra nada)
UPDATE public.facturas
SET importe_anterior = 0
WHERE importe_anterior IS NULL;

UPDATE public.facturas
SET importe_cobrar = COALESCE(importe_total, subtotal * 1.21, 0)
WHERE importe_cobrar IS NULL;

-- 3) Intentar enlazar facturas antiguas con su obra por el texto de "obra"
UPDATE public.facturas f
SET obra_id = o.id
FROM public.obras o
WHERE f.obra_id IS NULL
  AND f.obra IS NOT NULL
  AND LOWER(BTRIM(f.obra)) = LOWER(BTRIM(o.titulo));

-- 4) Recuperar el número de presupuesto de las facturas que ya lo tengan enlazado
UPDATE public.facturas f
SET presupuesto_numero = p.numero_presupuesto
FROM public.presupuestos_generados p
WHERE f.presupuesto_origen = p.id
  AND f.presupuesto_numero IS NULL;

CREATE INDEX IF NOT EXISTS facturas_obra_id_idx ON public.facturas (obra_id);
CREATE INDEX IF NOT EXISTS facturas_fecha_emision_idx ON public.facturas (fecha_emision);
