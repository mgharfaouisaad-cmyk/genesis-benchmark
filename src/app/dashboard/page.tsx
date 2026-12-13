"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Summary = { study_count?: number; participant_count?: number; observation_count?: number; report_count?: number; studies?: Array<Record<string, unknown>> };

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
        if (active) setSummary((data ?? {}) as Summary);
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
    ["Études", summary?.study_count ?? 0],
    ["Participants", summary?.participant_count ?? 0],
    ["Observations", summary?.observation_count ?? 0],
    ["Rapports", summary?.report_count ?? 0],
  ];

  return <main className="shell">
    <header className="topbar"><a className="brand" href="/"><span className="brandmark">G</span><span>GENESIS</span></a><span className="topnote">Espace Benchmark</span><button onClick={signOut} className="status" style={{background:"transparent",cursor:"pointer"}}>Déconnexion</button></header>
    <div className="eyebrow">Votre espace de pilotage</div><h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em"}}>Bonjour, bienvenue.</h1><p className="lead">{email}</p>
    <div className="sectionhead"><div><h2>Vue d'ensemble</h2><p>Indicateurs de votre espace privé</p></div></div>
    {loading ? <p className="lead">Chargement de vos données…</p> : <section className="grid">{cards.map(([label,value])=><article className="tile" key={label}><div className="num">{value}</div><h3>{label}</h3><p>Données associées à votre compte</p></article>)}</section>}
    {error && <p className="message" role="alert">{error}</p>}
    {!loading && summary && <section className="feature" style={{marginTop:16}}><h3>Vos études</h3><p>{summary.study_count ? "Vos études sont prises en compte dans les indicateurs ci-dessus." : "Aucune étude n'est encore associée à votre espace. Vous pourrez commencer dès que le parcours de création sera activé."}</p></section>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Session sécurisée Supabase</span></footer>
  </main>;
}
