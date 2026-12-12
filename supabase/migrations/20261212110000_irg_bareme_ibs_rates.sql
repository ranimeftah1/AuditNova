-- Legal library: current IRG salary barème (CIDTA art. 104, in force since
-- January 2022, unchanged by LF 2026) and the three IBS rates (CIDTA art. 150).
UPDATE public.tax_legal_documents
SET title = 'IRG salaires — Barème (art. 104 CIDTA)',
    year = 2026,
    content = 'Revenu imposable = brut − CNAS salarié 9%. Barème annuel : 0% jusqu''à 240 000 DA, 23% jusqu''à 480 000, 27% jusqu''à 960 000, 30% jusqu''à 1 920 000, 33% jusqu''à 3 840 000, 35% au-delà (mensuel : ÷ 12). Abattement 40% sur l''IRG, entre 1 000 et 1 500 DA/mois. Exonération jusqu''à 30 000 DA imposables/mois ; de 30 001 à 35 000 DA : IRG × 137/51 − 27 925/8.',
    keywords = ARRAY['irg','salaire','cnas','barème','abattement']
WHERE category = 'IRG';

UPDATE public.tax_legal_documents
SET year = 2026,
    content = '19% production de biens ; 23% BTPH (bâtiment, travaux publics, hydraulique), tourisme et thermalisme (hors agences de voyages) ; 26% autres activités. Acomptes mensuels via G50.',
    keywords = ARRAY['ibs','société','19%','23%','26%']
WHERE category = 'IBS';
