"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function InvitationResponse() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [aggregateConsent, setAggregateConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [finished, setFinished] = useState(false);
  const [portalLink, setPortalLink] = useState("");

  async function respond(accept: boolean, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!token || token.length < 32) {
      setMessage("Ce lien d'invitation est incomplet ou invalide.");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("benchmark_respond_invitation", {
        p_token: token,
        p_accept_participation: accept,
        p_consent_to_aggregate: accept ? aggregateConsent : false
      });
      if (error) throw error;
      const result = data as { status?: string };
      if (result.status === "accepted") {
        const { data: portalData, error: portalError } = await supabase.rpc("benchmark_issue_participant_portal_token", {
          p_invitation_token: token
        });
        const accessToken = (portalData as { access_token?: string } | null)?.access_token;
        if (portalError || !accessToken) {
          setMessage("Votre participation est confirmée et votre consentement est enregistré. L'accès de collecte n'a pas pu être créé automatiquement ; contactez le responsable du programme.");
        } else {
          setPortalLink(`${window.location.origin}/pilot/submit?access=${encodeURIComponent(accessToken)}`);
          setMessage("Votre participation est confirmée. Votre choix concernant l'agrégation a été enregistré.");
        }
      } else {
        setMessage("Votre refus a été enregistré. Merci d'avoir répondu à l'invitation.");
      }
      setFinished(true);
      window.history.replaceState(null, "", "/pilot/respond");
    } catch (e) {
      // If the invitation was already accepted, let the invitee recover their
      // participant portal from the original invitation link.
      const supabase = createClient();
      const { data: portalData, error: portalError } = await supabase.rpc("benchmark_issue_participant_portal_token", {
        p_invitation_token: token
      });
      const accessToken = (portalData as { access_token?: string } | null)?.access_token;
      if (!portalError && accessToken) {
        setPortalLink(`${window.location.origin}/pilot/submit?access=${encodeURIComponent(accessToken)}`);
        setMessage("Votre invitation avait déjà été acceptée. Voici un nouvel accès sécurisé à votre espace de collecte.");
        setFinished(true);
        window.history.replaceState(null, "", "/pilot/respond");
      } else {
        setMessage(e instanceof Error ? e.message : "La réponse n'a pas pu être enregistrée. Le lien est peut-être expiré ou déjà utilisé.");
      }
    } finally { setBusy(false); }
  }

  return <main className="shell">
    <header className="topbar"><a className="brand" href="/"><span className="brandmark">G</span><span>GENESIS</span></a><span className="topnote">Invitation au programme pilote</span></header>
    <section className="authcard pilot-consent-card">
      <div className="eyebrow">GENESIS Benchmark · Maroc</div>
      <h1 style={{fontFamily:"Manrope",fontSize:34,letterSpacing:"-.04em",margin:"14px 0"}}>Votre participation compte.</h1>
      <p>Vous êtes invité(e) à participer à un programme pilote de benchmarking destiné à tester des indicateurs de performance entre entreprises.</p>
      <div className="pilot-consent-copy">
        <h3>Votre confidentialité</h3>
        <p>Vos informations individuelles restent privées dans l'espace du programme. Les comparaisons agrégées ne peuvent être produites qu'après vérification des données et atteinte du seuil minimal de cohorte (10 entreprises pour ce pilote). Aucune donnée nominative ne sera affichée dans un résultat agrégé.</p>
        <p>Vous pouvez accepter la participation sans autoriser l'utilisation de vos données dans les agrégats. Votre choix est enregistré avec la version du consentement et la date de réponse.</p>
      </div>
      {!finished && <form onSubmit={e=>respond(true,e)}>
        <label className="pilot-consent-check">
          <input type="checkbox" checked={aggregateConsent} onChange={e=>setAggregateConsent(e.target.checked)}/>
          <span>J'autorise séparément l'utilisation de mes données vérifiées dans des résultats statistiques agrégés et anonymisés.</span>
        </label>
        <button className="btn" disabled={busy || !token}>{busy?"Enregistrement…":"Accepter la participation"}</button>
        <button className="pilot-decline" type="button" disabled={busy || !token} onClick={()=>void respond(false)}>Je décline l'invitation</button>
      </form>}
      {message && <p className="message" role="status">{message}</p>}
      {finished && (portalLink ? <section className="pilot-portal-next"><h3>Étape suivante : transmettre vos indicateurs</h3><p>Votre espace sécurisé de collecte est prêt. Le lien est valable 30 jours et ne donne accès qu'aux données de votre entreprise.</p><a className="btn" href={portalLink}>Accéder à mon espace de collecte →</a></section> : <p className="pilot-hint">Vous pouvez fermer cette page. Votre réponse a été transmise au responsable du programme.</p>)}
      {!token && <p className="message" role="alert">Aucun jeton d'invitation n'a été fourni dans le lien.</p>}
    </section>
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Mesure · Confidentialité · Progrès</span></footer>
  </main>;
}

export default function PilotInvitationPage() {
  return <Suspense fallback={<main className="shell"><p className="lead">Chargement de l'invitation…</p></main>}><InvitationResponse/></Suspense>;
}
