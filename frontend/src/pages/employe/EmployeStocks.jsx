import { useEffect, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import api from '../../lib/api';
import { useToast, ToastDisplay } from '../../components/ui/Toast';

// Page « Mon stock & mes bacs » : même structure et même présentation que « Stocks & Bacs » de l'admin,
// mais sur le stock PRIVÉ de l'employé (calculé à partir de la date de chacun de ses dépôts).

const formatDateSafe = (val, motif = 'd MMM yy') => {
  if (!val) return '—';
  try {
    const d = new Date(String(val).split('T')[0] + 'T12:00:00');
    return isNaN(d.getTime()) ? '—' : format(d, motif, { locale: fr });
  } catch { return '—'; }
};

const TYPES_POISSONS = ['silure', 'tilapia', 'carpe', 'autre'];
const CATEGORIES_POIDS = ['alevins', '200g', '400g', '500g', '600g', '800g', '1kg+'];
const COULEURS_BAC = ['bg-blue-100 text-blue-700', 'bg-green-100 text-green-700', 'bg-purple-100 text-purple-700', 'bg-amber-100 text-amber-700', 'bg-red-100 text-red-700', 'bg-teal-100 text-teal-700', 'bg-indigo-100 text-indigo-700'];
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const fmt = (v, d = 1) => Number(v || 0).toFixed(d);

export default function EmployeStocks() {
  const { toast, show } = useToast();
  const [activeTab, setActiveTab] = useState('bacs');
  const [loading, setLoading] = useState(true);
  const [bacsData, setBacsData] = useState(null);
  const [depots, setDepots] = useState([]);
  const [hist, setHist] = useState([]);
  const [prix, setPrix] = useState([]);
  const [periods, setPeriods] = useState({ periodes: [], periode_active: false });
  const [chart, setChart] = useState([]);
  const [transferts, setTransferts] = useState([]);
  const [transfertForm, setTransfertForm] = useState({ bac_source: '', bac_destination: '', quantite_kg: '', date_transfert: aujourdhui(), commentaire: '' });

  const [depotForm, setDepotForm] = useState({ quantite_kg: '', type_stock: 'silure', poids_categorie: '', bac_numero: '', date_depot: aujourdhui(), note: '', reduction_pct: '' });
  const [prixForm, setPrixForm] = useState({ type_stock: 'silure', poids_categorie: '', nouveau_prix: '' });
  const [perteForm, setPerteForm] = useState({ sous_type: 'perte_poids', type_stock: 'silure', poids_categorie: '', bac_numero: '', quantite_kg: '', commentaire: '', date_mouvement: aujourdhui() });
  const [retraitForm, setRetraitForm] = useState({ bac_numero: '', quantite_kg: '', date_mouvement: aujourdhui(), commentaire: '' });
  const [pf, setPf] = useState({ date_debut: aujourdhui(), date_fin: '', commentaire: '', stock_depart_kg: '0', caisse_depart: '0' });
  const [busy, setBusy] = useState(false);

  const charger = useCallback(async () => {
    try {
      const [b, d, h, p, pr, tr] = await Promise.all([
        api.get('/stocks-employe/bacs'), api.get('/stocks-employe'), api.get('/stocks-employe/historique'),
        api.get('/periodes-employe'), api.get('/stocks-employe/prix'), api.get('/stocks-employe/transferts'),
      ]);
      setTransferts(tr.data || []);
      setBacsData(b.data); setDepots(d.data || []); setHist(h.data || []); setPrix(pr.data || []);
      setPeriods(p.data || { periodes: [], periode_active: false });
      try {
        const g = await api.get('/stocks-employe/graphique', { params: { periode_id: p.data?.periode_active ? p.data?.periode : undefined } });
        setChart(g.data?.points || []);
      } catch { setChart([]); }
    } catch (e) { show(e.response?.data?.message || 'Chargement impossible', 'error'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const envoyer = async (fn, ok) => {
    setBusy(true);
    try { await fn(); show(ok, 'success'); await charger(); return true; }
    catch (e) { show(e.response?.data?.message || 'Erreur', 'error'); return false; }
    finally { setBusy(false); }
  };

  const ajouterDepot = async (e) => {
    e.preventDefault();
    if (await envoyer(() => api.post('/stocks-employe', depotForm), 'Dépôt enregistré dans votre stock privé'))
      setDepotForm({ ...depotForm, quantite_kg: '', note: '' });
  };
  const supprimerDepot = async (id) => {
    if (!window.confirm('Supprimer ce dépôt de votre stock privé ?')) return;
    envoyer(() => api.delete(`/stocks-employe/${id}`), 'Dépôt supprimé');
  };
  const modifierPrix = async (e) => {
    e.preventDefault();
    if (await envoyer(() => api.post('/stocks-employe/prix', prixForm), 'Prix privé mis à jour')) setPrixForm({ ...prixForm, nouveau_prix: '' });
  };
  const declarerPerte = async (e) => {
    e.preventDefault();
    const { sous_type, commentaire, ...reste } = perteForm;
    const prefixe = sous_type === 'mort' ? '💀 Mort' : '⚖️ Perte de poids';
    if (await envoyer(() => api.post('/stocks-employe/mouvements', { ...reste, type: 'perte', commentaire: commentaire ? `${prefixe} — ${commentaire}` : prefixe }), 'Perte enregistrée'))
      setPerteForm({ ...perteForm, quantite_kg: '', commentaire: '' });
  };
  const effectuerRetrait = async (e) => {
    e.preventDefault();
    if (await envoyer(() => api.post('/stocks-employe/mouvements', { ...retraitForm, type: 'retrait' }), 'Retrait enregistré'))
      setRetraitForm({ ...retraitForm, quantite_kg: '', commentaire: '' });
  };
  const supprimerMouvement = async (id) => {
    if (!window.confirm('Supprimer ce mouvement et recalculer votre stock ?')) return;
    envoyer(() => api.delete(`/stocks-employe/mouvements/${id}`), 'Mouvement supprimé');
  };
  const dispoBac = (n) => Number((bacsData?.bacs_resume || []).find((b) => Number(b.bac_numero) === Number(n))?.kg_disponible_bac ?? 0);
  const effectuerTransfert = async (e) => {
    e.preventDefault();
    const kg = Number(transfertForm.quantite_kg);
    if (!transfertForm.bac_source || !transfertForm.bac_destination) return show('Choisis le bac à retirer et le bac de destination.', 'error');
    if (transfertForm.bac_source === transfertForm.bac_destination) return show('Les deux bacs doivent être différents.', 'error');
    if (!Number.isFinite(kg) || kg <= 0) return show('La quantité doit être supérieure à 0 kg.', 'error');
    if (await envoyer(() => api.post('/stocks-employe/transferts', { ...transfertForm, quantite_kg: kg }), 'Transfert enregistré'))
      setTransfertForm({ bac_source: '', bac_destination: '', quantite_kg: '', date_transfert: aujourdhui(), commentaire: '' });
  };
  const annulerTransfert = async (t) => {
    if (!window.confirm(`Annuler ce transfert de ${Number(t.quantite_kg).toFixed(2)} kg (Bac ${t.bac_source} → Bac ${t.bac_destination}) ?`)) return;
    envoyer(() => api.delete(`/stocks-employe/transferts/${t.id}`), 'Transfert annulé');
  };
  const creerPeriode = async (e) => { e.preventDefault(); envoyer(() => api.post('/periodes-employe', pf), 'Période créée et activée'); };
  const basculerPeriode = () => envoyer(() => api.patch('/periodes-employe/toggle', { active: !periods.periode_active }), 'Période mise à jour');
  const choisirPeriode = (id) => id && envoyer(() => api.patch(`/periodes-employe/${id}/selectionner`), 'Période sélectionnée');

  const totaux = bacsData?.totaux || {};
  const resumeBac = {};
  (bacsData?.bacs_resume || []).forEach((b) => { resumeBac[Number(b.bac_numero)] = b; });
  const bacsParNum = {};
  (bacsData?.bacs || []).forEach((b) => { (bacsParNum[b.bac_numero] ||= []).push(b); });
  const prixCourant = (type, cat) => Number(prix.find((p) => p.type_stock === type && (p.poids_categorie || '') === (cat || ''))?.prix_par_kg || 2500);
  const pertes = hist.filter((h) => h.type_mouvement === 'perte');
  const retraits = hist.filter((h) => h.type_mouvement === 'retrait');
  const nonDeduites = Number(totaux.ventes_non_deduites_kg || 0);
  const sansBac = bacsData?.sans_bac;

  if (loading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-ocean-500 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="max-w-4xl space-y-5">
      <ToastDisplay toast={toast} />

      <div>
        <h1 className="text-2xl font-bold text-slate-800">Mon stock & mes bacs</h1>
        <p className="text-sm text-slate-500">Stock privé : visible uniquement dans votre compte. Vos ventes sont déduites à partir de la date de chaque dépôt.</p>
      </div>

      {/* Totaux */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label: 'Kg achetés total', value: `${fmt(totaux.total_kg_achete)} kg`, cls: 'text-ocean-700 bg-ocean-50' },
          { label: 'Kg vendus total', value: `${fmt(totaux.total_kg_vendu)} kg`, cls: 'text-water-700 bg-water-50' },
          { label: 'Kg perdus total', value: `${fmt(totaux.total_kg_perdu)} kg`, cls: 'text-red-700 bg-red-50' },
          { label: 'Kg retirés total', value: `${fmt(totaux.total_kg_retire)} kg`, cls: 'text-amber-700 bg-amber-50' },
          { label: 'Kg déduits (pourcentage)', value: `${(depots.reduce((a, d) => a + (Number(d.reduction_pct) > 0 ? Number(d.quantite_brute_kg || 0) - Number(d.quantite_kg || 0) : 0), 0)).toFixed(1)} kg`, cls: 'text-orange-700 bg-orange-50' },
          { label: 'Kg en stock', value: `${fmt(totaux.reste_kg)} kg`, cls: Number(totaux.reste_kg || 0) < 20 ? 'text-red-700 bg-red-50' : 'text-green-700 bg-green-50' },
          { label: 'Valeur totale achat', value: `${Math.round(totaux.valeur_totale_achat || 0).toLocaleString('fr')} F`, cls: 'text-slate-700 bg-slate-50' },
        ].map((s) => (
          <div key={s.label} className={`stat-card ${s.cls}`}>
            <p className="text-xs opacity-70 mb-1">{s.label}</p>
            <p className="text-xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Onglets */}
      <div className="flex rounded-xl border border-slate-200 overflow-hidden bg-white flex-wrap">
        {[
          { id: 'bacs', label: '🐟 Vue par bacs' }, { id: 'depot', label: '📦 Nouveau dépôt' }, { id: 'historique', label: '📋 Historique' },
          { id: 'prix', label: '💰 Prix' }, { id: 'pertes', label: '⚠️ Pertes' }, { id: 'retrait', label: '📤 Retrait stock' }, { id: 'transfert', label: '🔁 Transfert' },
        ].map((tab) => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2.5 text-xs font-medium transition min-w-[80px] ${activeTab === tab.id ? 'bg-ocean-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── VUE BACS ─── */}
      {activeTab === 'bacs' && (
        <div className="space-y-4">
          {nonDeduites >= 0.05 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs p-3">
              ⚠️ <strong>{fmt(nonDeduites)} kg</strong> de vos ventes dépassent le stock disponible à leur date : ils ne sont pas déduits. Ajoutez un dépôt à la bonne date pour les prendre en compte.
            </div>
          )}
          {sansBac && sansBac.kg_entre > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs p-3">
              ℹ️ Dépôts sans bac : <strong>{fmt(sansBac.kg_entre)} kg</strong> déposés, <strong>{fmt(sansBac.kg_disponible)} kg</strong> restants (comptés dans le total, pas dans un bac).
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6, 7].map((numBac) => {
              const contenu = bacsParNum[numBac] || [];
              const r = resumeBac[numBac] || {};
              const kgRestant = Number(r.kg_disponible_bac || 0);
              const valeur = Math.round(r.valeur_restante || 0);
              return (
                <div key={numBac} className="card overflow-hidden">
                  <div className={`px-4 py-2.5 flex items-center justify-between ${COULEURS_BAC[numBac - 1]}`}>
                    <span className="font-bold text-sm">Bac {numBac}</span>
                    <span className={`text-right text-xs font-medium ${kgRestant < -0.0001 ? 'text-red-600' : ''}`}>{kgRestant.toFixed(1)} kg restants<br /><strong>{valeur.toLocaleString('fr-FR')} FCFA</strong></span>
                  </div>
                  <div className="p-3 space-y-2 min-h-[60px]">
                    {contenu.length === 0
                      ? <p className="text-xs text-slate-400 italic text-center py-2">Bac vide</p>
                      : contenu.map((b, i) => (
                        <div key={i} className="flex justify-between items-center text-xs">
                          <div>
                            <span className="font-medium text-slate-700">{b.type_stock}</span>
                            {b.poids_categorie && <span className="text-slate-400 ml-1">· {b.poids_categorie}</span>}
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-slate-700">{fmt(b.kg_total)} kg</span>
                            <p className="text-slate-400">{Math.round(b.dernier_prix || 0).toLocaleString('fr')} F/kg</p>
                          </div>
                        </div>
                      ))}
                  </div>
                  <div className="px-3 pb-3 pt-2 border-t border-slate-100 space-y-1">
                    <div className="flex justify-between text-xs"><span className="text-slate-500">Valeur restante</span><strong className="text-green-700">{valeur.toLocaleString('fr-FR')} FCFA</strong></div>
                    {(Number(r.kg_transfere_in) > 0 || Number(r.kg_transfere_out) > 0) && (
                      <div className="flex justify-between text-xs"><span className="text-green-700">Reçus : +{fmt(r.kg_transfere_in)} kg</span><span className="text-slate-500">Transférés : −{fmt(r.kg_transfere_out)} kg</span></div>
                    )}
                    {(Number(r.kg_vendu_bac) > 0 || Number(r.kg_perdu_bac) > 0 || Number(r.kg_retire_bac) > 0) && (
                      <div className="flex justify-between text-xs flex-wrap gap-x-2">
                        <span className="text-water-700">Vendus : {fmt(r.kg_vendu_bac)} kg</span>
                        <span className="text-red-600">Perdus : {fmt(r.kg_perdu_bac)} kg</span>
                        <span className="text-amber-600">Retirés : {fmt(r.kg_retire_bac)} kg</span>
                      </div>
                    )}
                    {contenu.length > 0 && <div className="text-xs text-slate-400">Dernier dépôt : {formatDateSafe(contenu[0]?.dernier_depot, 'd MMM')} — {fmt(contenu[0]?.dernier_depot_kg)} kg déposés</div>}
                  </div>
                </div>
              );
            })}
          </div>

          {bacsData?.par_type?.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-600">Résumé par type de poisson</h3></div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50"><tr>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Type</th>
                  <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Catégorie</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-500">Kg achetés</th>
                  <th className="px-4 py-2 text-right text-xs font-semibold text-slate-500">Prix/kg</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-50">
                  {bacsData.par_type.map((t, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-700 capitalize">{t.type_stock}</td>
                      <td className="px-4 py-2.5 text-slate-500">{t.poids_categorie || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">{fmt(t.total_achete)} kg</td>
                      <td className="px-4 py-2.5 text-right text-slate-500">{Math.round(t.dernier_prix || 0).toLocaleString('fr')} F</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Évolution + périodes graphiques (conservées) */}
          <details className="card p-4">
            <summary className="text-sm font-semibold text-slate-700 cursor-pointer">📈 Évolution de mon stock & périodes graphiques</summary>
            <div className="mt-4 space-y-4">
              {chart.length === 0 ? <p className="text-xs text-slate-400">Aucun point de graphique pour cette période.</p> : (
                <div className="overflow-x-auto">
                  <div className="flex items-end gap-1 min-w-max h-40 border-b border-l p-2">
                    {chart.map((x, i) => (
                      <div key={i} title={`${x.date}: ${fmt(x.reste_kg, 2)} kg`} className="w-5 bg-sky-500 rounded-t"
                        style={{ height: `${Math.max(3, Number(x.reste_kg || 0) / Math.max(...chart.map((z) => Number(z.reste_kg || 0)), 1) * 100)}%` }} />
                    ))}
                  </div>
                  <div className="flex gap-1 min-w-max text-[9px] text-slate-400">{chart.map((x, i) => <span className="w-5 text-center" key={i}>{String(x.date).slice(5)}</span>)}</div>
                </div>
              )}
              <div className="flex gap-2 items-center flex-wrap">
                <label className="text-sm"><input type="checkbox" checked={!!periods.periode_active} onChange={basculerPeriode} /> Afficher une période sélectionnée</label>
                <select className="input w-auto" value={periods.periode || ''} onChange={(e) => choisirPeriode(e.target.value)}>
                  <option value="">Choisir période</option>
                  {periods.periodes?.map((p) => <option key={p.id} value={p.id}>{String(p.date_debut).slice(0, 10)} → {p.date_fin ? String(p.date_fin).slice(0, 10) : 'en cours'} {p.commentaire || ''}</option>)}
                </select>
              </div>
              <form onSubmit={creerPeriode} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input required type="date" className="input" value={pf.date_debut} onChange={(e) => setPf({ ...pf, date_debut: e.target.value })} />
                <input type="date" className="input" value={pf.date_fin} onChange={(e) => setPf({ ...pf, date_fin: e.target.value })} />
                <input className="input" placeholder="Commentaire" value={pf.commentaire} onChange={(e) => setPf({ ...pf, commentaire: e.target.value })} />
                <input type="number" min="0" className="input" placeholder="Stock de départ kg" value={pf.stock_depart_kg} onChange={(e) => setPf({ ...pf, stock_depart_kg: e.target.value })} />
                <input type="number" min="0" className="input" placeholder="Caisse de départ" value={pf.caisse_depart} onChange={(e) => setPf({ ...pf, caisse_depart: e.target.value })} />
                <button className="btn-primary">Créer période</button>
              </form>
            </div>
          </details>
        </div>
      )}

      {/* ─── NOUVEAU DÉPÔT ─── */}
      {activeTab === 'depot' && (
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-1">📦 Enregistrer un nouveau dépôt</h2>
          <p className="text-xs text-slate-400 mb-4">Le stock est calculé à partir de la date du dépôt : vos ventes de ce jour-là et des jours suivants sont déduites automatiquement.</p>
          <form onSubmit={ajouterDepot} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                <select value={depotForm.type_stock} onChange={(e) => setDepotForm({ ...depotForm, type_stock: e.target.value })} className="input">{TYPES_POISSONS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie de poids</label>
                <select value={depotForm.poids_categorie} onChange={(e) => setDepotForm({ ...depotForm, poids_categorie: e.target.value })} className="input">
                  <option value="">— Sélectionner —</option>{CATEGORIES_POIDS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Bac n° (1 à 7)</label>
                <select value={depotForm.bac_numero} onChange={(e) => setDepotForm({ ...depotForm, bac_numero: e.target.value })} className="input">
                  <option value="">— Aucun bac —</option>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>Bac {n}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Quantité (kg) *</label>
                <input type="number" step="any" min="0.1" required value={depotForm.quantite_kg} onChange={(e) => setDepotForm({ ...depotForm, quantite_kg: e.target.value })} className="input" placeholder="Ex: 5" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Date du dépôt</label>
                <input type="date" value={depotForm.date_depot} onChange={(e) => setDepotForm({ ...depotForm, date_depot: e.target.value })} className="input" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Réduction (%) — optionnel</label>
                <input type="number" step="any" min="0" max="100" value={depotForm.reduction_pct} onChange={(e) => setDepotForm({ ...depotForm, reduction_pct: e.target.value })} className="input" placeholder="Ex: 5" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Note</label>
                <input type="text" value={depotForm.note} onChange={(e) => setDepotForm({ ...depotForm, note: e.target.value })} className="input" placeholder="Optionnel" />
              </div>
            </div>
            {depotForm.quantite_kg && (
              <div className="px-3 py-2.5 bg-ocean-50 rounded-lg text-sm text-ocean-700">
                Prix courant : <strong>{prixCourant(depotForm.type_stock, depotForm.poids_categorie).toLocaleString('fr')} FCFA/kg</strong>
                {Number(depotForm.reduction_pct) > 0 && <>{' · '}Réduction : <strong>−{Number(depotForm.reduction_pct)} %</strong>{' · '}Retiré : <strong>{(Math.round(parseFloat(depotForm.quantite_kg) * Number(depotForm.reduction_pct) / 100 * 1000) / 1000).toLocaleString('fr')} kg</strong>{' · '}Entre dans le stock : <strong>{(Math.round(parseFloat(depotForm.quantite_kg) * (1 - Number(depotForm.reduction_pct) / 100) * 1000) / 1000).toLocaleString('fr')} kg</strong></>}
                {' · '}Valeur estimée : <strong>{Math.round(parseFloat(depotForm.quantite_kg) * (1 - (Number(depotForm.reduction_pct) || 0) / 100) * prixCourant(depotForm.type_stock, depotForm.poids_categorie)).toLocaleString('fr')} FCFA</strong>
              </div>
            )}
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Enregistrement…' : '+ Enregistrer ce dépôt'}</button>
          </form>
        </div>
      )}

      {/* ─── HISTORIQUE ─── */}
      {activeTab === 'historique' && (
        <div className="card overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr>
              {['Date', 'Type', 'Catégorie', 'Bac', 'Kg', 'Valeur', 'Note', ''].map((h, i) => <th key={i} className={`px-3 py-2.5 text-xs font-semibold text-slate-500 ${['Bac'].includes(h) ? 'text-center' : ['Kg', 'Valeur'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-50">
              {depots.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 text-slate-600 text-xs">{formatDateSafe(d.date_depot)}</td>
                  <td className="px-3 py-2.5 font-medium text-slate-700 capitalize">{d.type_stock}</td>
                  <td className="px-3 py-2.5 text-slate-500 text-xs">{d.poids_categorie || '—'}</td>
                  <td className="px-3 py-2.5 text-center">{d.bac_numero ? <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${COULEURS_BAC[d.bac_numero - 1]}`}>B{d.bac_numero}</span> : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-medium">{fmt(d.quantite_kg)}{Number(d.reduction_pct) > 0 && <span title={`Dépôt de ${fmt(d.quantite_brute_kg)} kg avec ${Number(d.reduction_pct)} % de réduction`} className="ml-1 text-[10px] bg-amber-100 text-amber-700 px-1 rounded">−{Number(d.reduction_pct)}% sur {fmt(d.quantite_brute_kg)}</span>}{Number(d.reduction_pct) > 0 && <span className="block text-[10px] text-red-600 whitespace-nowrap">Retiré : {Number((parseFloat(d.quantite_brute_kg||0) - parseFloat(d.quantite_kg||0)).toFixed(2))} kg</span>}</td>
                  <td className="px-3 py-2.5 text-right text-water-700 text-xs font-semibold">{Math.round(d.valeur_totale || 0).toLocaleString('fr')} F</td>
                  <td className="px-3 py-2.5 text-slate-400 text-xs italic">{d.note || '—'}</td>
                  <td className="px-2 py-2.5"><button onClick={() => supprimerDepot(d.id)} className="text-slate-300 hover:text-red-500 transition text-xs">✕</button></td>
                </tr>
              ))}
              {depots.length === 0 && <tr><td colSpan={8} className="text-center py-8 text-slate-400 text-sm">Aucun dépôt.</td></tr>}
            </tbody>
          </table>
        </div></div>
      )}

      {/* ─── PRIX ─── */}
      {activeTab === 'prix' && (
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-1">Modifier le prix d'un type de stock</h2>
            <p className="text-xs text-slate-400 mb-4">⚠️ La modification n'affecte pas les dépôts passés. Ces prix restent privés.</p>
            <form onSubmit={modifierPrix} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                  <select value={prixForm.type_stock} onChange={(e) => setPrixForm({ ...prixForm, type_stock: e.target.value })} className="input">{TYPES_POISSONS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie</label>
                  <select value={prixForm.poids_categorie} onChange={(e) => setPrixForm({ ...prixForm, poids_categorie: e.target.value })} className="input">
                    <option value="">Toutes catégories</option>{CATEGORIES_POIDS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Nouveau prix (FCFA/kg) *</label>
                  <input type="number" min="1" required value={prixForm.nouveau_prix} onChange={(e) => setPrixForm({ ...prixForm, nouveau_prix: e.target.value })} className="input" placeholder="Ex: 3000" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Mise à jour…' : 'Mettre à jour le prix'}</button>
            </form>
          </div>
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-600">Prix actuellement en vigueur</h3></div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Type</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Catégorie</th>
                <th className="px-4 py-2 text-right text-xs font-semibold text-slate-500">Prix/kg</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Depuis</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {prix.length === 0
                  ? <tr><td colSpan={4} className="text-center py-6 text-slate-400 text-sm">Aucun prix configuré (2 500 F/kg par défaut).</td></tr>
                  : prix.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-700 capitalize">{p.type_stock}</td>
                      <td className="px-4 py-2.5 text-slate-500">{p.poids_categorie || 'Toutes'}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-water-700">{Math.round(p.prix_par_kg || 0).toLocaleString('fr')} FCFA</td>
                      <td className="px-4 py-2.5 text-slate-400 text-xs">{formatDateSafe(p.updated_at, 'd MMM yyyy')}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── RETRAIT ─── */}
      {activeTab === 'retrait' && (
        <div className="space-y-4">
          <form onSubmit={effectuerRetrait} className="card p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">📤 Retirer du stock</h2>
              <p className="text-sm text-slate-500 mt-1">Sélectionne le bac, indique la quantité à retirer et ajoute un commentaire facultatif.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-600">Bac concerné
                <select required value={retraitForm.bac_numero} onChange={(e) => setRetraitForm((f) => ({ ...f, bac_numero: e.target.value }))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => { const kg = Number(resumeBac[n]?.kg_disponible_bac || 0); return <option key={n} value={n}>Bac {n} · {kg.toFixed(2)} kg restants</option>; })}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Date du retrait
                <input required type="date" value={retraitForm.date_mouvement} onChange={(e) => setRetraitForm((f) => ({ ...f, date_mouvement: e.target.value }))} className="input mt-1" />
              </label>
              <label className="block text-xs font-medium text-slate-600">Quantité à retirer (kg)
                <input required type="number" min="0.01" step="0.01" value={retraitForm.quantite_kg} onChange={(e) => setRetraitForm((f) => ({ ...f, quantite_kg: e.target.value }))} className="input mt-1" placeholder="Ex. 5.00" />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-600">Commentaire (facultatif)
              <textarea maxLength={500} rows={3} value={retraitForm.commentaire} onChange={(e) => setRetraitForm((f) => ({ ...f, commentaire: e.target.value }))} className="input mt-1" placeholder="Motif du retrait…" />
            </label>
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-3">Si la quantité dépasse le stock du bac, il passera en négatif (affiché avec un signe −).</p>
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">{busy ? 'Enregistrement…' : 'Confirmer le retrait'}</button>
          </form>
          <div className="card p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Historique des retraits</h3>
            {retraits.length === 0 ? <p className="text-sm text-slate-400">Aucun retrait enregistré.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-500 border-b"><th className="py-2">Date</th><th>Bac</th><th>Quantité</th><th>Commentaire</th><th className="text-center">Action</th></tr></thead>
                <tbody>{retraits.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2">{formatDateSafe(r.date_mouvement)}</td><td>{r.bac_numero ? `Bac ${r.bac_numero}` : '—'}</td>
                    <td className="font-semibold">{fmt(r.quantite_kg, 2)} kg</td><td>{r.commentaire || '—'}</td>
                    <td className="text-center px-2"><button type="button" onClick={() => supprimerMouvement(r.id)} className="text-slate-300 hover:text-red-500 text-xs">✕</button></td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      )}

      {/* ─── TRANSFERT ─── */}
      {activeTab === 'transfert' && (
        <div className="space-y-4">
          <form onSubmit={effectuerTransfert} className="card p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">🔁 Transférer du stock d'un bac à un autre</h2>
              <p className="text-sm text-slate-500 mt-1">Choisis le bac à retirer, le bac qui reçoit, la date, la quantité et un commentaire facultatif.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-600">Bac à retirer
                <select required value={transfertForm.bac_source} onChange={(e) => setTransfertForm((f) => ({ ...f, bac_source: e.target.value, bac_destination: f.bac_destination === e.target.value ? '' : f.bac_destination }))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => { const kg = dispoBac(n); return <option key={n} value={n}>Bac {n} · {kg.toFixed(2)} kg disponibles</option>; })}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Bac de destination
                <select required value={transfertForm.bac_destination} onChange={(e) => setTransfertForm((f) => ({ ...f, bac_destination: e.target.value }))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n} disabled={String(n) === transfertForm.bac_source}>Bac {n} · {dispoBac(n).toFixed(2)} kg actuellement</option>)}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Date du transfert
                <input required type="date" value={transfertForm.date_transfert} onChange={(e) => setTransfertForm((f) => ({ ...f, date_transfert: e.target.value }))} className="input mt-1" />
              </label>
              <label className="block text-xs font-medium text-slate-600">Quantité à transférer (kg)
                <input required type="number" min="0.01" step="0.01" value={transfertForm.quantite_kg} onChange={(e) => setTransfertForm((f) => ({ ...f, quantite_kg: e.target.value }))} className="input mt-1" placeholder="Ex. 5.00" />
              </label>
            </div>
            {transfertForm.bac_source && transfertForm.bac_destination && Number(transfertForm.quantite_kg) > 0 && (
              <div className="px-3 py-2.5 bg-ocean-50 rounded-lg text-sm text-ocean-700">
                Bac {transfertForm.bac_source} : <strong>{dispoBac(transfertForm.bac_source).toFixed(2)}</strong> → <strong>{(dispoBac(transfertForm.bac_source) - Number(transfertForm.quantite_kg)).toFixed(2)} kg</strong>
                {' · '}Bac {transfertForm.bac_destination} : <strong>{dispoBac(transfertForm.bac_destination).toFixed(2)}</strong> → <strong>{(dispoBac(transfertForm.bac_destination) + Number(transfertForm.quantite_kg)).toFixed(2)} kg</strong>
              </div>
            )}
            <label className="block text-xs font-medium text-slate-600">Commentaire (facultatif)
              <textarea maxLength={500} rows={3} value={transfertForm.commentaire} onChange={(e) => setTransfertForm((f) => ({ ...f, commentaire: e.target.value }))} className="input mt-1" placeholder="Motif du transfert…" />
            </label>
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-3">Votre stock total ne change pas : seule la répartition entre vos bacs est modifiée. Si la quantité dépasse le stock du bac à retirer, ce bac passera en négatif.</p>
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">{busy ? 'Enregistrement…' : 'Confirmer le transfert'}</button>
          </form>
          <div className="card p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Historique des transferts</h3>
            {transferts.length === 0 ? <p className="text-sm text-slate-400">Aucun transfert enregistré.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-500 border-b"><th className="py-2">Date</th><th>Transfert</th><th>Quantité</th><th>Commentaire</th><th className="text-center">Action</th></tr></thead>
                <tbody>{transferts.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="py-2 whitespace-nowrap">{formatDateSafe(t.date_transfert)}</td>
                    <td className="whitespace-nowrap">Bac {t.bac_source} → Bac {t.bac_destination}</td>
                    <td className="font-semibold whitespace-nowrap">{fmt(t.quantite_kg, 2)} kg</td>
                    <td>{t.commentaire || '—'}</td>
                    <td className="text-center px-2"><button type="button" onClick={() => annulerTransfert(t)} title="Annuler ce transfert" className="text-slate-300 hover:text-red-500 text-xs">✕</button></td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      )}

      {/* ─── PERTES ─── */}
      {activeTab === 'pertes' && (
        <div className="space-y-4">
          <div className="card p-5 border-l-4 border-red-400">
            <h2 className="text-sm font-semibold text-slate-700 mb-1">⚠️ Déclarer une perte de stock</h2>
            <p className="text-xs text-slate-400 mb-4">Kg perdus suite à une perte de poids naturelle ou à la mort d'un poisson dans un bac.</p>
            <form onSubmit={declarerPerte} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de perte *</label>
                  <div className="flex gap-2">
                    {[{ val: 'perte_poids', label: '⚖️ Perte de poids', desc: 'Poids perdu naturellement' }, { val: 'mort', label: '💀 Mort', desc: 'Poisson mort dans le bac' }].map((opt) => (
                      <button key={opt.val} type="button" onClick={() => setPerteForm({ ...perteForm, sous_type: opt.val })}
                        className={`flex-1 p-3 rounded-xl border-2 text-left transition ${perteForm.sous_type === opt.val ? 'border-red-500 bg-red-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                        <p className={`text-sm font-semibold ${perteForm.sous_type === opt.val ? 'text-red-700' : 'text-slate-700'}`}>{opt.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                  <select value={perteForm.type_stock} onChange={(e) => setPerteForm({ ...perteForm, type_stock: e.target.value })} className="input">{TYPES_POISSONS.map((t) => <option key={t} value={t}>{t}</option>)}</select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie de poids</label>
                  <select value={perteForm.poids_categorie} onChange={(e) => setPerteForm({ ...perteForm, poids_categorie: e.target.value })} className="input">
                    <option value="">— Sélectionner —</option>{CATEGORIES_POIDS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Bac concerné</label>
                  <select value={perteForm.bac_numero} onChange={(e) => setPerteForm({ ...perteForm, bac_numero: e.target.value })} className="input">
                    <option value="">— Aucun bac —</option>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>Bac {n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Kg perdus *</label>
                  <input type="number" step="any" min="0.01" required value={perteForm.quantite_kg} onChange={(e) => setPerteForm({ ...perteForm, quantite_kg: e.target.value })} className="input" placeholder="Ex: 2.5" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Date de la perte *</label>
                  <input type="date" required value={perteForm.date_mouvement} onChange={(e) => setPerteForm({ ...perteForm, date_mouvement: e.target.value })} className="input" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Commentaire</label>
                  <input type="text" value={perteForm.commentaire} onChange={(e) => setPerteForm({ ...perteForm, commentaire: e.target.value })} className="input" placeholder="Ex: 3 silures morts cette nuit dans le bac 2…" />
                </div>
              </div>
              <button type="submit" disabled={busy} className="btn-danger">{busy ? 'Enregistrement…' : '⚠️ Déclarer cette perte'}</button>
            </form>
          </div>
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100"><h3 className="text-sm font-semibold text-slate-600">Historique des pertes</h3></div>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Date</th>
                <th className="px-3 py-2 text-center text-xs font-semibold text-slate-500">Bac</th>
                <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Kg perdus</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Note</th>
                <th className="px-2 py-2"></th>
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {pertes.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-500 text-xs">{formatDateSafe(p.date_mouvement)}</td>
                    <td className="px-3 py-2 text-center">{p.bac_numero ? <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${COULEURS_BAC[p.bac_numero - 1]}`}>B{p.bac_numero}</span> : '—'}</td>
                    <td className="px-3 py-2 text-right font-bold text-red-600">{fmt(p.quantite_kg)} kg</td>
                    <td className="px-3 py-2 text-slate-400 text-xs italic">{p.commentaire || '—'}</td>
                    <td className="px-2 py-2"><button onClick={() => supprimerMouvement(p.id)} className="text-slate-300 hover:text-red-500 text-xs">✕</button></td>
                  </tr>
                ))}
                {pertes.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-slate-400 text-sm">Aucune perte déclarée.</td></tr>}
              </tbody>
            </table></div>
          </div>
        </div>
      )}
    </div>
  );
}
