"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function Home() {
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Session introuvable après connexion.");
      const { data: companies, error: companyError } = await supabase
        .from("benchmark_subjects")
        .select("id")
        .eq("owner_id", user.id)
        .eq("subject_type", "company")
        .limit(1);
      if (companyError) throw companyError;
      setMessage("Connexion réussie. Votre session sécurisée est active.");
      window.location.assign(companies?.length ? "/dashboard" : "/dashboard/company");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Connexion impossible. Vérifiez vos identifiants.");
    } finally { setBusy(false); }
  }

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href="/"><span className="brandmark">G</span><span>GENESIS</span></a>
      <span className="topnote">Benchmark intelligence platform</span>
      <div style={{display:"flex",gap:10,alignItems:"center"}}><Link href="/signup" className="status">Créer un compte</Link><span className="status"><i/> Plateforme en préparation</span></div>
    </header>
    <section className="hero">
      <div>
        <div className="eyebrow">Beyond comparison · Towards performance</div>
        <h1>La performance prend une <span>nouvelle dimension.</span></h1>
        <p className="lead">GENESIS Benchmark transforme les données de performance en repères fiables. Comparez votre organisation à des groupes pertinents, identifiez vos écarts et prenez de meilleures décisions — dans un cadre conçu pour protéger la confidentialité de chaque participant.</p>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="orbit"><span className="orb-dot one"/><span className="orb-dot two"/><span className="orb-dot three"/></div><div className="core">G</div></div>
    </section>
    <div className="sectionhead"><div><h2>Une intelligence comparative, structurée</h2><p>Les fondations du produit GENESIS Benchmark</p></div></div>
    <section className="grid">
      <article className="tile"><div className="num">01</div><h3>Mesurer avec méthode</h3><p>Un catalogue de métriques documentées, avec définitions, formules et règles de comparaison explicites.</p></article>
      <article className="tile"><div className="num">02</div><h3>Comparer en confiance</h3><p>Des cohortes protégées par des seuils de confidentialité. Aucune donnée individuelle exposée dans les résultats publics.</p></article>
      <article className="tile"><div className="num">03</div><h3>Décider avec clarté</h3><p>Scores, percentiles et rapports structurés pour transformer les observations en axes de progrès.</p></article>
    </section>
    <section className="bottom">
      <article className="feature"><div className="symbol">✳</div><h3>Une approche internationale</h3><p>Une taxonomie sectorielle structurée autour de la classification ISIC, conçue pour évoluer vers des comparaisons multi-pays et multi-secteurs.</p></article>
      <article className="feature"><div className="symbol">⌁</div><h3>La confidentialité par conception</h3><p>Accès privé aux études, consentement explicite à l'agrégation et publication conditionnée par une taille minimale de cohorte.</p></article>
    </section>
    <div className="sectionhead"><div><h2>Espace membre</h2><p>Accédez à votre environnement sécurisé</p></div></div>
    <form className="authcard" onSubmit={signIn}>
      <h2>Connexion à GENESIS</h2><p>Connectez-vous avec votre compte pour retrouver vos études et vos analyses.</p>
      <label className="field" htmlFor="email">Adresse e-mail</label><input id="email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@entreprise.com"/>
      <label className="field" htmlFor="password">Mot de passe</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Votre mot de passe"/>
      <button className="btn" disabled={busy}>{busy ? "Connexion…" : "Accéder à mon espace"}</button>
      {message && <p className="message" role="status">{message}</p>}
      <p style={{marginTop:18}}>Nouveau sur GENESIS ? <Link href="/signup" style={{color:"var(--accent)",fontWeight:700}}>Créer mon compte</Link></p>
    </form>
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Mesure · Confidentialité · Progrès</span></footer>
  </main>;
}
