import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { formatSafeDate } from '../../lib/date';
import { fr } from 'date-fns/locale';
import api from '../../lib/api';
import { useToast, ToastDisplay } from '../../components/ui/Toast';

const formatDateSafe = (val, motif = 'd MMM yy') => {
  if (!val) return '—';
  try {
    const dateOnly = String(val).split('T')[0];
    const d = new Date(dateOnly + 'T12:00:00');
    if (isNaN(d.getTime())) return '—';
    return format(d, motif, { locale: fr });
  } catch { return '—'; }
};

const TYPES_POISSONS    = ['silure', 'tilapia', 'carpe', 'autre'];
const CATEGORIES_POIDS  = ['alevins', '200g', '400g', '500g', '600g', '800g', '1kg+'];
const COULEURS_BAC      = ['bg-blue-100 text-blue-700','bg-green-100 text-green-700','bg-purple-100 text-purple-700','bg-amber-100 text-amber-700','bg-red-100 text-red-700','bg-teal-100 text-teal-700','bg-indigo-100 text-indigo-700'];

export default function AdminStocks() {
  const { toast, show } = useToast();
  const [activeTab, setActiveTab]   = useState('bacs');
  const [bacsData, setBacsData]     = useState(null);
  const [depots, setDepots]         = useState([]);
  const [prix, setPrix]             = useState([]);
  const [loading, setLoading]       = useState(true);

  const [depotForm, setDepotForm]   = useState({ quantite_kg:'', type_stock:'silure', poids_categorie:'', bac_numero:'', date_depot:'', note:'', reduction_pct:'' });
  const [depotLoading, setDepotLoading] = useState(false);

  const [prixForm, setPrixForm]     = useState({ type_stock:'silure', poids_categorie:'', nouveau_prix:'' });
  const [prixLoading, setPrixLoading]   = useState(false);

  // ── Pertes ──────────────────────────────────────────────────
  const [perteForm, setPerteForm]   = useState({ type_perte:'perte_poids', type_stock:'silure', poids_categorie:'', bac_numero:'', kg_perdus:'', commentaire:'', date_perte: new Date().toISOString().split('T')[0] });
  const [perteLoading, setPerteLoading] = useState(false);
  const [pertes, setPertes]         = useState([]);
  const [pertesLoading, setPertesLoading] = useState(false);

  // ── Retraits physiques ─────────────────────────────────────
  const [retraitForm, setRetraitForm] = useState({ bac_numero:'', quantite_kg:'', date_retrait:new Date().toISOString().split('T')[0], commentaire:'' });
  const [retraitLoading, setRetraitLoading] = useState(false);
  const [retraits, setRetraits] = useState([]);
  const [retraitsLoading, setRetraitsLoading] = useState(false);
  const [retraitSuppressionId, setRetraitSuppressionId] = useState(null);
  const [voirTout, setVoirTout] = useState(false);
  const jourIso = () => new Date().toISOString().split('T')[0];
  const [transfertForm, setTransfertForm] = useState({ bac_source:'', bac_destination:'', quantite_kg:'', date_transfert: jourIso(), commentaire:'' });
  const [transfertLoading, setTransfertLoading] = useState(false);
  const [transferts, setTransferts] = useState([]);
  const [transfertsLoading, setTransfertsLoading] = useState(false);
  const [transfertSuppressionId, setTransfertSuppressionId] = useState(null);

  const charger = async () => {
    try {
      const [bacsRes, depotsRes, prixRes] = await Promise.all([
        api.get('/stocks/bacs').catch(() => ({ data: { bacs: [], par_type: [], totaux: {} } })),
        api.get('/stocks').catch(()        => ({ data: [] })),
        api.get('/stocks/prix').catch(()   => ({ data: [] })),
      ]);
      setBacsData(bacsRes.data   || { bacs: [], par_type: [], totaux: {} });
      setDepots(Array.isArray(depotsRes.data) ? depotsRes.data : []);
      setPrix(Array.isArray(prixRes.data)     ? prixRes.data   : []);
    } catch (err) {
      console.error('Erreur chargement stocks:', err);
      setBacsData({ bacs: [], par_type: [], totaux: {} });
      setDepots([]); setPrix([]);
    } finally { setLoading(false); }
  };

  const dispoBac = (n) => Number((bacsData?.bacs_resume || []).find(b => Number(b.bac_numero) === Number(n))?.kg_disponible_bac ?? 0);
  const chargerTransferts = () => {
    setTransfertsLoading(true);
    return api.get('/stocks/transferts').then(r => setTransferts(Array.isArray(r.data) ? r.data : []))
      .catch(e => show(e.response?.data?.message || 'Impossible de charger les transferts', 'error'))
      .finally(() => setTransfertsLoading(false));
  };
  const effectuerTransfert = async (e) => {
    e.preventDefault();
    const kg = Number(transfertForm.quantite_kg);
    if (!transfertForm.bac_source || !transfertForm.bac_destination) { show('Choisis le bac à retirer et le bac de destination.', 'error'); return; }
    if (transfertForm.bac_source === transfertForm.bac_destination) { show('Les deux bacs doivent être différents.', 'error'); return; }
    if (!Number.isFinite(kg) || kg <= 0) { show('La quantité doit être supérieure à 0 kg.', 'error'); return; }
    setTransfertLoading(true);
    try {
      const r = await api.post('/stocks/transferts', { ...transfertForm, quantite_kg: kg });
      show(r.data?.message || 'Transfert enregistré ✓', 'success');
      setTransfertForm({ bac_source:'', bac_destination:'', quantite_kg:'', date_transfert: jourIso(), commentaire:'' });
      await Promise.all([charger(), chargerTransferts()]);
    } catch (err) {
      show(err.response?.data?.message || 'Erreur lors du transfert.', 'error');
    } finally { setTransfertLoading(false); }
  };
  const supprimerTransfert = async (t) => {
    if (!t?.id || transfertSuppressionId) return;
    if (!window.confirm(`Annuler ce transfert de ${Number(t.quantite_kg).toFixed(2)} kg (Bac ${t.bac_source} → Bac ${t.bac_destination}) ?\n\nLe stock reviendra dans le bac d'origine.`)) return;
    setTransfertSuppressionId(t.id);
    try {
      const r = await api.delete(`/stocks/transferts/${t.id}`);
      show(r.data?.message || 'Transfert annulé', 'success');
      await Promise.all([charger(), chargerTransferts()]);
    } catch (err) {
      show(err.response?.data?.message || 'Impossible d’annuler ce transfert.', 'error');
    } finally { setTransfertSuppressionId(null); }
  };

  const effectuerRetrait = async (e) => {
    e.preventDefault();
    const quantite = Number(retraitForm.quantite_kg);
    if (!retraitForm.bac_numero || !Number.isFinite(quantite) || quantite <= 0) {
      show('Choisis un bac et indique une quantité valide.', 'error'); return;
    }
    // Aucun blocage : si la quantité dépasse le stock du bac, il passera simplement en négatif.
    setRetraitLoading(true);
    try {
      const r = await api.post('/stocks/retraits', { ...retraitForm, quantite_kg: quantite });
      show(r.data?.message || 'Retrait enregistré.', 'success');
      setRetraitForm({ bac_numero:'', quantite_kg:'', date_retrait:new Date().toISOString().split('T')[0], commentaire:'' });
      const [hist, bacs] = await Promise.all([api.get('/stocks/retraits'), api.get('/stocks/bacs')]);
      setRetraits(Array.isArray(hist.data) ? hist.data : []);
      setBacsData(bacs.data || { bacs:[], par_type:[], totaux:{} });
    } catch (err) {
      show(err.response?.data?.message || 'Erreur lors du retrait de stock.', 'error');
    } finally { setRetraitLoading(false); }
  };

  const supprimerRetrait = async (retrait) => {
    const id = retrait?.id;
    if (!id) return;
    const kg = Number(retrait.quantite_kg || 0).toFixed(2);
    if (!window.confirm(`Supprimer ce retrait de ${kg} kg du Bac ${retrait.bac_numero} ?\n\nLa quantité sera réintégrée au stock disponible.`)) return;
    setRetraitSuppressionId(id);
    try {
      const result = await api.delete(`/stocks/retraits/${id}`);
      show(result.data?.message || 'Retrait supprimé. Le stock disponible a été recalculé.', 'success');
      const [hist, bacs] = await Promise.all([api.get('/stocks/retraits'), api.get('/stocks/bacs')]);
      setRetraits(Array.isArray(hist.data) ? hist.data : []);
      setBacsData(bacs.data || { bacs: [], par_type: [], totaux: {} });
    } catch (err) {
      show(err.response?.data?.message || 'Impossible de supprimer ce retrait.', 'error');
    } finally {
      setRetraitSuppressionId(null);
    }
  };

  const chargerPertes = async () => {
    setPertesLoading(true);
    try {
      const r = await api.get('/pertes');
      setPertes(Array.isArray(r.data) ? r.data : []);
    } catch { setPertes([]); }
    finally { setPertesLoading(false); }
  };

  useEffect(() => { charger(); }, []);

  useEffect(() => { if (activeTab === 'transfert') chargerTransferts(); }, [activeTab]);
  // Charger les pertes uniquement quand l'onglet est actif
  useEffect(() => { if (activeTab === 'pertes') chargerPertes(); }, [activeTab]);
  useEffect(() => {
    if (activeTab !== 'retrait') return;
    setRetraitsLoading(true);
    api.get('/stocks/retraits').then(r => setRetraits(Array.isArray(r.data) ? r.data : []))
      .catch(e => show(e.response?.data?.message || 'Impossible de charger les retraits', 'error'))
      .finally(() => setRetraitsLoading(false));
  }, [activeTab]);

  const ajouterDepot = async (e) => {
    e.preventDefault(); setDepotLoading(true);
    try {
      await api.post('/stocks', depotForm);
      setDepotForm({ quantite_kg:'', type_stock:'silure', poids_categorie:'', bac_numero:'', date_depot:'', note:'', reduction_pct:'' });
      await charger(); show('Dépôt enregistré ✓', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
    finally { setDepotLoading(false); }
  };

  const modifierPrix = async (e) => {
    e.preventDefault(); setPrixLoading(true);
    try {
      const res = await api.post('/stocks/prix', prixForm);
      await charger();
      setPrixForm({ type_stock:'silure', poids_categorie:'', nouveau_prix:'' });
      show(res.data.message, 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
    finally { setPrixLoading(false); }
  };

  const supprimerDepot = async (id) => {
    if (!confirm('Supprimer ce dépôt ?')) return;
    try { await api.delete(`/stocks/${id}`); await charger(); show('Dépôt supprimé', 'success'); }
    catch { show('Erreur', 'error'); }
  };

  const declarerPerte = async (e) => {
    e.preventDefault(); setPerteLoading(true);
    try {
      const res = await api.post('/pertes', perteForm);
      setPerteForm({ type_perte:'perte_poids', type_stock:'silure', poids_categorie:'', bac_numero:'', kg_perdus:'', commentaire:'', date_perte: new Date().toISOString().split('T')[0] });
      await chargerPertes();
      show(res.data.message, 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
    finally { setPerteLoading(false); }
  };

  const supprimerPerte = async (id) => {
    if (!confirm('Supprimer cette perte ?')) return;
    try { await api.delete(`/pertes/${id}`); await chargerPertes(); show('Perte supprimée', 'success'); }
    catch { show('Erreur', 'error'); }
  };

  const totaux = bacsData?.totaux || {};
  const prixCourant = (type, cat) => {
    const p = prix.find(p => p.type_stock === type && p.poids_categorie === (cat || null));
    return p?.prix_par_kg || 2500;
  };

  // Résumé fiable des 7 bacs (même calcul que le total global)
  const resumeBac = {};
  (bacsData?.bacs_resume || []).forEach(b => { resumeBac[Number(b.bac_numero)] = b; });
  const ecartKg = Number(totaux.ecart_non_affecte_kg || 0);

  const bacsParNum = {};
  (bacsData?.bacs || []).forEach(b => {
    if (!bacsParNum[b.bac_numero]) bacsParNum[b.bac_numero] = [];
    bacsParNum[b.bac_numero].push(b);
  });

  if (loading) return (
    <div className="flex justify-center py-20">
      <div className="w-8 h-8 border-4 border-ocean-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="max-w-4xl space-y-5">
      <ToastDisplay toast={toast} />

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Stocks & Bacs</h1>
          <p className="text-sm text-slate-500">Gestion des 7 bacs de stockage</p>
        </div>
        <button type="button" onClick={() => setVoirTout(v => !v)} aria-pressed={voirTout}
          className="shrink-0 rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          {voirTout ? '🙈 Masquer' : '👁️ Voir tout'}
        </button>
      </div>

      {/* Totaux : visibles uniquement après un clic sur « Voir tout » (jamais conservés après actualisation) */}
      {voirTout && <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label:'Kg achetés total', value:`${parseFloat(totaux.total_kg_achete||0).toFixed(1)} kg`, cls:'text-ocean-700 bg-ocean-50' },
          { label:'Kg vendus total',  value:`${parseFloat(totaux.total_kg_vendu||0).toFixed(1)} kg`,  cls:'text-water-700 bg-water-50' },
          { label:'Kg perdus total',  value:`${parseFloat(totaux.total_kg_perdu||0).toFixed(1)} kg`,  cls:'text-red-700 bg-red-50' },
          { label:'Kg retirés total', value:`${parseFloat(totaux.total_kg_retire||0).toFixed(1)} kg`, cls:'text-amber-700 bg-amber-50' },
          { label: 'Kg déduits (pourcentage)', value: `${(depots.reduce((a, d) => a + (Number(d.reduction_pct) > 0 ? Number(d.quantite_brute_kg || 0) - Number(d.quantite_kg || 0) : 0), 0)).toFixed(1)} kg`, cls: 'text-orange-700 bg-orange-50' },
          { label:'Kg en stock',      value:`${parseFloat(totaux.reste_kg||0).toFixed(1)} kg`,        cls: parseFloat(totaux.reste_kg||0)<20?'text-red-700 bg-red-50':'text-green-700 bg-green-50' },
          { label:'Valeur totale achat', value:`${parseInt(totaux.valeur_totale_achat||0).toLocaleString('fr')} F`, cls:'text-slate-700 bg-slate-50' },
        ].map(s => (
          <div key={s.label} className={`stat-card ${s.cls}`}>
            <p className="text-xs opacity-70 mb-1">{s.label}</p>
            <p className="text-xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>}

      {/* Tabs */}
      <div className="flex rounded-xl border border-slate-200 overflow-hidden bg-white flex-wrap">
        {[
          { id:'bacs',       label:'🐟 Vue par bacs' },
          { id:'depot',      label:'📦 Nouveau dépôt' },
          { id:'historique', label:'📋 Historique' },
          { id:'retrait',    label:'📤 Retrait stock' },
          { id:'transfert',  label:'🔁 Transfert' },
          { id:'pertes',     label:'⚠️ Pertes' },
          { id:'prix',       label:'💰 Prix' },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2.5 text-xs font-medium transition min-w-[80px] ${activeTab === tab.id ? 'bg-ocean-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── VUE BACS ─── */}
      {activeTab === 'bacs' && (
        <div>
          {voirTout && Math.abs(ecartKg) >= 0.05 && (
            <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs p-3">
              ⚠️ Somme des bacs : <strong>{Number(totaux.somme_bacs_kg || 0).toFixed(1)} kg</strong> — Stock global : <strong>{Number(totaux.reste_kg || 0).toFixed(1)} kg</strong>.
              Écart de <strong>{ecartKg.toFixed(1)} kg</strong> :
              <ul className="mt-1 space-y-0.5">
                {Number(totaux.depose_sans_bac_kg || 0) !== 0 && <li>• Dépôts sans bac : +{Number(totaux.depose_sans_bac_kg).toFixed(1)} kg</li>}
                {Number(totaux.perdu_sans_bac_kg || 0) !== 0 && <li>• Pertes sans bac : −{Number(totaux.perdu_sans_bac_kg).toFixed(1)} kg</li>}
                {Math.abs(Number(totaux.vente_non_imputee_kg || 0)) >= 0.05 && <li>• Ventes non imputées à un bac : −{Number(totaux.vente_non_imputee_kg).toFixed(1)} kg</li>}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3,4,5,6,7].map(numBac => {
              const contenu = bacsParNum[numBac] || [];
              const kgRestantBac = Number(resumeBac[numBac]?.kg_disponible_bac ?? contenu[0]?.kg_disponible_bac ?? 0);
              const kgPerduBac = Number(resumeBac[numBac]?.kg_perdu_bac || 0);
              const kgRetireBac = Number(resumeBac[numBac]?.kg_retire_bac || 0);
              const cls = COULEURS_BAC[numBac-1];
              return (
                <div key={numBac} className="card overflow-hidden">
                  <div className={`px-4 py-2.5 flex items-center justify-between ${cls}`}>
                    <span className="font-bold text-sm">Bac {numBac}</span>
                    <span className={`text-right text-xs font-medium ${kgRestantBac < -0.0001 ? 'text-red-600' : ''}`}>{kgRestantBac.toFixed(1)} kg restants<br/><strong>{Math.round(kgRestantBac * 2500).toLocaleString('fr-FR')} FCFA</strong></span>
                  </div>
                  <div className="p-3 space-y-2 min-h-[60px]">
                    {contenu.length === 0
                      ? (kgRestantBac > 0.0001
                        ? <p className="text-xs text-slate-500 italic text-center py-2">Stock reçu par transfert</p>
                        : <p className="text-xs text-slate-400 italic text-center py-2">Bac vide</p>)
                      : contenu.map((b, i) => (
                        <div key={i} className="flex justify-between items-center text-xs">
                          <div>
                            <span className="font-medium text-slate-700">{b.type_stock}</span>
                            {b.poids_categorie && <span className="text-slate-400 ml-1">· {b.poids_categorie}</span>}
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-slate-700">{parseFloat(b.kg_total).toFixed(1)} kg</span>
                            <p className="text-slate-400">{parseInt(b.dernier_prix||0).toLocaleString('fr')} F/kg</p>
                          </div>
                        </div>
                      ))
                    }
                  </div>
                  <div className="px-3 pb-3 pt-2 border-t border-slate-100 space-y-1">
                    <div className="flex justify-between text-xs"><span className="text-slate-500">Valeur restante</span><strong className="text-green-700">{Math.round(kgRestantBac * 2500).toLocaleString('fr-FR')} FCFA</strong></div>
                    {(Number(resumeBac[numBac]?.kg_transfere_in) > 0 || Number(resumeBac[numBac]?.kg_transfere_out) > 0) && <div className="flex justify-between text-xs"><span className="text-green-700">Reçus : +{Number(resumeBac[numBac]?.kg_transfere_in || 0).toFixed(1)} kg</span><span className="text-slate-500">Transférés : −{Number(resumeBac[numBac]?.kg_transfere_out || 0).toFixed(1)} kg</span></div>}
                    {(kgPerduBac > 0 || kgRetireBac > 0) && <div className="flex justify-between text-xs"><span className="text-red-600">Perdus : {kgPerduBac.toFixed(1)} kg</span><span className="text-amber-600">Retirés : {kgRetireBac.toFixed(1)} kg</span></div>}
                    {contenu.length > 0 && <div className="text-xs text-slate-400">Dernier dépôt : {formatDateSafe(contenu[0]?.dernier_depot, 'd MMM')} — {Number(contenu[0]?.dernier_depot_kg || 0).toFixed(1)} kg déposés</div>}
                  </div>
                </div>
              );
            })}
          </div>

          {bacsData?.par_type?.length > 0 && (
            <div className="card overflow-hidden mt-4">
              <div className="px-5 py-3 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-600">Résumé par type de poisson</h3>
              </div>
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
                      <td className="px-4 py-2.5 text-right font-semibold">{parseFloat(t.total_achete||0).toFixed(1)} kg</td>
                      <td className="px-4 py-2.5 text-right text-slate-500">{parseInt(t.dernier_prix||0).toLocaleString('fr')} F</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── NOUVEAU DÉPÔT ─── */}
      {activeTab === 'depot' && (
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-700 mb-4">📦 Enregistrer un nouveau dépôt</h2>
          <form onSubmit={ajouterDepot} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                <select value={depotForm.type_stock} onChange={e => setDepotForm({...depotForm, type_stock: e.target.value})} className="input">
                  {TYPES_POISSONS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie de poids</label>
                <select value={depotForm.poids_categorie} onChange={e => setDepotForm({...depotForm, poids_categorie: e.target.value})} className="input">
                  <option value="">— Sélectionner —</option>
                  {CATEGORIES_POIDS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Bac n° (1 à 7)</label>
                <select value={depotForm.bac_numero} onChange={e => setDepotForm({...depotForm, bac_numero: e.target.value})} className="input">
                  <option value="">— Aucun bac —</option>
                  {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>Bac {n}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Quantité (kg) *</label>
                <input type="number" step="any" min="0.1" required value={depotForm.quantite_kg}
                  onChange={e => setDepotForm({...depotForm, quantite_kg: e.target.value})} className="input" placeholder="Ex: 150" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Date du dépôt</label>
                <input type="date" value={depotForm.date_depot}
                  onChange={e => setDepotForm({...depotForm, date_depot: e.target.value})} className="input" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Réduction (%) — optionnel</label>
                <input type="number" step="any" min="0" max="100" value={depotForm.reduction_pct}
                  onChange={e => setDepotForm({...depotForm, reduction_pct: e.target.value})} className="input" placeholder="Ex: 5" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Note</label>
                <input type="text" value={depotForm.note} onChange={e => setDepotForm({...depotForm, note: e.target.value})} className="input" placeholder="Optionnel" />
              </div>
            </div>
            {depotForm.quantite_kg && depotForm.type_stock && (
              <div className="px-3 py-2.5 bg-ocean-50 rounded-lg text-sm text-ocean-700">
                Prix courant : <strong>{prixCourant(depotForm.type_stock, depotForm.poids_categorie).toLocaleString('fr')} FCFA/kg</strong>
                {Number(depotForm.reduction_pct) > 0 && <>{' · '}Réduction : <strong>−{Number(depotForm.reduction_pct)} %</strong>{' · '}Retiré : <strong>{(Math.round(parseFloat(depotForm.quantite_kg) * Number(depotForm.reduction_pct) / 100 * 1000) / 1000).toLocaleString('fr')} kg</strong>{' · '}Entre dans le stock : <strong>{(Math.round(parseFloat(depotForm.quantite_kg) * (1 - Number(depotForm.reduction_pct) / 100) * 1000) / 1000).toLocaleString('fr')} kg</strong></>}
                {' · '}Valeur estimée : <strong>{Math.round(parseFloat(depotForm.quantite_kg) * (1 - (Number(depotForm.reduction_pct) || 0) / 100) * prixCourant(depotForm.type_stock, depotForm.poids_categorie)).toLocaleString('fr')} FCFA</strong>
              </div>
            )}
            <button type="submit" disabled={depotLoading} className="btn-primary">
              {depotLoading ? 'Enregistrement…' : '+ Enregistrer ce dépôt'}
            </button>
          </form>
        </div>
      )}

      {/* ─── HISTORIQUE ─── */}
      {activeTab === 'historique' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500">Date</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500">Type</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500">Catégorie</th>
                <th className="px-3 py-2.5 text-center text-xs font-semibold text-slate-500">Bac</th>
                <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-500">Kg</th>
                <th className="px-3 py-2.5 text-right text-xs font-semibold text-slate-500">Valeur</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-slate-500">Note</th>
                <th className="px-2 py-2.5"></th>
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {depots.map(d => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-slate-600 text-xs">{formatDateSafe(d.date_depot)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700 capitalize">{d.type_stock}</td>
                    <td className="px-3 py-2.5 text-slate-500 text-xs">{d.poids_categorie || '—'}</td>
                    <td className="px-3 py-2.5 text-center">
                      {d.bac_numero ? <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${COULEURS_BAC[d.bac_numero-1]}`}>B{d.bac_numero}</span> : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium">{parseFloat(d.quantite_kg).toFixed(1)}{Number(d.reduction_pct) > 0 && <span title={`Dépôt de ${parseFloat(d.quantite_brute_kg||0).toFixed(1)} kg avec ${Number(d.reduction_pct)} % de réduction`} className="ml-1 text-[10px] bg-amber-100 text-amber-700 px-1 rounded">−{Number(d.reduction_pct)}% sur {parseFloat(d.quantite_brute_kg||0).toFixed(1)}</span>}{Number(d.reduction_pct) > 0 && <span className="block text-[10px] text-red-600 whitespace-nowrap">Retiré : {Number((parseFloat(d.quantite_brute_kg||0) - parseFloat(d.quantite_kg||0)).toFixed(2))} kg</span>}</td>
                    <td className="px-3 py-2.5 text-right text-water-700 text-xs font-semibold">{parseInt(d.valeur_totale||0).toLocaleString('fr')} F</td>
                    <td className="px-3 py-2.5 text-slate-400 text-xs italic">{d.note || '—'}</td>
                    <td className="px-2 py-2.5">
                      <button onClick={() => supprimerDepot(d.id)} className="text-slate-300 hover:text-red-500 transition text-xs">✕</button>
                    </td>
                  </tr>
                ))}
                {depots.length === 0 && <tr><td colSpan={8} className="text-center py-8 text-slate-400 text-sm">Aucun dépôt.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── PRIX ─── */}
      {activeTab === 'prix' && (
        <div className="space-y-4" key="tab-prix">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-1">Modifier le prix d'un type de stock</h2>
            <p className="text-xs text-slate-400 mb-4">⚠️ La modification n'affecte pas les dépôts passés.</p>
            <form onSubmit={modifierPrix} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                  <select value={prixForm.type_stock} onChange={e => setPrixForm({...prixForm, type_stock: e.target.value})} className="input">
                    {TYPES_POISSONS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie</label>
                  <select value={prixForm.poids_categorie} onChange={e => setPrixForm({...prixForm, poids_categorie: e.target.value})} className="input">
                    <option value="">Toutes catégories</option>
                    {CATEGORIES_POIDS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Nouveau prix (FCFA/kg) *</label>
                  <input type="number" min="1" required value={prixForm.nouveau_prix}
                    onChange={e => setPrixForm({...prixForm, nouveau_prix: e.target.value})} className="input" placeholder="Ex: 3000" />
                </div>
              </div>
              <button type="submit" disabled={prixLoading} className="btn-primary">
                {prixLoading ? 'Mise à jour…' : 'Mettre à jour le prix'}
              </button>
            </form>
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-600">Prix actuellement en vigueur</h3>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50"><tr>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Type</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Catégorie</th>
                <th className="px-4 py-2 text-right text-xs font-semibold text-slate-500">Prix/kg</th>
                <th className="px-4 py-2 text-left text-xs font-semibold text-slate-500">Depuis</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-50">
                {(!prix || prix.length === 0)
                  ? <tr><td colSpan={4} className="text-center py-6 text-slate-400 text-sm">Aucun prix configuré.</td></tr>
                  : prix.map(p => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-700 capitalize">{p?.type_stock || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500">{p?.poids_categorie || 'Toutes'}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-water-700">{parseInt(p?.prix_par_kg||0).toLocaleString('fr')} FCFA</td>
                      <td className="px-4 py-2.5 text-slate-400 text-xs">{formatDateSafe(p?.date_debut, 'd MMM yyyy')}</td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── PERTES ─── */}
      {activeTab === 'retrait' && (
        <div className="space-y-4">
          <form onSubmit={effectuerRetrait} className="card p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">📤 Retirer du stock</h2>
              <p className="text-sm text-slate-500 mt-1">Sélectionne le bac, indique la quantité à retirer et ajoute un commentaire facultatif.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-600">Bac concerné
                <select required value={retraitForm.bac_numero} onChange={e=>setRetraitForm(f=>({...f,bac_numero:e.target.value}))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1,2,3,4,5,6,7].map(n => {
                    const kg = dispoBac(n);
                    return <option key={n} value={n}>Bac {n} · {kg.toFixed(2)} kg restants</option>;
                  })}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Date du retrait
                <input required type="date" value={retraitForm.date_retrait} onChange={e=>setRetraitForm(f=>({...f,date_retrait:e.target.value}))} className="input mt-1" />
              </label>
              <label className="block text-xs font-medium text-slate-600">Quantité à retirer (kg)
                <input required type="number" min="0.01" step="0.01"
                  value={retraitForm.quantite_kg} onChange={e=>setRetraitForm(f=>({...f,quantite_kg:e.target.value}))} className="input mt-1" placeholder="Ex. 5.00" />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-600">Commentaire (facultatif)
              <textarea maxLength={500} rows={3} value={retraitForm.commentaire} onChange={e=>setRetraitForm(f=>({...f,commentaire:e.target.value}))} className="input mt-1" placeholder="Motif du retrait…" />
            </label>
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-3">Si la quantité dépasse le stock du bac, il passera en négatif (le montant s'affichera avec un signe −).</p>
            <button type="submit" disabled={retraitLoading} className="btn-primary w-full disabled:opacity-50">{retraitLoading ? 'Enregistrement…' : 'Confirmer le retrait'}</button>
          </form>
          <div className="card p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Historique des retraits</h3>
            {retraitsLoading ? <p className="text-sm text-slate-400">Chargement…</p> :
              retraits.length === 0 ? <p className="text-sm text-slate-400">Aucun retrait enregistré.</p> :
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-500 border-b"><th className="py-2">Date</th><th>Bac</th><th>Quantité</th><th>Commentaire</th><th>Effectué par</th><th className="text-center">Action</th></tr></thead>
                <tbody>{retraits.map(r=><tr key={r.id} className="border-b last:border-0">
                  <td className="py-2">{formatDateSafe(r.date_retrait || r.created_at,'d MMM yy')}</td><td>Bac {r.bac_numero}</td>
                  <td className="font-semibold">{Number(r.quantite_kg).toFixed(2)} kg</td><td>{r.commentaire || '—'}</td><td>{r.retire_par_nom || '—'}</td>
                  <td className="text-center px-2"><button type="button" onClick={() => supprimerRetrait(r)} disabled={retraitSuppressionId === r.id} title="Supprimer ce retrait" aria-label={`Supprimer le retrait ${r.id}`} className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:text-white hover:bg-red-600 disabled:opacity-50 transition" >{retraitSuppressionId === r.id ? <span className="text-xs">…</span> : <span className="text-lg font-bold leading-none">×</span>}</button></td>
                </tr>)}</tbody>
              </table></div>}
          </div>
        </div>
      )}

      {activeTab === 'transfert' && (
        <div className="space-y-4">
          <form onSubmit={effectuerTransfert} className="card p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">🔁 Transférer du stock d'un bac à un autre</h2>
              <p className="text-sm text-slate-500 mt-1">Choisis le bac à retirer, le bac qui reçoit, la date, la quantité et un commentaire facultatif.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-600">Bac à retirer
                <select required value={transfertForm.bac_source} onChange={e=>setTransfertForm(f=>({...f,bac_source:e.target.value, bac_destination: f.bac_destination===e.target.value ? '' : f.bac_destination}))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1,2,3,4,5,6,7].map(n => { const kg = dispoBac(n); return <option key={n} value={n}>Bac {n} · {kg.toFixed(2)} kg disponibles</option>; })}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Bac de destination
                <select required value={transfertForm.bac_destination} onChange={e=>setTransfertForm(f=>({...f,bac_destination:e.target.value}))} className="input mt-1">
                  <option value="">— Choisir un bac —</option>
                  {[1,2,3,4,5,6,7].map(n => <option key={n} value={n} disabled={String(n)===transfertForm.bac_source}>Bac {n} · {dispoBac(n).toFixed(2)} kg actuellement</option>)}
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-600">Date du transfert
                <input required type="date" value={transfertForm.date_transfert} onChange={e=>setTransfertForm(f=>({...f,date_transfert:e.target.value}))} className="input mt-1" />
              </label>
              <label className="block text-xs font-medium text-slate-600">Quantité à transférer (kg)
                <input required type="number" min="0.01" step="0.01"
                  value={transfertForm.quantite_kg} onChange={e=>setTransfertForm(f=>({...f,quantite_kg:e.target.value}))} className="input mt-1" placeholder="Ex. 5.00" />
              </label>
            </div>
            {transfertForm.bac_source && transfertForm.bac_destination && Number(transfertForm.quantite_kg) > 0 && (
              <div className="px-3 py-2.5 bg-ocean-50 rounded-lg text-sm text-ocean-700">
                Bac {transfertForm.bac_source} : <strong>{dispoBac(transfertForm.bac_source).toFixed(2)}</strong> → <strong>{(dispoBac(transfertForm.bac_source) - Number(transfertForm.quantite_kg)).toFixed(2)} kg</strong>
                {' · '}Bac {transfertForm.bac_destination} : <strong>{dispoBac(transfertForm.bac_destination).toFixed(2)}</strong> → <strong>{(dispoBac(transfertForm.bac_destination) + Number(transfertForm.quantite_kg)).toFixed(2)} kg</strong>
              </div>
            )}
            <label className="block text-xs font-medium text-slate-600">Commentaire (facultatif)
              <textarea maxLength={500} rows={3} value={transfertForm.commentaire} onChange={e=>setTransfertForm(f=>({...f,commentaire:e.target.value}))} className="input mt-1" placeholder="Motif du transfert…" />
            </label>
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-3">Le stock total ne change pas : seule la répartition entre les bacs est modifiée. Si la quantité dépasse le stock du bac à retirer, ce bac passera en négatif.</p>
            <button type="submit" disabled={transfertLoading} className="btn-primary w-full disabled:opacity-50">{transfertLoading ? 'Enregistrement…' : 'Confirmer le transfert'}</button>
          </form>
          <div className="card p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Historique des transferts</h3>
            {transfertsLoading ? <p className="text-sm text-slate-400">Chargement…</p> :
              transferts.length === 0 ? <p className="text-sm text-slate-400">Aucun transfert enregistré.</p> :
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-500 border-b"><th className="py-2">Date</th><th>Transfert</th><th>Quantité</th><th>Commentaire</th><th>Effectué par</th><th className="text-center">Action</th></tr></thead>
                <tbody>{transferts.map(t=><tr key={t.id} className="border-b last:border-0">
                  <td className="py-2 whitespace-nowrap">{formatDateSafe(t.date_transfert || t.created_at,'d MMM yy')}</td>
                  <td className="whitespace-nowrap">Bac {t.bac_source} → Bac {t.bac_destination}</td>
                  <td className="font-semibold whitespace-nowrap">{Number(t.quantite_kg).toFixed(2)} kg</td>
                  <td>{t.commentaire || '—'}</td><td>{t.effectue_par_nom || '—'}</td>
                  <td className="text-center px-2"><button type="button" onClick={() => supprimerTransfert(t)} disabled={transfertSuppressionId === t.id} title="Annuler ce transfert" aria-label={`Annuler le transfert ${t.id}`} className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:text-white hover:bg-red-600 disabled:opacity-50 transition">{transfertSuppressionId === t.id ? '…' : '✕'}</button></td>
                </tr>)}</tbody>
              </table></div>}
          </div>
        </div>
      )}

      {activeTab === 'pertes' && (
        <div className="space-y-4">
          {/* Formulaire déclarer une perte */}
          <div className="card p-5 border-l-4 border-red-400">
            <h2 className="text-sm font-semibold text-slate-700 mb-1">⚠️ Déclarer une perte de stock</h2>
            <p className="text-xs text-slate-400 mb-4">
              Kg perdus suite à une perte de poids naturelle ou à la mort d'un poisson dans un bac.
            </p>
            <form onSubmit={declarerPerte} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">

                {/* Type de perte */}
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de perte *</label>
                  <div className="flex gap-2">
                    {[
                      { val:'perte_poids', label:'⚖️ Perte de poids', desc:'Poids perdu naturellement' },
                      { val:'mort',        label:'💀 Mort',            desc:'Poisson mort dans le bac' },
                    ].map(opt => (
                      <button key={opt.val} type="button"
                        onClick={() => setPerteForm({...perteForm, type_perte: opt.val})}
                        className={`flex-1 p-3 rounded-xl border-2 text-left transition ${
                          perteForm.type_perte === opt.val
                            ? 'border-red-500 bg-red-50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}>
                        <p className={`text-sm font-semibold ${perteForm.type_perte === opt.val ? 'text-red-700' : 'text-slate-700'}`}>{opt.label}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stock concerné */}
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                  <select value={perteForm.type_stock} onChange={e => setPerteForm({...perteForm, type_stock: e.target.value})} className="input">
                    {TYPES_POISSONS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie de poids</label>
                  <select value={perteForm.poids_categorie} onChange={e => setPerteForm({...perteForm, poids_categorie: e.target.value})} className="input">
                    <option value="">— Sélectionner —</option>
                    {CATEGORIES_POIDS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Bac concerné</label>
                  <select value={perteForm.bac_numero} onChange={e => setPerteForm({...perteForm, bac_numero: e.target.value})} className="input">
                    <option value="">— Aucun bac —</option>
                    {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>Bac {n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Kg perdus *</label>
                  <input type="number" step="any" min="0.01" required value={perteForm.kg_perdus}
                    onChange={e => setPerteForm({...perteForm, kg_perdus: e.target.value})} className="input" placeholder="Ex: 2.5" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Date de la perte *</label>
                  <input type="date" required value={perteForm.date_perte}
                    onChange={e => setPerteForm({...perteForm, date_perte: e.target.value})} className="input" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Commentaire</label>
                  <input type="text" value={perteForm.commentaire}
                    onChange={e => setPerteForm({...perteForm, commentaire: e.target.value})}
                    className="input" placeholder="Ex: 3 silures morts cette nuit dans le bac 2…" />
                </div>
              </div>

              {/* Aperçu valeur perdue */}
              {perteForm.kg_perdus && parseFloat(perteForm.kg_perdus) > 0 && (
                <div className="px-3 py-2.5 bg-red-50 rounded-lg text-sm text-red-700 border border-red-100">
                  Valeur perdue estimée : <strong>{(parseFloat(perteForm.kg_perdus) * 2500).toLocaleString('fr')} FCFA</strong>
                  {' '}({perteForm.kg_perdus} kg × 2 500 FCFA)
                </div>
              )}

              <button type="submit" disabled={perteLoading} className="btn-danger">
                {perteLoading ? 'Enregistrement…' : '⚠️ Déclarer cette perte'}
              </button>
            </form>
          </div>

          {/* Historique des pertes */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-600">Historique des pertes</h3>
              <button onClick={chargerPertes} className="text-xs text-ocean-600 hover:text-ocean-700">↺ Actualiser</button>
            </div>
            {pertesLoading ? (
              <div className="flex justify-center py-8"><div className="w-5 h-5 border-4 border-red-400 border-t-transparent rounded-full animate-spin" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50"><tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Date</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Type</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Stock</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-slate-500">Bac</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Kg perdus</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Valeur</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Déclaré par</th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Note</th>
                    <th className="px-2 py-2"></th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-50">
                    {pertes.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-slate-500 text-xs">{formatDateSafe(p.date_perte_txt || p.date_perte || p.created_at, 'd MMM yy')}</td>
                        <td className="px-3 py-2">
                          <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full ${p.type_perte==='mort'?'bg-red-100 text-red-700':'bg-orange-100 text-orange-700'}`}>
                            {p.type_perte === 'mort' ? '💀 Mort' : '⚖️ Poids'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-700 text-xs capitalize">
                          {p.type_stock}{p.poids_categorie ? ` · ${p.poids_categorie}` : ''}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {p.bac_numero ? <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${COULEURS_BAC[p.bac_numero-1]}`}>B{p.bac_numero}</span> : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-red-600">{parseFloat(p.kg_perdus).toFixed(1)} kg</td>
                        <td className="px-3 py-2 text-right text-red-500 text-xs">{(parseFloat(p.kg_perdus)*2500).toLocaleString('fr')} F</td>
                        <td className="px-3 py-2 text-slate-500 text-xs">{p.declare_par_nom}</td>
                        <td className="px-3 py-2 text-slate-400 text-xs italic">{p.commentaire || '—'}</td>
                        <td className="px-2 py-2">
                          <button onClick={() => supprimerPerte(p.id)} className="text-slate-300 hover:text-red-500 text-xs">✕</button>
                        </td>
                      </tr>
                    ))}
                    {pertes.length === 0 && (
                      <tr><td colSpan={9} className="text-center py-8 text-slate-400 text-sm">Aucune perte enregistrée.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}