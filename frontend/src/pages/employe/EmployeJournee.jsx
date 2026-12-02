import { useState, useEffect, useCallback } from 'react';
import { format } from 'date-fns';
import { formatSafeDate } from '../../lib/date';
import { fr } from 'date-fns/locale';
import api from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import Chat from '../../components/chat/Chat';
import { useToast, ToastDisplay } from '../../components/ui/Toast';

const PRIX_KG = 2500;

function StatCard({ label, value, color = 'slate', icon }) {
  const cls = {
    ocean: 'bg-ocean-50 text-ocean-700 border-ocean-100',
    water: 'bg-water-50 text-water-700 border-water-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    slate: 'bg-slate-50 text-slate-700 border-slate-100',
  };
  return (
    <div className={`stat-card border ${cls[color]}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium opacity-70 mb-1 truncate">{label}</p>
          <p className="text-xl font-bold truncate">{value}</p>
        </div>
        {icon && <span className="text-xl opacity-60 ml-2 shrink-0">{icon}</span>}
      </div>
    </div>
  );
}
const todayStr = () => new Date().toISOString().split('T')[0];

function CarteClient({ client, readOnly, onModifier, onSupprimer, onDemanderAnnulation, stockTypes }) {
  const [edition, setEdition] = useState(false);
  const [form, setForm] = useState({
  kg_achetes: client.kg_achetes,
  montant_recu: client.montant_recu,
  heure_approx: client.heure_approx?.slice(0,5) || '',
  commentaire: client.commentaire || '',
  type_stock: client.type_stock || '',
});
  const [showAnnulation, setShowAnnulation] = useState(false);
  const [motifAnnulation, setMotifAnnulation] = useState('');
  const [loading, setLoading] = useState(false);

  const kg = parseFloat(client.kg_achetes || 0);
  const recu = parseFloat(client.montant_recu || 0);
  const theorique = kg * PRIX_KG;
  const reste = theorique - recu;
  const resteAnnule = client.reste_annule || client.reste_annule_statut === 'approuvee';
  const resteEnAttente = client.reste_annule_statut === 'en_attente';

  const sauvegarder = async () => {
    setLoading(true);
    try { await onModifier(client.id, form); setEdition(false); }
    finally { setLoading(false); }
  };

  const soumettrAnnulation = async (e) => {
    e.preventDefault();
    if (!motifAnnulation.trim()) return;
    setLoading(true);
    try {
      await onDemanderAnnulation(client.id, motifAnnulation);
      setShowAnnulation(false);
      setMotifAnnulation('');
    } finally { setLoading(false); }
  };

  if (edition) return (
    <div className="card p-4 border-l-4 border-ocean-500">
      <div className="flex justify-between items-center mb-3">
        <span className="font-semibold text-sm text-slate-700">Client {client.numero_client} — Édition</span>
        <button onClick={() => setEdition(false)} className="text-xs text-slate-400 hover:text-slate-600">Annuler</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium text-slate-500 mb-1">Kg</label>
        <div>
  <label className="block text-xs font-medium text-slate-500 mb-1">Type de stock</label>
  <select value={form.type_stock} onChange={e => setForm({...form, type_stock: e.target.value})} className="input">
    <option value="">—</option>
    {stockTypes.map(t => <option key={t} value={t}>{t}</option>)}
  </select>
</div>
          <input type="number" step="any" min="0.1" value={form.kg_achetes} onChange={e => setForm({...form, kg_achetes: e.target.value})} className="input" /></div>
        <div><label className="block text-xs font-medium text-slate-500 mb-1">Montant reçu (FCFA)</label>
          <input type="number" min="0" value={form.montant_recu} onChange={e => setForm({...form, montant_recu: e.target.value})} className="input" /></div>
        <div><label className="block text-xs font-medium text-slate-500 mb-1">Heure</label>
          <input type="time" value={form.heure_approx} onChange={e => setForm({...form, heure_approx: e.target.value})} className="input" /></div>
        <div><label className="block text-xs font-medium text-slate-500 mb-1">Commentaire</label>
          <input type="text" value={form.commentaire} onChange={e => setForm({...form, commentaire: e.target.value})} className="input" placeholder="Optionnel" /></div>
      </div>
      <div className="flex items-center justify-between mt-3">
        <span className="text-xs text-slate-500">Valeur : <strong>{(parseFloat(form.kg_achetes||0)*PRIX_KG).toLocaleString('fr')} FCFA</strong></span>
        <button onClick={sauvegarder} disabled={loading} className="btn-primary py-1.5 text-xs">{loading ? '…' : 'Sauvegarder'}</button>
      </div>
    </div>
  );

  return (
    <div className="px-5 py-3 hover:bg-slate-50 transition">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-ocean-100 text-ocean-700 text-xs font-bold whitespace-nowrap shrink-0">
          Client {client.numero_client_global || client.numero_client}
        </span>
        <span className={`text-xs font-bold px-2 py-0.5 rounded whitespace-nowrap ${client.client_nom==='INCONNU'?'bg-slate-100 text-slate-400':'bg-amber-100 text-amber-800'}`}>{client.client_nom || 'INCONNU'}</span>
        {client.vente_employe_nom && <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded shrink-0">{client.vente_employe_nom}</span>}
        <span className="font-bold text-slate-700 text-sm">{kg.toFixed(1)} kg</span>
        <span className="text-water-700 font-medium text-sm">{recu.toLocaleString('fr')} FCFA</span>
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${resteAnnule?'bg-blue-100 text-blue-700':reste>0?'bg-red-100 text-red-700':'bg-green-100 text-green-700'}`}>
          {resteAnnule?'✓ Reste annulé':reste>0?`Reste : ${Math.round(reste).toLocaleString('fr')} F`:'✓ Soldé'}
        </span>
        <span className="text-xs text-slate-400 ml-auto shrink-0">{client.heure_approx?.slice(0,5)}</span>
        {!readOnly && <span className="flex gap-1">
          <button onClick={() => setEdition(true)} className="p-1 text-slate-400 hover:text-ocean-600 rounded" title="Modifier">✏️</button>
          <button onClick={() => onSupprimer(client.id)} className="p-1 text-slate-400 hover:text-red-600 rounded" title="Supprimer">🗑️</button>
        </span>}
      </div>
      {(client.type_stock || client.commentaire || (Array.isArray(client.bacs_repartition) && client.bacs_repartition.length)) && (
        <div className="mt-2 flex items-start gap-2 flex-wrap ml-1">
          {client.type_stock && <span className="text-xs text-slate-500">{client.type_stock}{(client.poids_categories?.length ? client.poids_categories.join(', ') : client.poids_categorie) ? ` · ${(client.poids_categories?.length ? client.poids_categories.join(', ') : client.poids_categorie)}` : ''}</span>}
          {Array.isArray(client.bacs_repartition) && client.bacs_repartition.length > 0 && <span className="text-xs text-water-700">Bacs : {client.bacs_repartition.map(b => `Bac ${b.bac_numero} ${b.pourcentage}% (${Number(b.quantite_kg).toFixed(2)} kg)`).join(' · ')}</span>}
          {client.commentaire && <p className="text-xs text-slate-500 italic bg-slate-50 border border-slate-100 px-2.5 py-1.5 rounded-lg flex-1">💬 {client.commentaire}</p>}
        </div>
      )}
      {reste > 0 && !resteAnnule && !resteEnAttente && !readOnly && (
        <button onClick={() => setShowAnnulation(!showAnnulation)} className="mt-2 text-xs py-1.5 px-2 border border-amber-300 text-amber-700 rounded-lg hover:bg-amber-50 transition">
          🤝 Annuler ce reste ({reste.toLocaleString('fr')} FCFA)
        </button>
      )}
      {showAnnulation && (
        <form onSubmit={soumettrAnnulation} className="mt-2 p-3 bg-amber-50 rounded-lg space-y-2">
          <p className="text-xs font-medium text-amber-700">Motif de l'annulation (requis pour approbation patron) :</p>
          <textarea value={motifAnnulation} onChange={e => setMotifAnnulation(e.target.value)} rows={2} className="input resize-none" required />
          <div className="flex gap-2"><button type="submit" disabled={loading} className="btn-primary text-xs">Envoyer</button><button type="button" onClick={() => setShowAnnulation(false)} className="btn-secondary text-xs">Annuler</button></div>
        </form>
      )}
    </div>
  );
}

