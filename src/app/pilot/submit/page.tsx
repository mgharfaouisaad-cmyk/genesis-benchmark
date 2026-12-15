"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Metric = {
  id: string;
  metric_code: string;
  name: string;
  category: string;
  description: string | null;
  unit: string;
  value_type: string;
  direction: string;
};
type PortalContext = {
  study_title: string;
  country_code: string;
  period_start: string | null;
  period_end: string | null;
  industry_name: string | null;
  company_name: string;
  size_band: string | null;
  currency: string;
  consent_to_aggregate: boolean;
  metrics: Metric[];
};

const metricLabels: Record<string,string> = {
  customer_acquisition_cost: "Coût d’acquisition client",
  customer_retention_pct: "Taux de fidélisation client",
  current_ratio: "Ratio de liquidité générale",
  gross_margin_pct: "Marge brute",
  net_margin_pct: "Marge nette",
  operating_expense_ratio_pct: "Poids des charges d’exploitation",
  operating_margin_pct: "Marge opérationnelle",
  revenue_growth_pct: "Croissance du chiffre d’affaires",
  employee_turnover_pct: "Taux de rotation du personnel",
  revenue_per_employee: "Chiffre d’affaires par ETP"
};
const categoryLabels: Record<string,string> = {
  customer: "Clients", financial: "Finance", people: "Ressources humaines",
  productivity: "Productivité", operations: "Opérations", quality: "Qualité"
};
const unitLabels: Record<string,string> = {
  currency_per_customer: "devise / client", currency_per_fte: "devise / ETP",
  ratio: "ratio", "%": "%"
};
const metricLabel = (metric: Metric) => metricLabels[metric.metric_code] ?? metric.name;
const formatDate = (value: string | null) => value ? new Date(value + "T00:00:00").toLocaleDateString("fr-FR") : "Non définie";

