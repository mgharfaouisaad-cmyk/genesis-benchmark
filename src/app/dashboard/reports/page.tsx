"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Score = {
  subject_id: string;
  metric_code: string;
  metric_name: string;
  period_start: string;
  period_end: string;
  observed_value: number | null;
  peer_count: number;
  percentile_rank: number | null;
  performance_score: number | null;
  direction: string;
  comparison_median: number | null;
  gap_from_median_pct: number | null;
  direction: string;
};
type Aggregate = {
  metric_code: string;
  metric_name: string;
  currency: string | null;
  period_start: string;
  period_end: string;
  cohort_size: number;
  mean: number | null;
  median: number | null;
  p25: number | null;
  p75: number | null;
  p90: number | null;
  methodology_version: string;
};
type Report = {
  id: string;
  study_id: string;
  title: string;
  status: string;
  snapshot: {
    study?: { title?: string; country_code?: string; period_start?: string; period_end?: string };
    scores?: Score[];
    published_aggregates?: Aggregate[];
  };
  methodology_version: string;
  generated_at: string | null;
  published_at: string | null;
  created_at: string;
};
type SubjectInfo = Record<string, { name: string; currency: string | null }>;

const metricLabels: Record<string, string> = {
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
const metricLabel = (code: string, fallback?: string) => metricLabels[code] ?? fallback ?? code;
const statusLabel: Record<string, string> = { draft: "Brouillon", generated: "Généré", published: "Publié", archived: "Archivé" };

function formatValue(code: string, value: number | null, currency: string | null) {
  if (value === null || value === undefined) return "—";
  const formatted = new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 2 }).format(value);
  if (code.endsWith("_pct")) return formatted + " %";
  if (code === "current_ratio") return formatted + "×";
  if (code === "customer_acquisition_cost" || code === "revenue_per_employee") return formatted + " " + (currency ?? "devise");
  return formatted;
}
function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("fr-FR", { year: "numeric", month: "short", day: "numeric" });
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [subjects, setSubjects] = useState<SubjectInfo>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) {
          window.location.replace("/");
          return;
        }
        const { data, error: reportError } = await supabase
          .from("benchmark_reports")
          .select("id,study_id,title,status,snapshot,methodology_version,generated_at,published_at,created_at")
          .order("created_at", { ascending: false });
        if (reportError) throw reportError;
        const rows = (data ?? []) as Report[];
        if (!active) return;
        setReports(rows);
        const subjectIds = [...new Set(rows.flatMap(report => report.snapshot?.scores?.map(score => score.subject_id) ?? []))];
        if (subjectIds.length) {
          const { data: subjectRows, error: subjectError } = await supabase
            .from("benchmark_subjects")
            .select("id,subject_name,currency")
            .in("id", subjectIds);
          if (subjectError) throw subjectError;
          if (active) setSubjects(Object.fromEntries((subjectRows ?? []).map((subject: { id: string; subject_name: string; currency: string | null }) => [subject.id, { name: subject.subject_name, currency: subject.currency }])));
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Impossible de charger les rapports.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return <main className="shell">
    <header className="topbar">
      <Link className="brand" href="/dashboard"><span className="brandmark">G</span><span>GENESIS</span></Link>
      <span className="topnote">Bibliothèque des rapports</span>
      <Link className="status" href="/dashboard/pilot">Programme pilote</Link>
    </header>
    <div className="eyebrow">Analyse · Résultats · Traçabilité</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em",marginBottom:8}}>Vos rapports de benchmark.</h1>
    <p className="lead">Retrouvez les résultats agrégés publiés, les scores privés de votre étude et la méthodologie utilisée pour chaque calcul.</p>
    {error && <p className="message" role="alert">{error}</p>}
    {loading ? <p className="lead">Chargement des rapports…</p> : reports.length === 0 ? <section className="feature">
      <h3>Aucun rapport généré</h3>
      <p>Les rapports apparaîtront ici après qu’une étude aura atteint son seuil de confidentialité, que les données auront été vérifiées et que les agrégats auront été calculés.</p>
      <Link className="btn" href="/dashboard/pilot">Ouvrir le programme pilote</Link>
    </section> : <section className="report-list">
      {reports.map(report => {
        const scores = report.snapshot?.scores ?? [];
        const aggregates = report.snapshot?.published_aggregates ?? [];
        const study = report.snapshot?.study;
        return <article className="feature report-card" key={report.id}>
          <div className="report-card-head">
            <div>
              <span className="status"><i/>{statusLabel[report.status] ?? report.status}</span>
              <h2>{report.title}</h2>
              <p>{study?.title ?? "Étude GENESIS"} · {study?.country_code ?? "Pays non précisé"} · {study?.period_start ?? "Période non précisée"} → {study?.period_end ?? "—"}</p>
            </div>
            <div className="report-meta"><strong>{aggregates.length}</strong><small>agrégats</small><strong>{scores.length}</strong><small>scores privés</small></div>
          </div>
          <p className="pilot-hint">Créé le {formatDate(report.created_at)} · Méthodologie du rapport {report.methodology_version} · Étude {report.study_id}</p>
          <details className="report-details">
            <summary>Voir les résultats agrégés anonymisés ({aggregates.length})</summary>
            {aggregates.length === 0 ? <p>Aucun agrégat publiable dans ce rapport.</p> : <div className="report-table-wrap"><table className="report-table">
              <thead><tr><th>Indicateur</th><th>Cohorte</th><th>Moyenne</th><th>Médiane</th><th>P25</th><th>P75</th><th>P90</th></tr></thead>
              <tbody>{aggregates.map((item,index)=><tr key={item.metric_code + item.period_start + index}>
                <td>{metricLabel(item.metric_code,item.metric_name)}<small>{item.period_start} → {item.period_end}</small></td>
                <td>{item.cohort_size}</td>
                <td>{formatValue(item.metric_code,item.mean,item.currency)}</td>
                <td>{formatValue(item.metric_code,item.median,item.currency)}</td>
                <td>{formatValue(item.metric_code,item.p25,item.currency)}</td>
                <td>{formatValue(item.metric_code,item.p75,item.currency)}</td>
                <td>{formatValue(item.metric_code,item.p90,item.currency)}</td>
              </tr>)}</tbody>
            </table></div>}
          </details>
          <details className="report-details">
            <summary>Voir les scores détaillés de l’espace privé ({scores.length})</summary>
            {scores.length === 0 ? <p>Aucun score individuel calculé.</p> : <div className="report-table-wrap"><table className="report-table">
              <thead><tr><th>Entreprise</th><th>Indicateur</th><th>Valeur</th><th>Percentile</th><th>Score / 100</th><th>Médiane du groupe</th><th>Écart</th></tr></thead>
              <tbody>{scores.map((score,index)=><tr key={score.subject_id + score.metric_code + score.period_start + index}>
                <td>{subjects[score.subject_id]?.name ?? "Entreprise"}</td>
                <td>{metricLabel(score.metric_code,score.metric_name)}<small>{score.period_start} → {score.period_end} · {score.peer_count} pairs</small></td>
                <td>{formatValue(score.metric_code,score.observed_value,subjects[score.subject_id]?.currency ?? null)}</td>
                <td>{score.percentile_rank === null ? "—" : score.percentile_rank.toFixed(1) + "e"}</td>
                <td>{score.performance_score === null ? (score.direction === "target_range" ? "Plage cible à définir" : "Non calculé") : score.performance_score.toFixed(1)}</td>
                <td>{formatValue(score.metric_code,score.comparison_median,subjects[score.subject_id]?.currency ?? null)}</td>
                <td>{score.gap_from_median_pct === null ? "—" : score.gap_from_median_pct.toFixed(1) + " %"}</td>
              </tr>)}</tbody>
            </table></div>}
          </details>
        </article>;
      })}
    </section>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Rapports privés · Agrégats anonymisés</span></footer>
  </main>;
}