export default function EmployeJournee() {
  const { user } = useAuth();
  const { toast, show } = useToast();
  const [date, setDate] = useState(todayStr());
  const [journee, setJournee] = useState(null);
  const [clients, setClients] = useState([]);
  const [totaux, setTotaux] = useState({ total_kg: 0, total_recu: 0, valeur_theorique: 0 });
  const [serveurAJour, setServeurAJour] = useState(true);
  const [loading, setLoading] = useState(true);
  const [ajoutLoading, setAjoutLoading] = useState(false);
  const [nouveauClient, setNouveauClient] = useState(null);
  const [suggestionsClient, setSuggestionsClient] = useState([]);
  const [showClientImportant, setShowClientImportant] = useState(false);
  const [clientImportantForm, setClientImportantForm] = useState({ nom:'', telephone:'', type:'simple', commentaire:'' });
  const [clientImportantLoading, setClientImportantLoading] = useState(false);
  const [showDemandeForm, setShowDemandeForm] = useState(false);
  const [demandeMotif, setDemandeMotif] = useState('');
  const [stockTypes, setStockTypes] = useState([]);
  useEffect(() => {
  api.get('/stocks/prix').then(r => {
    const types = [...new Set(r.data.map(p => p.type_stock))];
    setStockTypes(types);
  }).catch(console.error);
}, []);
  const isToday = date === todayStr();
  // ── États perte ─────────────────────────────────────────────
  const [showPerteForm, setShowPerteForm] = useState(false);
  const [perteForm, setPerteForm] = useState({ type_stock:"", poids_categorie:"", bac_numero:"", kg_perdus:"", commentaire:"" });
  const [perteLoading, setPerteLoading] = useState(false);


  const charger = useCallback(async (silencieux = false) => {
    if (!silencieux) setLoading(true);
    try {
      const res = await api.get(`/ventes/journee?date=${date}`);
      setJournee(res.data.journee);
      setClients(res.data.clients);
      setTotaux(res.data.totaux);
      setServeurAJour(res.data.visibilite === 'toutes_ventes');
    } catch (err) {
      if (err.response?.status === 404) { setJournee(null); setClients([]); }
    } finally { setLoading(false); }
  }, [date]);

  useEffect(() => { charger(); }, [charger]);

  const recalc = (liste) => {
    setTotaux(liste.reduce((acc, c) => ({
      total_kg: acc.total_kg + parseFloat(c.kg_achetes||0),
      total_recu: acc.total_recu + parseFloat(c.montant_recu||0),
      valeur_theorique: acc.valeur_theorique + parseFloat(c.kg_achetes||0)*PRIX_KG,
    }), { total_kg:0, total_recu:0, valeur_theorique:0 }));
  };

  const enregistrerClientImportant = async () => {
    if (!clientImportantForm.nom.trim()) { show('Nom requis', 'error'); return; }
    setClientImportantLoading(true);
    try {
      await api.post('/clients', clientImportantForm);
      setNouveauClient(nc => nc ? { ...nc, client_nom: clientImportantForm.nom.trim().toUpperCase() } : nc);
      setShowClientImportant(false);
      setClientImportantForm({ nom:'', telephone:'', type:'simple', commentaire:'' });
      show('Client enregistré ✓', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
    finally { setClientImportantLoading(false); }
  };

  const ajouterClient = async (e) => {
    e.preventDefault();
    if (!journee) return;
    setAjoutLoading(true);
    try {
      const res = await api.post(`/ventes/journee/${journee.id}/clients`, nouveauClient);
      await charger(true); setNouveauClient(null);
      show('Client ajouté ✓', 'success');
    } catch (err) {
      if (err.queued) show('📶 Hors ligne — sauvegardé localement', 'info');
      else show(err.response?.data?.message || 'Erreur', 'error');
    } finally { setAjoutLoading(false); }
  };

  const modifierClient = async (id, form) => {
    try {
      const res = await api.put(`/ventes/clients/${id}`, form);
      await charger(true);
      show('Modifié ✓', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
  };

  const supprimerClient = async (id) => {
    if (!confirm('Supprimer ce client ?')) return;
    try {
      await api.delete(`/ventes/clients/${id}`);
      await charger(true);
      show('Client supprimé', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
  };

  const demanderAnnulation = async (clientId, motif) => {
    try {
      await api.post(`/ventes/clients/${clientId}/annuler-reste`, { motif });
      await charger();
      show('Demande d\'annulation envoyée ✓', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
  };

  const demanderModification = async (e) => {
    e.preventDefault();
    if (!journee || !demandeMotif.trim()) return;
    try {
      await api.post('/ventes/demandes-modification', { journee_id: journee.id, motif: demandeMotif });
      setShowDemandeForm(false); setDemandeMotif('');
      show('Demande envoyée au patron ✓', 'success');
    } catch (err) { show(err.response?.data?.message || 'Erreur', 'error'); }
  };

  const canEdit = isToday || journee?.modification_autorisee;

  const declarerPerte = async (e) => {
    e.preventDefault();
    if (!perteForm.type_stock || !perteForm.kg_perdus) return;
    setPerteLoading(true);
    try {
      await api.post("/pertes", { ...perteForm, type_perte: "mort" });
      setShowPerteForm(false);
      setPerteForm({ type_stock:"", poids_categorie:"", bac_numero:"", kg_perdus:"", commentaire:"" });
      show("Perte declaree OK", "success");
    } catch (err) { show(err.response?.data?.message || "Erreur", "error"); }
    finally { setPerteLoading(false); }
  };


  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <ToastDisplay toast={toast} />

      {/* En-tête */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Ventes du jour</h1>
          <p className="text-sm text-slate-500">{formatSafeDate(date, 'EEEE d MMMM yyyy', { locale: fr })}</p>
        </div>
        <input type="date" value={date} max={todayStr()} onChange={e => setDate(e.target.value)} className="input w-auto text-sm" />
      </div>

      {/* Bannière jour passé */}
      {!serveurAJour && (
        <div className="px-4 py-3 rounded-xl text-sm bg-red-50 border border-red-200 text-red-800">
          ⚠️ Le serveur n’est pas à jour : les ventes des autres employés ne peuvent pas s’afficher. Redéployez le backend (back-gsilure).
        </div>
      )}

      {!isToday && (
        <div className={`flex items-center justify-between px-4 py-3 rounded-xl text-sm ${canEdit ? 'bg-water-50 border border-water-200 text-water-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
          <span>{canEdit ? '✅ Modification autorisée (24h)' : '🔒 Lecture seule — journée passée'}</span>
          {!canEdit && journee && (
            <button onClick={() => setShowDemandeForm(true)} className="text-xs font-semibold underline">Demander une modif</button>
          )}
        </div>
      )}

      {/* Formulaire demande modification */}
      {showDemandeForm && (
        <div className="card p-4 border-l-4 border-amber-400">
          <h3 className="font-semibold text-sm text-slate-700 mb-3">Demande de modification</h3>
          <form onSubmit={demanderModification} className="space-y-3">
            <textarea value={demandeMotif} onChange={e => setDemandeMotif(e.target.value)} rows={3}
              placeholder="Pourquoi souhaitez-vous modifier cette journée ?" className="input resize-none" required />
            <div className="flex gap-2">
              <button type="submit" className="btn-primary text-xs">Envoyer</button>
              <button type="button" onClick={() => setShowDemandeForm(false)} className="btn-secondary text-xs">Annuler</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-ocean-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <>
          {/* Stats de la journée : même présentation que l'admin (toutes les ventes de la date) */}
          {(clients.length > 0 || journee) && (() => {
            const kgJour = clients.reduce((a, c) => a + Number(c.kg_achetes || 0), 0);
            const caJour = clients.reduce((a, c) => a + Number(c.montant_recu || 0), 0);
            const parEmp = {};
            clients.forEach(c => {
              const k = c.vente_employe_id || 'inconnu';
              if (!parEmp[k]) parEmp[k] = { id: k, nom: c.vente_employe_nom || '—', kg: 0, ca: 0, nb: 0 };
              parEmp[k].kg += Number(c.kg_achetes || 0);
              parEmp[k].ca += Number(c.montant_recu || 0);
              parEmp[k].nb += 1;
            });
            const lignes = Object.values(parEmp).sort((x, y) => y.kg - x.kg);
            return (
              <>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-3">
                    Journée du {formatSafeDate(date, 'd MMM', { locale: fr })}
                  </p>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <StatCard icon="⚖️" label="Kg vendus" value={`${kgJour.toFixed(1)} kg`} color="ocean" />
                    <StatCard icon="💵" label="CA encaissé" value={`${Math.round(caJour).toLocaleString('fr')} F`} color="water" />
                    <StatCard icon="👥" label="Clients" value={clients.length} color="slate" />
                    <StatCard icon="⚠️" label="Reste à percevoir" value={`${Math.round(kgJour * PRIX_KG - caJour).toLocaleString('fr')} F`} color="amber" />
                  </div>
                </div>

                <div className="card overflow-hidden">
                  <div className="px-5 py-3 border-b border-slate-100">
                    <h2 className="text-sm font-semibold text-slate-600">👥 Par employé — {formatSafeDate(date, 'd MMMM', { locale: fr })}</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50"><tr>
                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500">Employé</th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Kg vendus</th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Encaissé</th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Clients</th>
                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500">Reste</th>
                      </tr></thead>
                      <tbody className="divide-y divide-slate-50">
                        {lignes.map(e => {
                          const reste = Math.round(e.kg * PRIX_KG - e.ca);
                          return (
                            <tr key={e.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 font-medium text-slate-700">{e.nom}</td>
                              <td className="px-4 py-3 text-right">{e.kg.toFixed(1)} kg</td>
                              <td className="px-4 py-3 text-right text-water-700 font-medium">{Math.round(e.ca).toLocaleString('fr')} F</td>
                              <td className="px-4 py-3 text-right text-slate-500">{e.nb}</td>
                              <td className={`px-4 py-3 text-right font-medium ${reste > 0 ? 'text-red-600' : 'text-green-600'}`}>{reste.toLocaleString('fr')} F</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            );
          })()}

          {/* Liste des ventes : même arborescence et présentation que le dashboard admin */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-600">🛒 Clients du {formatSafeDate(date, 'd MMMM', { locale: fr })}</h2>
              <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{clients.length} client{clients.length>1?'s':''}</span>
            </div>
            <div className="divide-y divide-slate-50">
              {clients.map(c => (
                <CarteClient key={c.id} client={c} readOnly={!canEdit || (c.vente_employe_id && c.vente_employe_id !== user?.id)} stockTypes={stockTypes}
                  onModifier={modifierClient} onSupprimer={supprimerClient} onDemanderAnnulation={demanderAnnulation} />
              ))}
              {clients.length === 0 && !nouveauClient && <div className="p-8 text-center text-slate-400"><p className="text-3xl mb-2">🐟</p><p className="text-sm">Aucun client pour cette journée.</p></div>}
            </div>
            {clients.length > 0 && <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center gap-4 flex-wrap">
              <span className="text-xs text-slate-500 font-semibold">Totaux :</span>
              <span className="font-bold text-slate-700 text-sm">{clients.reduce((s,c)=>s+Number(c.kg_achetes||0),0).toFixed(1)} kg</span>
              <span className="font-bold text-water-700 text-sm">{clients.reduce((s,c)=>s+Number(c.montant_recu||0),0).toLocaleString('fr')} FCFA</span>
              <span className="text-xs font-medium text-red-500">{clients.reduce((s,c)=>{const r=Number(c.kg_achetes||0)*PRIX_KG-Number(c.montant_recu||0);return s+(c.reste_annule?0:Math.max(0,r));},0).toLocaleString('fr')} FCFA restants</span>
            </div>}
          </div>

          {/* Formulaire nouveau client */}
          {nouveauClient && (
            <div className="card p-4 border-l-4 border-water-500">
              <div className="flex justify-between items-center mb-3">
                <span className="font-semibold text-sm text-slate-700">Client {clients.length + 1} — Nouveau</span>
              </div>
              <form onSubmit={ajouterClient} className="space-y-3">
                {/* Nom du client + autocomplete + Client important */}
                <div className="relative">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Nom du client</label>
                  <div className="flex gap-2">
                    <input type="text" value={nouveauClient.client_nom}
                      onChange={e => {
                        const val = e.target.value.toUpperCase();
                        setNouveauClient({...nouveauClient, client_nom: val});
                        clearTimeout(window.__clientSearchTimeout);
                        if (val.trim().length < 1) { setSuggestionsClient([]); return; }
                        window.__clientSearchTimeout = setTimeout(() => {
                          api.get(`/clients/recherche?q=${encodeURIComponent(val)}`)
                            .then(r => setSuggestionsClient(r.data || []))
                            .catch(() => setSuggestionsClient([]));
                        }, 250);
                      }}
                      onFocus={() => nouveauClient.client_nom && nouveauClient.client_nom !== 'INCONNU' && setSuggestionsClient(s => s)}
                      placeholder="INCONNU" className="input flex-1 uppercase" />
                    <button type="button" onClick={() => setShowClientImportant(true)}
                      className="px-3 py-2 rounded-lg border-2 border-amber-300 bg-amber-50 text-amber-700 text-xs font-semibold whitespace-nowrap hover:bg-amber-100">
                      ⭐ Client important
                    </button>
                  </div>
                  {suggestionsClient.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                      {suggestionsClient.map(s => (
                        <button type="button" key={s}
                          onClick={() => { setNouveauClient({...nouveauClient, client_nom: s}); setSuggestionsClient([]); }}
                          className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-slate-50 last:border-0">
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Type de stock *</label>
                    <select required value={nouveauClient.type_stock}
                      onChange={e => setNouveauClient({...nouveauClient, type_stock: e.target.value})} className="input">
                      <option value="">Sélectionner…</option>
                      {stockTypes.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Poids du poisson *</label>
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">Sélectionnez jusqu’à 3 poids pour ce client.</p>
                      <div className="grid grid-cols-3 gap-2">
                        {['200g','300g','400g','500g','600g','700g','800g','900g','1kg'].map(p => {
                          const selected = (nouveauClient.poids_categories || []).includes(p);
                          return <label key={p} className={`flex items-center gap-1.5 rounded-lg border p-2 text-xs cursor-pointer ${selected ? 'border-water-500 bg-water-50 text-water-700' : 'border-slate-200'}`}>
                            <input type="checkbox" checked={selected} onChange={e => {
                              const current = nouveauClient.poids_categories || [];
                              if (e.target.checked && current.length >= 3) { show('Maximum 3 catégories de poids.', 'error'); return; }
                              const next = e.target.checked ? [...current, p] : current.filter(x => x !== p);
                              setNouveauClient({...nouveauClient, poids_categories: next, poids_categorie: next[0] || ''});
                            }} />
                            {p}
                          </label>;
                        })}
                      </div>
                      <p className="text-xs text-slate-500">{(nouveauClient.poids_categories || []).length}/3 poids sélectionnés</p>
                    </div>
                  </div>
                  <div className="col-span-2 rounded-xl border border-water-200 bg-water-50/60 p-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-2">Bacs utilisés * (1 à 3)</label>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                      {[1,2,3,4,5,6,7].map(bac => {
                        const selected = (nouveauClient.bacs_selectionnes || []).includes(bac);
                        return <label key={bac} className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs cursor-pointer ${selected ? 'border-water-600 bg-water-100 text-water-800 font-bold' : 'border-slate-200 bg-white text-slate-600'}`}>
                          <input type="checkbox" checked={selected} onChange={e => {
                            const current = nouveauClient.bacs_selectionnes || [];
                            if (e.target.checked && current.length >= 3) { show('Maximum 3 bacs par vente.', 'error'); return; }
                            const next = e.target.checked ? [...current, bac] : current.filter(x => x !== bac);
                            setNouveauClient({...nouveauClient, bacs_selectionnes: next});
                          }} /> Bac {bac}
                        </label>;
                      })}
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      {(nouveauClient.bacs_selectionnes || []).length === 1 ? '100 % dans le bac sélectionné.' :
                       (nouveauClient.bacs_selectionnes || []).length === 2 ? 'Répartition automatique : 1er bac 75 % · 2e bac 25 %.' :
                       (nouveauClient.bacs_selectionnes || []).length === 3 ? 'Répartition automatique : 1er bac 50 % · 2e bac 30 % · 3e bac 20 %.' :
                       'Sélectionnez de 1 à 3 bacs. L’ordre de sélection détermine la répartition.'}
                    </p>
                  </div>
                  <div><label className="block text-xs font-medium text-slate-500 mb-1">Kg achetés *</label>
                    <input type="number" step="any" min="0.1" required autoFocus value={nouveauClient.kg_achetes}
                      onChange={e => setNouveauClient({...nouveauClient, kg_achetes: e.target.value})} className="input" /></div>
                  <div><label className="block text-xs font-medium text-slate-500 mb-1">Montant reçu (FCFA) *</label>
                    <input type="number" min="0" required value={nouveauClient.montant_recu}
                      onChange={e => setNouveauClient({...nouveauClient, montant_recu: e.target.value})} className="input" /></div>
                  <div><label className="block text-xs font-medium text-slate-500 mb-1">Heure</label>
                    <input type="time" value={nouveauClient.heure_approx}
                      onChange={e => setNouveauClient({...nouveauClient, heure_approx: e.target.value})} className="input" /></div>
                  <div><label className="block text-xs font-medium text-slate-500 mb-1">Commentaire</label>
                    <input type="text" value={nouveauClient.commentaire} placeholder="Optionnel"
                      onChange={e => setNouveauClient({...nouveauClient, commentaire: e.target.value})} className="input" /></div>
                </div>
                {nouveauClient.kg_achetes && (
                  <div className="text-xs text-slate-500 px-1">
                    Valeur : <strong>{(parseFloat(nouveauClient.kg_achetes)*PRIX_KG).toLocaleString('fr')} FCFA</strong>
                    {nouveauClient.montant_recu && (
                      <span className={parseFloat(nouveauClient.montant_recu) < parseFloat(nouveauClient.kg_achetes)*PRIX_KG ? 'text-red-500 ml-2' : 'text-green-500 ml-2'}>
                        Reste : {(parseFloat(nouveauClient.kg_achetes)*PRIX_KG - parseFloat(nouveauClient.montant_recu)).toLocaleString('fr')} FCFA
                      </span>
                    )}
                  </div>
                )}
                <div className="flex gap-2">
                  <button type="submit" disabled={ajoutLoading} className="btn-success flex-1 py-2.5 justify-center">
                    {ajoutLoading ? 'Enregistrement…' : '✓ Enregistrer ce client'}
                  </button>
                  <button type="button" onClick={() => setNouveauClient(null)} className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-500 hover:bg-slate-50">
                    Annuler
                  </button>
                </div>
              </form>

              {/* Mini-formulaire "Client important" */}
              {showClientImportant && (
                <div className="mt-4 pt-4 border-t border-amber-200 bg-amber-50/50 -mx-4 -mb-4 px-4 pb-4 rounded-b-lg">
                  <p className="text-sm font-semibold text-amber-800 mb-2">⭐ Enregistrer ce client</p>
                  <div className="space-y-2">
                    <input type="text" placeholder="Nom du client" value={clientImportantForm.nom}
                      onChange={e => setClientImportantForm({...clientImportantForm, nom: e.target.value.toUpperCase()})}
                      className="input uppercase" />
                    <input type="text" placeholder="Numéro de téléphone" value={clientImportantForm.telephone}
                      onChange={e => setClientImportantForm({...clientImportantForm, telephone: e.target.value})}
                      className="input" />
                    <select value={clientImportantForm.type}
                      onChange={e => setClientImportantForm({...clientImportantForm, type: e.target.value})} className="input">
                      <option value="simple">Simple</option>
                      <option value="revendeur">Revendeur</option>
                      <option value="fournisseur">Fournisseur</option>
                    </select>
                    <textarea placeholder="Commentaire décrivant ce client" value={clientImportantForm.commentaire}
                      onChange={e => setClientImportantForm({...clientImportantForm, commentaire: e.target.value})}
                      className="input" rows={2} />
                    <div className="flex gap-2">
                      <button type="button" onClick={enregistrerClientImportant} disabled={clientImportantLoading}
                        className="btn-primary flex-1 py-2 justify-center text-sm">
                        {clientImportantLoading ? 'Enregistrement…' : 'Enregistrer la fiche'}
                      </button>
                      <button type="button" onClick={() => setShowClientImportant(false)}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-500">Fermer</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {canEdit && !nouveauClient && (
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setNouveauClient({ kg_achetes:'', montant_recu:'', poids_categorie:'', poids_categories: [], bacs_selectionnes: [], heure_approx: new Date().toTimeString().slice(0,5), commentaire:'', client_nom: 'INCONNU' })}
                className="btn-primary py-3 justify-center text-sm">
                + Nouveau Client
              </button>
              <button
                onClick={() => setShowPerteForm(!showPerteForm)}
                className={`flex items-center justify-center gap-2 py-3 text-sm font-medium rounded-lg border-2 transition ${
                  showPerteForm ? 'border-red-500 bg-red-100 text-red-800' : 'border-red-300 text-red-700 bg-red-50 hover:bg-red-100'
                }`}>
                💀 Poisson mort / perte
              </button>
            </div>
          )}

          {/* ─── Formulaire déclaration perte ─── */}
          {showPerteForm && (
            <div className="card p-4 border-l-4 border-red-400">
              <div className="flex justify-between items-center mb-3">
                <span className="font-semibold text-sm text-red-700">💀 Déclarer une perte / poisson mort</span>
                <button onClick={() => setShowPerteForm(false)} className="text-xs text-slate-400 hover:text-slate-600">✕ Fermer</button>
              </div>
              <form onSubmit={declarerPerte} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Type de poisson *</label>
                    <select required value={perteForm.type_stock}
                      onChange={e => setPerteForm({...perteForm, type_stock: e.target.value})}
                      className="input">
                      <option value="">— Sélectionner —</option>
                      {stockTypes.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Catégorie</label>
                    <select value={perteForm.poids_categorie}
                      onChange={e => setPerteForm({...perteForm, poids_categorie: e.target.value})}
                      className="input">
                      <option value="">— Toutes —</option>
                      {['alevins','200g','400g','500g','600g','800g','1kg+'].map(c =>
                        <option key={c} value={c}>{c}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Bac concerné</label>
                    <select value={perteForm.bac_numero}
                      onChange={e => setPerteForm({...perteForm, bac_numero: e.target.value})}
                      className="input">
                      <option value="">— Aucun bac —</option>
                      {[1,2,3,4,5,6,7].map(n => <option key={n} value={n}>Bac {n}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">Kg perdus *</label>
                    <input type="number" step="any" min="0.01" required
                      value={perteForm.kg_perdus}
                      onChange={e => setPerteForm({...perteForm, kg_perdus: e.target.value})}
                      className="input" placeholder="Ex: 0.5" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-500 mb-1">Commentaire</label>
                    <input type="text" value={perteForm.commentaire}
                      onChange={e => setPerteForm({...perteForm, commentaire: e.target.value})}
                      className="input"
                      placeholder="Ex: 2 silures morts cette nuit dans le bac 3…" />
                  </div>
                </div>
                {perteForm.kg_perdus && parseFloat(perteForm.kg_perdus) > 0 && (
                  <div className="px-3 py-2 bg-red-50 rounded-lg text-xs text-red-700 border border-red-100">
                    Valeur perdue estimée : <strong>{(parseFloat(perteForm.kg_perdus)*2500).toLocaleString('fr')} FCFA</strong>
                  </div>
                )}
                <div className="flex gap-2">
                  <button type="submit" disabled={perteLoading}
                    className="flex-1 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition disabled:opacity-50">
                    {perteLoading ? 'Envoi…' : '⚠️ Déclarer cette perte'}
                  </button>
                  <button type="button" onClick={() => setShowPerteForm(false)} className="btn-secondary text-sm py-2">
                    Annuler
                  </button>
                </div>
              </form>
            </div>
          )}

          {journee && <Chat date={date} />}
        </>
      )}
    </div>
  );
}