function ParticipantSubmission() {
  const params = useSearchParams();
  const accessToken = params.get("access") ?? "";
  const [context, setContext] = useState<PortalContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [metricId, setMetricId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [numericValue, setNumericValue] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      if (!accessToken || accessToken.length < 32) {
        setError("Le lien d'accès est incomplet ou invalide.");
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const { data, error: contextError } = await supabase.rpc("benchmark_participant_portal_context", {
          p_access_token: accessToken
        });
        if (contextError) throw contextError;
        if (!active) return;
        const result = data as PortalContext;
        setContext(result);
        setMetricId(current => current || result.metrics?.[0]?.id || "");
        setPeriodStart(result.period_start ?? "");
        setPeriodEnd(result.period_end ?? "");
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Impossible de charger votre espace de collecte.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [accessToken]);

  const selectedMetric = useMemo(() => context?.metrics.find(metric => metric.id === metricId) ?? null, [context, metricId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context || !selectedMetric) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const supabase = createClient();
      const { data, error: submitError } = await supabase.rpc("benchmark_submit_participant_observation", {
        p_access_token: accessToken,
        p_metric_id: metricId,
        p_period_start: periodStart,
        p_period_end: periodEnd,
        p_numeric_value: Number(numericValue),
        p_source_title: sourceTitle.trim(),
        p_source_url: sourceUrl.trim()
      });
      if (submitError) throw submitError;
      const result = data as { observation_id?: string; verification_status?: string };
      if (!result?.observation_id) throw new Error("La base n'a pas confirmé l'enregistrement.");
      setNotice("Votre indicateur a bien été transmis. Il reste en attente de vérification par le responsable du programme et ne sera pas utilisé avant ce contrôle.");
      setNumericValue("");
      setSourceTitle("");
      setSourceUrl("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "L'envoi de votre indicateur a échoué.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="/"><span className="brandmark">G</span><span>GENESIS</span></a>
      <span className="topnote">Espace entreprise · Collecte sécurisée</span>
      <span className="status"><i/> Accès privé</span>
    </header>
    <div className="eyebrow">GENESIS Benchmark · Contribution entreprise</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,46px)",letterSpacing:"-.04em",marginBottom:8}}>Transmettez vos indicateurs.</h1>
    <p className="lead">Cet espace est réservé à l'entreprise invitée. Vous ne pouvez consulter ni les données des autres participants ni les résultats individuels des autres entreprises.</p>
    {error && <p className="message" role="alert">{error}</p>}
    {notice && <p className="message" role="status">{notice}</p>}
    {loading ? <p className="lead">Vérification de votre accès sécurisé…</p> : context ? <>
      <section className="feature participant-portal-summary">
        <div className="eyebrow">Votre participation</div>
        <h2>{context.company_name}</h2>
        <p>{context.study_title}</p>
        <div className="pilot-form-grid">
          <div><small>Secteur</small><strong>{context.industry_name ?? "Non précisé"}</strong></div>
          <div><small>Pays</small><strong>{context.country_code}</strong></div>
          <div><small>Période de référence</small><strong>{formatDate(context.period_start)} → {formatDate(context.period_end)}</strong></div>
          <div><small>Devise</small><strong>{context.currency}</strong></div>
        </div>
        <p className="pilot-hint">{context.consent_to_aggregate
          ? "Vous avez autorisé séparément l'utilisation de vos données vérifiées dans des statistiques agrégées et anonymisées."
          : "Vous avez choisi une participation sans autoriser l'agrégation. Vos données restent privées et ne seront pas intégrées aux comparaisons collectives."}</p>
      </section>

      <form className="authcard pilot-wide-form participant-portal-form" onSubmit={submit}>
        <h2>Déclarer un indicateur</h2>
        <p>Chaque déclaration est enregistrée comme « À vérifier ». Le responsable du programme contrôle la valeur et sa source avant tout calcul.</p>
        <label className="field" htmlFor="participant-metric">Indicateur</label>
        <select id="participant-metric" required value={metricId} onChange={e=>setMetricId(e.target.value)}>
          <option value="">Choisir un indicateur</option>
          {context.metrics.map(metric=><option key={metric.id} value={metric.id}>{categoryLabels[metric.category] ?? metric.category} · {metricLabel(metric)} · {unitLabels[metric.unit] ?? metric.unit}</option>)}
        </select>
        {selectedMetric && <p className="pilot-hint"><strong>{metricLabel(selectedMetric)}</strong><br/>{selectedMetric.description ?? "Définition détaillée à confirmer."}<br/>Unité attendue : {unitLabels[selectedMetric.unit] ?? selectedMetric.unit}.</p>}
        <div className="pilot-form-grid">
          <div>
            <label className="field" htmlFor="participant-value">Valeur déclarée</label>
            <input id="participant-value" required type="number" step="any" value={numericValue} onChange={e=>setNumericValue(e.target.value)} placeholder="Ex. 24.5"/>
          </div>
          <div>
            <label className="field" htmlFor="participant-currency">{selectedMetric?.value_type === "currency" ? "Devise de référence" : "Unité de mesure"}</label>
            <input id="participant-currency" readOnly value={selectedMetric ? (selectedMetric.value_type === "currency" ? context.currency : (unitLabels[selectedMetric.unit] ?? selectedMetric.unit)) : "Choisissez un indicateur"}/>
          </div>
          <div>
            <label className="field" htmlFor="participant-start">Début de période</label>
            <input id="participant-start" required type="date" min={context.period_start ?? undefined} max={context.period_end ?? undefined} value={periodStart} onChange={e=>setPeriodStart(e.target.value)}/>
          </div>
          <div>
            <label className="field" htmlFor="participant-end">Fin de période</label>
            <input id="participant-end" required type="date" min={periodStart || context.period_start || undefined} max={context.period_end ?? undefined} value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)}/>
          </div>
          <div>
            <label className="field" htmlFor="participant-source-title">Titre du justificatif</label>
            <input id="participant-source-title" required maxLength={200} value={sourceTitle} onChange={e=>setSourceTitle(e.target.value)} placeholder="Rapport annuel, tableau de bord…"/>
          </div>
          <div>
            <label className="field" htmlFor="participant-source-url">Lien sécurisé vers la source</label>
            <input id="participant-source-url" required type="url" maxLength={2048} value={sourceUrl} onChange={e=>setSourceUrl(e.target.value)} placeholder="https://…"/>
          </div>
        </div>
        <p className="pilot-hint">N'indiquez pas de lien public vers un document financier confidentiel. Utilisez un lien de partage restreint au responsable du programme. Une seule déclaration est acceptée par indicateur et période. Pour corriger une valeur déjà transmise, contactez le responsable du programme. Le téléversement direct de justificatifs dans GENESIS sera ajouté dans une prochaine étape.</p>
        <button className="btn" disabled={busy || !selectedMetric || !numericValue || !sourceTitle.trim() || !sourceUrl.trim()}>{busy ? "Transmission…" : "Transmettre cet indicateur"}</button>
      </form>
    </> : <section className="feature"><h3>Accès indisponible</h3><p>Ce lien a peut-être expiré, été révoqué ou le programme de collecte est terminé. Contactez le responsable du programme pour obtenir un nouvel accès.</p></section>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Accès limité à votre entreprise · Consentement traçable</span></footer>
  </main>;
}

export default function ParticipantSubmissionPage() {
  return <Suspense fallback={<main className="shell"><p className="lead">Chargement de votre espace entreprise…</p></main>}><ParticipantSubmission/></Suspense>;
}
