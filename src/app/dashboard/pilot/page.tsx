"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Industry = { id: string; name: string; code: string };
type Program = {
  id: string; study_id: string; target_companies: number; consent_version: string;
  created_at: string; title: string; description: string | null; status: string;
  country_code: string | null; minimum_cohort_size: number;
};
type Participant = {
  id: string; participation_status: string; consent_to_aggregate: boolean;
  created_at: string; subject_name: string; legal_name: string | null;
  invitee_email: string | null; response_status: string | null;
  expires_at: string | null; responded_at: string | null;
};
type Consent = {
  id: string; invitee_email: string; participation_accepted: boolean;
  aggregate_consent: boolean; response_at: string; consent_version: string;
};

const statusNames: Record<string, string> = {
  draft: "Brouillon", collecting: "Collecte ouverte", analyzing: "Analyse",
  published: "Publié", archived: "Archivé", invited: "Invitation envoyée",
  active: "Participant confirmé", withdrawn: "Retiré", completed: "Terminé"
};

export default function PilotProgramPage() {
  const [userId, setUserId] = useState("");
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [participants, setParticipants] = useState<Record<string, Participant[]>>({});
  const [consents, setConsents] = useState<Record<string, Consent[]>>({});
  const [selectedProgram, setSelectedProgram] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [showProgramForm, setShowProgramForm] = useState(false);
  const [showCompanyForm, setShowCompanyForm] = useState(false);

  const [title, setTitle] = useState("Programme pilote GENESIS — Maroc");
  const [description, setDescription] = useState("Cohorte fondatrice d'entreprises marocaines volontaires pour tester le benchmark sectoriel.");
  const [industryId, setIndustryId] = useState("");
  const [periodStart, setPeriodStart] = useState("2026-01-01");
  const [periodEnd, setPeriodEnd] = useState("2026-12-31");
  const [targetCompanies, setTargetCompanies] = useState("10");

  const [companyName, setCompanyName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companySize, setCompanySize] = useState("small");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        window.location.assign("/");
        return;
      }
      setUserId(authData.user.id);

      const [industryResult, programResult] = await Promise.all([
        supabase.from("benchmark_industries").select("id,name,code").eq("active", true).order("name"),
        supabase.from("pilot_programs").select("id,study_id,target_companies,consent_version,created_at").order("created_at", { ascending: false })
      ]);
      if (industryResult.error) throw industryResult.error;
      if (programResult.error) throw programResult.error;
      const industryRows = (industryResult.data ?? []) as Industry[];
      setIndustries(industryRows);
      if (!industryId && industryRows.length) setIndustryId(industryRows[0].id);

      const hydrated: Program[] = [];
      const participantMap: Record<string, Participant[]> = {};
      const consentMap: Record<string, Consent[]> = {};
      for (const row of programResult.data ?? []) {
        const [studyResult, subjectResult, consentResult] = await Promise.all([
          supabase.from("benchmark_studies").select("title,description,status,country_code,minimum_cohort_size").eq("id", row.study_id).single(),
          supabase.from("benchmark_study_subjects").select("id,participation_status,consent_to_aggregate,created_at,benchmark_subjects(subject_name,legal_name),benchmark_invitations(invitee_email,response_status,expires_at,responded_at)").eq("study_id", row.study_id).order("created_at", { ascending: false }),
          supabase.from("pilot_consent_records").select("id,invitee_email,participation_accepted,aggregate_consent,response_at,consent_version").eq("program_id", row.id).order("response_at", { ascending: false })
        ]);
        if (studyResult.error) throw studyResult.error;
        if (subjectResult.error) throw subjectResult.error;
        if (consentResult.error) throw consentResult.error;
        const study = studyResult.data;
        hydrated.push({ ...row, ...study });
        participantMap[row.id] = (subjectResult.data ?? []).map((item: any) => {
          const subject = Array.isArray(item.benchmark_subjects) ? item.benchmark_subjects[0] : item.benchmark_subjects;
          const invitation = Array.isArray(item.benchmark_invitations) ? item.benchmark_invitations[0] : item.benchmark_invitations;
          return {
            id: item.id, participation_status: item.participation_status,
            consent_to_aggregate: item.consent_to_aggregate, created_at: item.created_at,
            subject_name: subject?.subject_name ?? "Entreprise",
            legal_name: subject?.legal_name ?? null,
            invitee_email: invitation?.invitee_email ?? null,
            response_status: invitation?.response_status ?? null,
            expires_at: invitation?.expires_at ?? null,
            responded_at: invitation?.responded_at ?? null
          };
        });
        consentMap[row.id] = (consentResult.data ?? []) as Consent[];
      }
      setPrograms(hydrated);
      setParticipants(participantMap);
      setConsents(consentMap);
      setSelectedProgram(current => hydrated.some(p => p.id === current) ? current : hydrated[0]?.id ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger le programme pilote.");
    } finally {
      setLoading(false);
    }
  }, [industryId]);

  useEffect(() => { void load(); }, [load]);

  const activeProgram = programs.find(p => p.id === selectedProgram) ?? programs[0];
  const activeParticipants = activeProgram ? participants[activeProgram.id] ?? [] : [];
  const activeConsents = activeProgram ? consents[activeProgram.id] ?? [] : [];
  const accepted = activeParticipants.filter(p => p.participation_status === "active" || p.participation_status === "completed").length;
  const aggregateOptIns = activeConsents.filter(c => c.participation_accepted && c.aggregate_consent).length;
  const progress = activeProgram ? Math.min(100, Math.round((accepted / activeProgram.target_companies) * 100)) : 0;

  async function createProgram(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const { data: study, error: studyError } = await supabase.from("benchmark_studies").insert({
        owner_id: userId, title: title.trim(), description: description.trim(),
        study_type: "sector", country_code: "MA", industry_id: industryId || null,
        period_start: periodStart || null, period_end: periodEnd || null,
        minimum_cohort_size: 10, visibility: "private", status: "collecting",
        methodology: { pilot_program: true, cohort_minimum: 10, country: "MA", consent_version: "pilot-consent-v1-2026-12" }
      }).select("id").single();
      if (studyError) throw studyError;
      const { error: programError } = await supabase.from("pilot_programs").insert({
        owner_id: userId, study_id: study.id, target_companies: Number(targetCompanies),
        consent_version: "pilot-consent-v1-2026-12"
      });
      if (programError) {
        await supabase.from("benchmark_studies").delete().eq("id", study.id);
        throw programError;
      }
      setShowProgramForm(false);
      setNotice("Programme pilote créé. La collecte est privée et le seuil de publication reste fixé à 10 entreprises.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création du programme impossible.");
    } finally { setBusy(false); }
  }

  async function addCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProgram) return;
    setBusy(true); setError(""); setNotice(""); setInviteLink("");
    try {
      const supabase = createClient();
      const { data: subject, error: subjectError } = await supabase.from("benchmark_subjects").insert({
        owner_id: userId, subject_name: companyName.trim(), legal_name: legalName.trim() || null,
        subject_type: "company", country_code: "MA", industry_id: industryId || null,
        size_band: companySize, currency: "MAD",
        metadata: { pilot_program: true, contact_name: contactName.trim(), contact_email: contactEmail.trim().toLowerCase() }
      }).select("id").single();
      if (subjectError) throw subjectError;

      const { data: studySubject, error: linkError } = await supabase.from("benchmark_study_subjects").insert({
        owner_id: userId, study_id: activeProgram.study_id, subject_id: subject.id,
        participant_role: "peer", participation_status: "invited", consent_to_aggregate: false
      }).select("id").single();
      if (linkError) {
        await supabase.from("benchmark_subjects").delete().eq("id", subject.id);
        throw linkError;
      }

      const { data: invitation, error: invitationError } = await supabase.rpc("benchmark_create_invitation", {
        p_study_subject_id: studySubject.id,
        p_invitee_email: contactEmail.trim().toLowerCase(),
        p_expiry_days: 14
      });
      if (invitationError) throw invitationError;
      const token = (invitation as { token?: string })?.token;
      if (!token) throw new Error("Invitation créée sans jeton de réponse. Contactez l'administrateur.");
      const url = `${window.location.origin}/pilot/respond?token=${encodeURIComponent(token)}`;
      setInviteLink(url);
      setCompanyName(""); setLegalName(""); setContactName(""); setContactEmail("");
      setShowCompanyForm(false);
      setNotice("Entreprise ajoutée. Le lien d'invitation est prêt à être partagé.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ajout de l'entreprise impossible.");
      await load();
    } finally { setBusy(false); }
  }

  async function copyInvite() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setNotice("Lien d'invitation copié. Envoyez-le au contact de l'entreprise.");
    } catch {
      setNotice("Copiez manuellement le lien affiché ci-dessous.");
    }
  }

  return <main className="shell">
    <header className="topbar">
      <Link className="brand" href="/dashboard"><span className="brandmark">G</span><span>GENESIS</span></Link>
      <span className="topnote">Programme pilote · Maroc</span>
      <Link className="status" href="/dashboard">← Tableau de bord</Link>
    </header>

    <div className="eyebrow">Pilot Program / Cohorte fondatrice</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em",marginBottom:8}}>Tester GENESIS dans le réel.</h1>
    <p className="lead">Recrutez des entreprises volontaires, recueillez leur consentement et suivez les réponses avant de produire un benchmark confidentiel.</p>

    {error && <p className="message" role="alert">{error}</p>}
    {notice && <p className="message" role="status">{notice}</p>}
    {inviteLink && <section className="feature pilot-invite"><h3>Lien d'invitation à transmettre</h3><p>{inviteLink}</p><button className="btn" type="button" onClick={copyInvite}>Copier le lien</button></section>}

    <div className="sectionhead">
      <div><h2>Vue pilote</h2><p>Vos programmes et leurs participants</p></div>
      <button className="btn pilot-small-btn" type="button" onClick={() => setShowProgramForm(v => !v)}>＋ Nouveau programme</button>
    </div>

    {showProgramForm && <form className="authcard pilot-wide-form" onSubmit={createProgram}>
      <h2>Créer un programme pilote</h2>
      <p>Un programme ouvre une étude sectorielle privée et fixe le seuil de confidentialité à 10 entreprises minimum.</p>
      <label className="field">Nom du programme</label>
      <input required value={title} onChange={e=>setTitle(e.target.value)} maxLength={120}/>
      <label className="field">Description</label>
      <textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3}/>
      <div className="pilot-form-grid">
        <div><label className="field">Secteur</label><select value={industryId} onChange={e=>setIndustryId(e.target.value)} required><option value="">Choisir un secteur</option>{industries.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
        <div><label className="field">Objectif d'entreprises</label><input type="number" min="2" max="100" value={targetCompanies} onChange={e=>setTargetCompanies(e.target.value)} required/></div>
        <div><label className="field">Début de la période</label><input type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)}/></div>
        <div><label className="field">Fin de la période</label><input type="date" value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)}/></div>
      </div>
      <p className="pilot-hint">Pays de référence : Maroc · Devise des entreprises : MAD · Cohorte minimale : 10.</p>
      <button className="btn" disabled={busy}>{busy ? "Création…" : "Créer le programme"}</button>
    </form>}

    {loading ? <p className="lead">Chargement du programme pilote…</p> : programs.length === 0 ? <section className="feature"><h3>Aucun programme pilote</h3><p>Créez le premier programme pour commencer à recruter des entreprises volontaires.</p></section> : <>
      <div className="pilot-program-tabs">{programs.map(p=><button key={p.id} className={p.id===activeProgram?.id?"pilot-tab active":"pilot-tab"} onClick={()=>setSelectedProgram(p.id)}>{p.title}</button>)}</div>
      {activeProgram && <>
        <section className="grid pilot-stats">
          <article className="tile"><div className="num">{activeParticipants.length}</div><h3>Entreprises invitées</h3><p>Objectif : {activeProgram.target_companies}</p></article>
          <article className="tile"><div className="num">{accepted}</div><h3>Participations acceptées</h3><p>{progress}% de l'objectif de recrutement</p></article>
          <article className="tile"><div className="num">{aggregateOptIns}</div><h3>Consentements d'agrégation</h3><p>Accord explicite enregistré</p></article>
        </section>
        <section className="feature pilot-progress">
          <div className="pilot-progress-head"><div><h3>{activeProgram.title}</h3><p>{statusNames[activeProgram.status] ?? activeProgram.status} · Maroc · Cohorte minimale : {activeProgram.minimum_cohort_size}</p></div><span>{accepted}/{activeProgram.target_companies}</span></div>
          <div className="pilot-progress-track"><span style={{width:`${progress}%`}}/></div>
          <p>Les résultats comparatifs ne seront pas publiables avant d'atteindre le seuil de cohorte et de vérifier la qualité des observations.</p>
        </section>

        <div className="sectionhead">
          <div><h2>Entreprises participantes</h2><p>Contacts, invitations et réponses</p></div>
          <button className="btn pilot-small-btn" type="button" onClick={()=>setShowCompanyForm(v=>!v)}>＋ Ajouter une entreprise</button>
        </div>

        {showCompanyForm && <form className="authcard pilot-wide-form" onSubmit={addCompany}>
          <h2>Inviter une entreprise</h2>
          <p>Ajoutez les coordonnées professionnelles du contact. Le lien de réponse sera généré après enregistrement.</p>
          <label className="field">Nom de l'entreprise</label><input required value={companyName} onChange={e=>setCompanyName(e.target.value)} maxLength={160}/>
          <label className="field">Raison sociale (facultatif)</label><input value={legalName} onChange={e=>setLegalName(e.target.value)} maxLength={200}/>
          <div className="pilot-form-grid">
            <div><label className="field">Nom du contact</label><input required value={contactName} onChange={e=>setContactName(e.target.value)} maxLength={120}/></div>
            <div><label className="field">E-mail professionnel</label><input required type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} maxLength={254}/></div>
            <div><label className="field">Taille de l'entreprise</label><select value={companySize} onChange={e=>setCompanySize(e.target.value)}><option value="micro">Micro</option><option value="small">Petite</option><option value="medium">Moyenne</option><option value="large">Grande</option><option value="enterprise">Entreprise</option></select></div>
          </div>
          <p className="pilot-hint">L'invitation expire après 14 jours. Le participant choisit séparément s'il autorise l'agrégation de ses données.</p>
          <button className="btn" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer et générer l'invitation"}</button>
        </form>}

        <section className="pilot-list">
          {activeParticipants.length === 0 ? <div className="feature"><h3>Votre cohorte est vide</h3><p>Ajoutez votre première entreprise volontaire. Vous pourrez lui transmettre son lien de consentement.</p></div> :
          activeParticipants.map(person=><article className="pilot-person" key={person.id}>
            <div><strong>{person.subject_name}</strong><p>{person.invitee_email ?? "Invitation en préparation"}</p><small>{person.legal_name ?? "Entreprise marocaine"}</small></div>
            <div className="pilot-person-status"><span className="status"><i/>{statusNames[person.participation_status] ?? person.participation_status}</span><small>{person.response_status === "accepted" ? (person.consent_to_aggregate ? "Agrégation autorisée" : "Participation seule") : person.response_status === "declined" ? "Invitation refusée" : person.expires_at ? `Expire le ${new Date(person.expires_at).toLocaleDateString("fr-FR")}` : "En attente"}</small></div>
          </article>)}
        </section>
        <div className="sectionhead"><div><h2>Registre de consentement</h2><p>Journal des réponses, version du texte et autorisation d'agrégation</p></div></div>
        <section className="pilot-list">
          {activeConsents.length === 0 ? <div className="feature"><p>Aucune réponse enregistrée pour le moment.</p></div> : activeConsents.map(c=><article className="pilot-person" key={c.id}>
            <div><strong>{c.invitee_email}</strong><p>{new Date(c.response_at).toLocaleString("fr-FR")}</p><small>Version : {c.consent_version}</small></div>
            <div className="pilot-person-status"><span className="status"><i/>{c.participation_accepted?"Participation acceptée":"Participation refusée"}</span><small>{c.aggregate_consent?"Agrégation autorisée":"Agrégation non autorisée"}</small></div>
          </article>)}
        </section>
      </>}
    </>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Programme pilote privé · Consentement traçable</span></footer>
  </main>;
}
