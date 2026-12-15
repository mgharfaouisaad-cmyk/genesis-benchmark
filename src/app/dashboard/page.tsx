"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Study = {
  id: string; title: string; status: string; visibility: string; study_type: string;
  country_code: string | null; participants: number; active_participants: number;
  consented_participants: number; observations: number; observations_to_review: number;
  reports: number; pending_invitations: number; created_at: string;
};
type Summary = {
  studies: Study[];
  totals: { studies: number; participants: number; observations: number; reports: number };
};

const statusLabel: Record<string,string> = {
  draft: "Brouillon", collecting: "Collecte", analyzing: "Analyse",
  published: "Publié", archived: "Archivé"
};

export default function Dashboard() {
  const [email,setEmail] = useState("");
  const [summary,setSummary] = useState<Summary|null>(null);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) { window.location.replace("/"); return; }
        if (!active) return;
        setEmail(user.email ?? "");
        const { data, error: rpcError } = await supabase.rpc("benchmark_dashboard_summary");
        if (rpcError) throw rpcError;
        if (active) setSummary(data as Summary);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Impossible de charger le tableau de bord.");
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.assign("/");
  }

  const cards = [
    ["Études", summary?.totals?.studies ?? 0],
    ["Participants", summary?.totals?.participants ?? 0],
    ["Observations", summary?.totals?.observations ?? 0],
    ["Rapports", summary?.totals?.reports ?? 0],
  ];

  return <main className="shell">
    <header className="topbar"><a className="brand" href="/"><span className="brandmark">G</span><span>GENESIS</span></a><span className="topnote">Espace Benchmark</span><a className="status" href="/dashboard/reports">Rapports</a><button onClick={signOut} className="status" style={{background:"transparent",cursor:"pointer"}}>Déconnexion</button></header>
    <div className="eyebrow">Votre espace de pilotage</div><h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em"}}>Bonjour, bienvenue.</h1><p className="lead">{email}</p>
    <div className="sectionhead"><div><h2>Vue d'ensemble</h2><p>Indicateurs de votre espace privé</p></div></div>
    {loading ? <p className="lead">Chargement de vos données…</p> : <section className="grid">{cards.map(([label,value])=><article className="tile" key={label}><div className="num">{value}</div><h3>{label}</h3><p>Données associées à votre compte</p></article>)}</section>}
    {error && <p className="message" role="alert">{error}</p>}
    {!loading && summary && <><div className="sectionhead"><div><h2>Vos études</h2><p>État d'avancement et qualité des données</p></div></div>
      {summary.studies.length ? <section className="grid">{summary.studies.map(study=><article className="tile" key={study.id}><span className="status"><i/>{statusLabel[study.status] ?? study.status}</span><h3>{study.title}</h3><p>{study.country_code ?? "Pays non précisé"} · {study.visibility === "private" ? "Privée" : study.visibility}</p><p style={{marginTop:12}}>Participants : {study.participants} · Observations : {study.observations}</p><p>À vérifier : {study.observations_to_review} · Rapports : {study.reports}</p></article>)}</section> : <section className="feature"><h3>Aucune étude pour le moment</h3><p>Commencez par créer votre premier programme pilote, choisir un secteur et inviter des entreprises volontaires.</p></section>}
    </>}
    <section className="feature pilot-dashboard-cta">
      <div><div className="eyebrow">Votre entreprise</div><h3>Profil de comparabilité</h3><p>Renseignez votre secteur, votre taille, votre implantation et vos repères économiques pour construire des groupes de comparaison pertinents.</p></div>
      <a className="btn pilot-cta-link" href="/dashboard/company">Compléter mon profil →</a>
    </section>
    <section className="feature pilot-dashboard-cta">
      <div><div className="eyebrow">Cohorte fondatrice</div><h3>Programme pilote GENESIS</h3><p>Recrutez des entreprises, suivez les invitations et recueillez les consentements avant les premiers calculs comparatifs.</p></div>
      <a className="btn pilot-cta-link" href="/dashboard/pilot">Ouvrir le Pilot Program →</a>
    </section>
    <section className="feature pilot-dashboard-cta" style={{marginTop:14}}>
      <div><div className="eyebrow">Référentiel métier</div><h3>Catalogue des secteurs & activités</h3><p>Explorez les 21 secteurs, leurs sous-secteurs, activités spécialisées et indicateurs de performance associés.</p></div>
      <a className="btn pilot-cta-link" href="/dashboard/catalogue">Explorer le catalogue →</a>
    </section>
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Session sécurisée Supabase</span></footer>
  </main>;
}
