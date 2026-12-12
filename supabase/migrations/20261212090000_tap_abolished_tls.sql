-- TAP (taxe sur l'activité professionnelle) was abolished for all taxpayers from
-- 1 January 2024 (Loi de finances 2024, art. 14). Replace the legal-library entry
-- with the taxe locale de solidarité (LF 2024, art. 15), which only applies to
-- pipeline transport of hydrocarbons and mining activities.
UPDATE public.tax_legal_documents
SET title = 'TAP supprimée — Taxe locale de solidarité',
    category = 'TLS',
    content = 'TAP supprimée pour tous les contribuables depuis le 1er janvier 2024 (LF 2024, art. 14). Taxe locale de solidarité (LF 2024, art. 15) : 3% transport par canalisation des hydrocarbures, 1,5% activités minières, sur le CA HT.',
    keywords = ARRAY['tap','tls','taxe locale de solidarité','mines','canalisation']
WHERE category = 'TAP';
