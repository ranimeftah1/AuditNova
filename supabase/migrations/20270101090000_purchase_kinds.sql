-- What a purchase is about decides its account: electricity, rent, telephone, a
-- lawyer's fee, a machine... Until now every purchase was goods, raw materials or services.
ALTER TABLE public.tax_invoices DROP CONSTRAINT IF EXISTS tax_invoices_nature_check;
ALTER TABLE public.tax_invoices ADD CONSTRAINT tax_invoices_nature_check CHECK (
  nature IN ('goods', 'products', 'services')
  OR (
    invoice_type = 'purchase'
    AND nature IN (
      'supplies', 'rent', 'repair', 'insurance', 'fees', 'ads', 'transport', 'travel',
      'telecom', 'equipment', 'assets'
    )
  )
);
