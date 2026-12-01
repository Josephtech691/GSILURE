-- Attribution immuable des ventes à la caisse en vigueur au moment de la vente.
-- Backfill historique : les données antérieures sont affectées selon le rattachement
-- actuellement enregistré (l'historique des changements de statut n'existait pas).
ALTER TABLE clients_vente ADD COLUMN IF NOT EXISTS caisse_attribution_id UUID REFERENCES users(id);

UPDATE clients_vente cv
SET caisse_attribution_id = COALESCE(u.rattache_a_id, u.id)
FROM ventes_journees vj
JOIN users u ON u.id = vj.employe_id
WHERE cv.journee_id = vj.id AND cv.caisse_attribution_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_clients_vente_caisse_attribution
  ON clients_vente(caisse_attribution_id);
