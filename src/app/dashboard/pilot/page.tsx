"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Industry = { id: string; name: string; code: string; parent_id: string | null; node_type: "sector" | "subsector" | "activity" | "profession"; localized_names: Record<string,string> | null };
const industryLabels: Record<string, string> = {
  isic_r4_a: "Agriculture, élevage, forêt et pêche",
  isic_r4_b: "Industries extractives et mines",
  isic_r4_c: "Industrie manufacturière",
  isic_r4_d: "Électricité, gaz et énergie",
  isic_r4_e: "Eau, assainissement et gestion des déchets",
  isic_r4_f: "Construction et BTP",
  isic_r4_g: "Commerce et réparation automobile",
  isic_r4_h: "Transport et entreposage",
  isic_r4_i: "Hébergement, restauration et tourisme",
  isic_r4_j: "Information, communication et numérique",
  isic_r4_k: "Banque, finance et assurance",
  isic_r4_l: "Immobilier et activités foncières",
  isic_r4_m: "Conseil, ingénierie et services professionnels",
  isic_r4_n: "Services administratifs et soutien aux entreprises",
  isic_r4_o: "Administration publique et défense",
  isic_r4_p: "Éducation et formation",
  isic_r4_q: "Santé et action sociale",
  isic_r4_r: "Culture, loisirs et divertissement",
  isic_r4_s: "Autres services",
  isic_r4_t: "Services domestiques et activités des ménages",
  isic_r4_u: "Organisations et organismes extraterritoriaux"
};
const industryLabel = (industry: Industry) => industry.localized_names?.fr ?? industryLabels[industry.code] ?? industry.name;
type Metric = { id: string; metric_code: string; name: string; category: string; unit: string; value_type: string; direction: string; target_min: number | null; target_max: number | null; description: string | null; metadata?: Record<string, unknown> };
type IndustryMetricMap = { industry_id: string; metric_id: string; relevance: string; required_for_profile: boolean; methodology_note: string | null };
const metricLabels: Record<string, string> = {
  customer_acquisition_cost: "Coût d’acquisition client", customer_retention_pct: "Taux de fidélisation client",
  current_ratio: "Ratio de liquidité générale", gross_margin_pct: "Marge brute", net_margin_pct: "Marge nette",
  operating_expense_ratio_pct: "Poids des charges d’exploitation", operating_margin_pct: "Marge opérationnelle",
  revenue_growth_pct: "Croissance du chiffre d’affaires", employee_turnover_pct: "Taux de rotation du personnel",
  revenue_per_employee: "Chiffre d’affaires par ETP"
};
const metricDescriptions: Record<string, string> = {
  customer_acquisition_cost: "Dépenses commerciales et marketing divisées par le nombre de nouveaux clients acquis sur la période.",
  customer_retention_pct: "Part des clients présents au début de la période qui sont toujours clients à la fin, hors nouveaux clients.",
  current_ratio: "Actifs à court terme divisés par les dettes à court terme. Mesure la capacité à honorer les échéances proches.",
  gross_margin_pct: "Marge brute divisée par le chiffre d’affaires. Elle mesure ce qu’il reste après les coûts directs de production ou d’achat.",
  net_margin_pct: "Résultat net divisé par le chiffre d’affaires.",
  operating_expense_ratio_pct: "Charges d’exploitation divisées par le chiffre d’affaires.",
  operating_margin_pct: "Résultat opérationnel divisé par le chiffre d’affaires.",
  revenue_growth_pct: "Variation du chiffre d’affaires par rapport à la période comparable précédente.",
  employee_turnover_pct: "Départs de salariés divisés par l’effectif moyen de la période.",
  revenue_per_employee: "Chiffre d’affaires divisé par le nombre moyen d’équivalents temps plein (ETP)."
};
const metricCategoryLabels: Record<string, string> = { customer: "Clients", financial: "Finance", people: "Ressources humaines", productivity: "Productivité" };
const metricUnitLabels: Record<string, string> = { currency_per_customer: "devise / client", currency_per_fte: "devise / ETP", ratio: "ratio" };
const metricLabel = (metric: Metric) => metricLabels[metric.metric_code] ?? metric.name;
const metricDescription = (metric: Metric) => metricDescriptions[metric.metric_code] ?? metric.description ?? "Définition non renseignée.";
const metricCategoryLabel = (category: string) => metricCategoryLabels[category] ?? category;
const metricUnitLabel = (unit: string) => metricUnitLabels[unit] ?? unit;
type Program = {
  id: string; study_id: string; target_companies: number; consent_version: string;
  created_at: string; title: string; description: string | null; status: string;
  country_code: string | null; minimum_cohort_size: number; industry_id: string | null;
  period_start: string | null; period_end: string | null;
};
type CompanyProfileOption = { id: string; subject_name: string; legal_name: string | null; industry_id: string | null; country_code: string | null; size_band: string | null; currency: string; city: string | null; region: string | null; employee_count: number | null; revenue_band: string | null };
type ComparisonEligibility = { study_subject_id: string; subject_id: string; subject_name: string; participation_status: string; consent_to_aggregate: boolean; profile_completion_pct: number; compatible_for_comparison: boolean; eligibility_reasons: string[]; comparison_dimensions: Record<string, unknown> };
type Participant = {
  id: string; participation_status: string; consent_to_aggregate: boolean;
  created_at: string; subject_name: string; legal_name: string | null;
  invitee_email: string | null; response_status: string | null;
  expires_at: string | null; responded_at: string | null;
  invitation_id: string | null; revoked_at: string | null;
};
type Consent = {
  id: string; invitee_email: string; participation_accepted: boolean;
  aggregate_consent: boolean; response_at: string; consent_version: string;
};
type Readiness = { study_status: string; privacy_threshold: number; participants_total: number; participants_active_or_completed: number; participants_with_aggregate_consent: number; pending_invitations: number; observations_total: number; observations_verified: number; observations_unverified: number; observations_rejected: number; eligible_metric_cohorts: number; aggregation_ready: boolean; scoring_ready: boolean; reporting_stage_reached: boolean; ready_for_publication: boolean; blockers: string[] };
type Observation = {
  id: string; study_subject_id: string; metric_id: string; numeric_value: number | null;
  period_start: string; period_end: string; verification_status: string;
  source_title: string | null; source_url: string | null; verification_note: string | null;
  created_at: string;
};

const statusNames: Record<string, string> = {
  draft: "Brouillon", collecting: "Collecte ouverte", analyzing: "Analyse",
  published: "Publié", archived: "Archivé", invited: "Invitation envoyée",
  active: "Participant confirmé", withdrawn: "Retiré", completed: "Terminé",
  unverified: "À vérifier", verified: "Vérifiée", rejected: "Rejetée"
};
const eligibilityReasonNames: Record<string,string> = {
  participation_not_accepted: "Participation non confirmée",
  aggregation_consent_missing: "Consentement à l’agrégation manquant",
  industry_mismatch: "Activité différente de celle de l’étude",
  country_mismatch: "Pays différent de celui de l’étude",
  company_size_missing: "Taille de l’entreprise manquante",
  company_profile_missing: "Profil entreprise non renseigné",
  profile_dimensions_incomplete: "Profil de comparabilité incomplet"
};
const blockerNames: Record<string, string> = {
  aggregation_opt_in_required: "L’étude doit autoriser les résultats agrégés.",
  minimum_consented_cohort_not_reached: "Le nombre d’entreprises ayant accepté l’agrégation est inférieur au seuil.",
  observations_require_review: "Des observations attendent encore une vérification.",
  no_publishable_metric_cohort: "Aucun indicateur ne possède encore une cohorte publiable.",
  study_not_in_analysis_stage: "La collecte doit être clôturée avant l’analyse."
};
const directionNames: Record<string, string> = {
  higher_is_better: "Plus élevé = mieux", lower_is_better: "Plus faible = mieux",
  target_range: "Zone cible", informational: "Informatif"
};
const metricScoringNote = (metric: Metric) => metric.direction === "target_range" && (metric.target_min === null || metric.target_max === null)
  ? "Plage cible non définie : le percentile et la médiane restent consultables, mais aucun score de performance sur 100 ne sera calculé tant qu’une cible sectorielle n’aura pas été validée."
  : `Sens de lecture : ${directionNames[metric.direction] ?? "À documenter"}.`;

export default function PilotProgramPage() {
  const [userId, setUserId] = useState("");
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [industryMetricMaps, setIndustryMetricMaps] = useState<IndustryMetricMap[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [companyProfiles, setCompanyProfiles] = useState<CompanyProfileOption[]>([]);
  const [selectedCompanySubjectId, setSelectedCompanySubjectId] = useState("");
  const [comparisonEligibility, setComparisonEligibility] = useState<ComparisonEligibility[]>([]);
  const [participants, setParticipants] = useState<Record<string, Participant[]>>({});
  const [consents, setConsents] = useState<Record<string, Consent[]>>({});
  const [observations, setObservations] = useState<Record<string, Observation[]>>({});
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
  const [sectorId, setSectorId] = useState("");
  const [subsectorId, setSubsectorId] = useState("");
  const [periodStart, setPeriodStart] = useState("2026-01-01");
  const [periodEnd, setPeriodEnd] = useState("2026-12-31");
  const [targetCompanies, setTargetCompanies] = useState("10");

  const [companyName, setCompanyName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [companySize, setCompanySize] = useState("small");

  const [selectedParticipantId, setSelectedParticipantId] = useState("");
  const [selectedMetricId, setSelectedMetricId] = useState("");
  const [observationValue, setObservationValue] = useState("");
  const [observationPeriodStart, setObservationPeriodStart] = useState("2026-01-01");
  const [observationPeriodEnd, setObservationPeriodEnd] = useState("2026-12-31");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [engineResult, setEngineResult] = useState<{ scoring?: { scores_created?: number }; aggregation?: { slices_written?: number; slices_below_threshold?: number }; report_id?: string } | null>(null);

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

      const [industryResult, programResult, metricResult, industryMetricResult, companyResult] = await Promise.all([
        supabase.from("benchmark_industries").select("id,name,code,parent_id,node_type,localized_names").eq("active", true).order("name"),
        supabase.from("pilot_programs").select("id,study_id,target_companies,consent_version,created_at").order("created_at", { ascending: false }),
        supabase.from("benchmark_metric_catalog").select("id,metric_code,name,category,unit,value_type,direction,target_min,target_max,description,metadata").eq("active", true).order("category").order("name"),
        supabase.from("benchmark_industry_metric_map").select("industry_id,metric_id,relevance,required_for_profile,methodology_note").eq("active", true),
        supabase.from("benchmark_subjects").select("id,subject_name,legal_name,industry_id,country_code,size_band,currency").eq("subject_type","company").order("created_at",{ascending:false})
      ]);
      if (industryResult.error) throw industryResult.error;
      const industryRows = (industryResult.data ?? []) as Industry[];
      setIndustries(industryRows);
      if (programResult.error) throw programResult.error;
      if (metricResult.error) throw metricResult.error;
      if (industryMetricResult.error) throw industryMetricResult.error;
      if (companyResult.error) throw companyResult.error;
      const rawCompanies = companyResult.data ?? [];
      if (rawCompanies.length) {
        const profileResult = await supabase.from("benchmark_subject_profiles").select("subject_id,city,region,employee_count,revenue_band").in("subject_id", rawCompanies.map((company: any) => company.id));
        if (profileResult.error) throw profileResult.error;
        const profileBySubject = new Map((profileResult.data ?? []).map((profile: any) => [profile.subject_id, profile]));
        setCompanyProfiles(rawCompanies.filter((company: any) => profileBySubject.has(company.id)).map((company: any) => ({ ...company, ...(profileBySubject.get(company.id) as object) })) as CompanyProfileOption[]);
      } else setCompanyProfiles([]);
      const metricRows = (metricResult.data ?? []) as Metric[];
      setMetrics(metricRows);
      setIndustryMetricMaps((industryMetricResult.data ?? []) as IndustryMetricMap[]);
      const firstSector = industryRows.find(i => i.node_type === "sector");
      const firstSubsector = firstSector ? industryRows.find(i => i.parent_id === firstSector.id && i.node_type === "subsector") : undefined;
      const firstActivity = firstSubsector ? industryRows.find(i => i.parent_id === firstSubsector.id && i.node_type === "activity") : undefined;
      if (firstSector) setSectorId(current => current || firstSector.id);
      if (firstSubsector) setSubsectorId(current => current || firstSubsector.id);
      if (firstActivity || firstSubsector || firstSector) setIndustryId(current => current || (firstActivity ?? firstSubsector ?? firstSector)!.id);
      if (metricRows.length) setSelectedMetricId(current => current || metricRows[0].id);

      const hydrated: Program[] = [];
      const participantMap: Record<string, Participant[]> = {};
      const consentMap: Record<string, Consent[]> = {};
      const observationMap: Record<string, Observation[]> = {};
      for (const row of programResult.data ?? []) {
        const [studyResult, subjectResult, consentResult] = await Promise.all([
          supabase.from("benchmark_studies").select("title,description,status,country_code,minimum_cohort_size,industry_id,period_start,period_end").eq("id", row.study_id).single(),
          supabase.from("benchmark_study_subjects").select("id,participation_status,consent_to_aggregate,created_at,benchmark_subjects(subject_name,legal_name),benchmark_invitations(id,invitee_email,response_status,expires_at,responded_at,revoked_at)").eq("study_id", row.study_id).order("created_at", { ascending: false }),
          supabase.from("pilot_consent_records").select("id,invitee_email,participation_accepted,aggregate_consent,response_at,consent_version").eq("program_id", row.id).order("response_at", { ascending: false })
        ]);
        if (studyResult.error) throw studyResult.error;
        if (subjectResult.error) throw subjectResult.error;
        if (consentResult.error) throw consentResult.error;
        const study = studyResult.data;
        hydrated.push({ ...row, ...study });
        const people = (subjectResult.data ?? []).map((item: any) => {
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
            responded_at: invitation?.responded_at ?? null,
            invitation_id: invitation?.id ?? null,
            revoked_at: invitation?.revoked_at ?? null
          } as Participant;
        });
        participantMap[row.id] = people;
        consentMap[row.id] = (consentResult.data ?? []) as Consent[];
        const subjectIds = people.map(person => person.id);
        if (subjectIds.length) {
          const observationResult = await supabase.from("benchmark_observations")
            .select("id,study_subject_id,metric_id,numeric_value,period_start,period_end,verification_status,source_title,source_url,verification_note,created_at")
            .in("study_subject_id", subjectIds).order("created_at", { ascending: false });
          if (observationResult.error) throw observationResult.error;
          observationMap[row.id] = (observationResult.data ?? []) as Observation[];
        } else {
          observationMap[row.id] = [];
        }
      }
      setPrograms(hydrated);
      setParticipants(participantMap);
      setConsents(consentMap);
      setObservations(observationMap);
      setSelectedProgram(current => hydrated.some(p => p.id === current) ? current : hydrated[0]?.id ?? "");
      const firstActive = Object.values(participantMap).flat().find(p => p.participation_status === "active");
      if (firstActive) setSelectedParticipantId(current => current || firstActive.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger le programme pilote.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selectedSector = industries.find(i => i.id === sectorId);
  const availableSubsectors = industries.filter(i => i.parent_id === sectorId && i.node_type === "subsector");
  const selectedSubsector = industries.find(i => i.id === subsectorId);
  const availableActivities = industries.filter(i => i.parent_id === subsectorId && i.node_type === "activity");
  const activeProgram = programs.find(p => p.id === selectedProgram) ?? programs[0];
  const activeParticipants = activeProgram ? participants[activeProgram.id] ?? [] : [];
  const matchingCompanyProfiles = companyProfiles.filter(company => {
    if (company.country_code !== activeProgram?.country_code) return false;
    let node = industries.find(item => item.id === company.industry_id) ?? null;
    while (node) {
      if (node.id === activeProgram?.industry_id) return true;
      node = industries.find(item => item.id === node?.parent_id) ?? null;
    }
    return false;
  });

  useEffect(() => {
    setReadiness(null);
    setEngineResult(null);
    setComparisonEligibility([]);
    setSelectedCompanySubjectId("");
    if (activeProgram?.period_start) setObservationPeriodStart(activeProgram.period_start);
    if (activeProgram?.period_end) setObservationPeriodEnd(activeProgram.period_end);
  }, [activeProgram?.id, activeProgram?.period_start, activeProgram?.period_end]);

  useEffect(() => {
    const firstActive = activeParticipants.find(person => person.participation_status === "active" || person.participation_status === "completed");
    if (!activeParticipants.some(person => person.id === selectedParticipantId && (person.participation_status === "active" || person.participation_status === "completed"))) {
      setSelectedParticipantId(firstActive?.id ?? "");
    }
  }, [activeProgram?.id, activeParticipants, selectedParticipantId]);

  const activeConsents = activeProgram ? consents[activeProgram.id] ?? [] : [];
  const activeObservations = activeProgram ? observations[activeProgram.id] ?? [] : [];
  const acceptedPeople = activeParticipants.filter(p => p.participation_status === "active" || p.participation_status === "completed");
  const accepted = acceptedPeople.length;
  const aggregateOptIns = activeConsents.filter(c => c.participation_accepted && c.aggregate_consent).length;
  const pendingReview = activeObservations.filter(o => o.verification_status === "unverified").length;
  const progress = activeProgram ? Math.min(100, Math.round((accepted / activeProgram.target_companies) * 100)) : 0;
  const metricById = new Map(metrics.map(metric => [metric.id, metric]));
  const industryScopeIds = new Set<string>();
  let scopeNode = industries.find(i => i.id === industryId) ?? null;
  while (scopeNode) {
    industryScopeIds.add(scopeNode.id);
    scopeNode = industries.find(i => i.id === scopeNode?.parent_id) ?? null;
  }
  const mappedMetricIds = new Set(industryMetricMaps.filter(m => industryScopeIds.has(m.industry_id)).map(m => m.metric_id));
  const availableMetrics = metrics.filter(m => m.metadata?.scope !== "sector_specific" || mappedMetricIds.has(m.id));
  const availableMetricSignature = availableMetrics.map(m => m.id).join("|");
  useEffect(() => {
    if (!availableMetrics.some(m => m.id === selectedMetricId)) {
      setSelectedMetricId(availableMetrics[0]?.id ?? "");
    }
  }, [availableMetricSignature, selectedMetricId]);
  const selectedMetric = availableMetrics.find(metric => metric.id === selectedMetricId);
  const participantById = new Map(activeParticipants.map(person => [person.id, person]));

  async function createProgram(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (periodStart && periodEnd && periodStart > periodEnd) {
      setError("La fin de période doit être postérieure ou égale au début.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const { data: study, error: studyError } = await supabase.from("benchmark_studies").insert({
        owner_id: userId, title: title.trim(), description: description.trim(),
        study_type: "sector", country_code: "MA", industry_id: industryId || null,
        period_start: periodStart || null, period_end: periodEnd || null,
        minimum_cohort_size: 10, visibility: "aggregated", status: "collecting",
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
      setNotice("Programme créé : les données individuelles restent privées ; seuls des résultats agrégés anonymisés pourront être publiés après consentement, vérification et seuil minimal de 10 entreprises.");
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
      const { data, error: participantError } = await supabase.rpc("benchmark_add_pilot_participant_v2", {
        p_program_id: activeProgram.id,
        p_existing_subject_id: selectedCompanySubjectId || null,
        p_subject_name: companyName.trim(),
        p_legal_name: legalName.trim() || null,
        p_contact_name: contactName.trim(),
        p_contact_email: contactEmail.trim().toLowerCase(),
        p_size_band: companySize
      });
      if (participantError) throw participantError;
      const result = data as {
        subject_id: string;
        study_subject_id: string;
        invitation: { token?: string; expires_at?: string; email?: string };
      };
      const token = result?.invitation?.token;
      if (!token) throw new Error("Invitation créée sans jeton de réponse. Contactez l'administrateur.");
      const url = `${window.location.origin}/pilot/respond?token=${encodeURIComponent(token)}`;
      setInviteLink(url);
      setCompanyName(""); setLegalName(""); setContactName(""); setContactEmail(""); setSelectedCompanySubjectId("");
      setShowCompanyForm(false);
      setNotice("Entreprise ajoutée. Le lien d'invitation est prêt à être partagé.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ajout de l'entreprise impossible.");
      await load();
    } finally { setBusy(false); }
  }

  async function revokeParticipantAccess(person: Participant) {
    if (!person.invitation_id || person.revoked_at) return;
    if (!window.confirm(`Révoquer immédiatement l’accès de ${person.subject_name} au portail de collecte ?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const { error: revokeError } = await supabase.from("benchmark_invitations")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", person.invitation_id)
        .eq("owner_id", userId)
        .is("revoked_at", null);
      if (revokeError) throw revokeError;
      setNotice(`L’accès de ${person.subject_name} a été révoqué. Son jeton de portail ne permet plus de consulter ni de transmettre des données.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "La révocation de l’accès a échoué.");
    } finally { setBusy(false); }
  }

  async function addObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProgram) return;
    if (!acceptedPeople.some(person => person.id === selectedParticipantId)) {
      setError("Choisissez une entreprise ayant accepté l'invitation.");
      return;
    }
    if (Number.isNaN(Number(observationValue)) || observationValue.trim() === "") {
      setError("Saisissez une valeur numérique valide.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from("benchmark_observations").insert({
        owner_id: userId, study_subject_id: selectedParticipantId, metric_id: selectedMetricId,
        period_start: observationPeriodStart, period_end: observationPeriodEnd,
        numeric_value: Number(observationValue), dimension_key: "", dimensions: {},
        source_title: sourceTitle.trim(), source_url: sourceUrl.trim(),
        source_type: "company_attestation", verification_status: "unverified"
      });
      if (insertError) throw insertError;
      setObservationValue(""); setSourceTitle(""); setSourceUrl("");
      setNotice("Observation enregistrée en attente de vérification. Elle ne participe pas encore au calcul.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement de l'observation impossible.");
    } finally { setBusy(false); }
  }

  async function reviewObservation(observation: Observation, decision: "verified" | "rejected") {
    const note = (reviewNotes[observation.id] ?? "").trim();
    if (note.length < 12) {
      setError("La note de vérification doit contenir au moins 12 caractères.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const { error: reviewError } = await supabase.rpc("benchmark_review_observation", {
        p_observation_id: observation.id, p_decision: decision, p_review_note: note
      });
      if (reviewError) throw reviewError;
      setNotice(decision === "verified" ? "Observation vérifiée." : "Observation rejetée.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "La vérification a échoué.");
    } finally { setBusy(false); }
  }

  async function checkReadiness() {
    if (!activeProgram) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      const [readinessResult, eligibilityResult] = await Promise.all([
        supabase.rpc("benchmark_study_readiness", { p_study_id: activeProgram.study_id }),
        supabase.rpc("benchmark_study_comparison_eligibility", { p_study_id: activeProgram.study_id })
      ]);
      if (readinessResult.error) throw readinessResult.error;
      if (eligibilityResult.error) throw eligibilityResult.error;
      setReadiness(readinessResult.data as Readiness);
      setComparisonEligibility((eligibilityResult.data ?? []) as ComparisonEligibility[]);
      setNotice("État de préparation actualisé. Consultez les points bloquants avant de lancer le calcul.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de vérifier la préparation de l’étude.");
    } finally { setBusy(false); }
  }

  async function runBenchmark() {
    if (!activeProgram) return;
    setBusy(true); setError(""); setNotice(""); setEngineResult(null);
    try {
      const supabase = createClient();
      const { data, error: engineError } = await supabase.functions.invoke("genesis-benchmark-publish", { body: { study_id: activeProgram.study_id } });
      if (engineError) throw engineError;
      if (!data?.success) throw new Error(data?.error ?? "Le moteur n’a pas confirmé la publication.");
      setEngineResult(data);
      setNotice("Benchmark calculé. Les agrégats anonymisés ont été publiés et le rapport a été généré.");
      await load();
      await checkReadiness();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le calcul du benchmark a échoué.");
      await checkReadiness();
    } finally { setBusy(false); }
  }

  async function copyInvite() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setNotice("Lien d'invitation copié. Envoyez-le uniquement au contact de l'entreprise.");
    } catch {
      setNotice("Copiez manuellement le lien affiché ci-dessous.");
    }
  }

  return <main className="shell">
    <header className="topbar">
      <Link className="brand" href="/dashboard"><span className="brandmark">G</span><span>GENESIS</span></Link>
      <span className="topnote">Programme pilote · Maroc</span>
      <Link className="status" href="/dashboard/catalogue">Catalogue métier</Link>
      <Link className="status" href="/dashboard">← Tableau de bord</Link>
    </header>

    <div className="eyebrow">Pilot Program / Cohorte fondatrice</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em",marginBottom:8}}>Tester GENESIS dans le réel.</h1>
    <p className="lead">Recrutez des entreprises volontaires, recueillez leur consentement, collectez leurs indicateurs et vérifiez les sources avant tout calcul.</p>

    {error && <p className="message" role="alert">{error}</p>}
    {notice && <p className="message" role="status">{notice}</p>}
    {inviteLink && <section className="feature pilot-invite"><h3>Lien d'invitation à transmettre</h3><p>{inviteLink}</p><button className="btn" type="button" onClick={copyInvite}>Copier le lien</button><p className="pilot-hint">Lien secret à usage unique : transmettez-le uniquement au contact désigné.</p></section>}

    <div className="sectionhead">
      <div><h2>Vue pilote</h2><p>Vos programmes et leurs participants</p></div>
      <button className="btn pilot-small-btn" type="button" onClick={() => setShowProgramForm(v => !v)}>＋ Nouveau programme</button>
    </div>

    {showProgramForm && <form className="authcard pilot-wide-form" onSubmit={createProgram}>
      <h2>Créer un programme pilote</h2>
      <p>Les données individuelles restent privées. Seuls les résultats statistiques agrégés et anonymisés peuvent être publiés, après consentement explicite et vérification. Seuil minimal : 10 entreprises par cohorte.</p>
      <label className="field">Nom du programme</label>
      <input required value={title} onChange={e=>setTitle(e.target.value)} maxLength={120}/>
      <label className="field">Description</label>
      <textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3}/>
      <div className="pilot-form-grid">
        <div><label className="field">Secteur ({industries.filter(i=>i.node_type==="sector").length})</label><select value={sectorId} onChange={e=>{const id=e.target.value;const next=industries.find(i=>i.parent_id===id&&i.node_type==="subsector");const activity=next?industries.find(i=>i.parent_id===next.id&&i.node_type==="activity"):undefined;setSectorId(id);setSubsectorId(next?.id??"");setIndustryId((activity??next??industries.find(i=>i.id===id))?.id??"");}} required disabled={!industries.length}><option value="">Choisir un secteur</option>{industries.filter(i=>i.node_type==="sector").map(i=><option key={i.id} value={i.id}>{industryLabel(i)}</option>)}</select></div>
        <div><label className="field">Sous-secteur</label><select value={subsectorId} onChange={e=>{const id=e.target.value;const activity=industries.find(i=>i.parent_id===id&&i.node_type==="activity");setSubsectorId(id);setIndustryId((activity??industries.find(i=>i.id===id))?.id??sectorId);}} required disabled={!availableSubsectors.length}><option value="">Choisir un sous-secteur</option>{availableSubsectors.map(i=><option key={i.id} value={i.id}>{industryLabel(i)}</option>)}</select></div>
        <div><label className="field">Activité métier</label><select value={availableActivities.some(i=>i.id===industryId)?industryId:""} onChange={e=>setIndustryId(e.target.value||subsectorId)} disabled={!availableActivities.length}><option value="">Toutes les activités du sous-secteur</option>{availableActivities.map(i=><option key={i.id} value={i.id}>{industryLabel(i)}</option>)}</select><p className="pilot-hint">Le niveau sélectionné détermine le périmètre de comparaison.</p></div>
        <div><label className="field">Objectif d'entreprises</label><input type="number" min="10" max="100" value={targetCompanies} onChange={e=>setTargetCompanies(e.target.value)} required/></div>
        <div><label className="field">Début de la période</label><input type="date" max={periodEnd || undefined} value={periodStart} onChange={e=>setPeriodStart(e.target.value)}/></div>
        <div><label className="field">Fin de la période</label><input type="date" min={periodStart || undefined} value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)}/></div>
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
          <article className="tile"><div className="num">{activeObservations.length}</div><h3>Observations saisies</h3><p>{pendingReview} en attente de vérification</p></article>
        </section>
        <section className="feature pilot-progress">
          <div className="pilot-progress-head"><div><h3>{activeProgram.title}</h3><p>{statusNames[activeProgram.status] ?? activeProgram.status} · Maroc · Cohorte minimale : {activeProgram.minimum_cohort_size}</p></div><span>{accepted}/{activeProgram.target_companies}</span></div>
          <div className="pilot-progress-track"><span style={{width:`${progress}%`}}/></div>
          <p>Les résultats comparatifs restent non publiables tant que le consentement, la vérification et le seuil minimal ne sont pas réunis.</p>
        </section>

        <section className="feature pilot-engine">
          <div className="sectionhead"><div><h2>Analyse et publication du benchmark</h2><p>Contrôle de préparation, calcul statistique et rapport</p></div></div>
          <p>Le moteur ne retient que les entreprises actives ayant accepté l’agrégation, les observations vérifiées, les périodes compatibles et les cohortes atteignant au moins 10 entreprises. Les données nominatives restent dans votre espace privé.</p>
          <div className="pilot-engine-actions">
            <button className="btn pilot-small-btn" type="button" disabled={busy} onClick={()=>void checkReadiness()}>{busy ? "Vérification…" : "Vérifier la préparation"}</button>
            <button className="btn" type="button" disabled={busy || activeProgram.status === "published"} onClick={()=>void runBenchmark()}>{busy ? "Calcul en cours…" : "Calculer et publier les agrégats anonymisés"}</button>
          </div>
          {readiness && <div className="pilot-readiness">
            <div className="pilot-form-grid">
              <div><strong>{readiness.participants_with_aggregate_consent}/{readiness.privacy_threshold}</strong><small>Consentements d’agrégation</small></div>
              <div><strong>{readiness.observations_verified}</strong><small>Observations vérifiées</small></div>
              <div><strong>{readiness.observations_unverified}</strong><small>À vérifier</small></div>
              <div><strong>{readiness.eligible_metric_cohorts}</strong><small>Cohortes éligibles</small></div>
            </div>
            {readiness.blockers.length ? <ul>{readiness.blockers.map(blocker=><li key={blocker}>{blockerNames[blocker] ?? blocker}</li>)}</ul> : <p>La préparation est satisfaisante pour le calcul et la publication des résultats agrégés.</p>}
            <div className="sectionhead"><div><h3>Compatibilité des entreprises</h3><p>Contrôle du secteur, du pays, du profil économique et du consentement</p></div></div>
            {comparisonEligibility.length ? <div className="pilot-list">{comparisonEligibility.map(item=><article className="pilot-person" key={item.study_subject_id}><div><strong>{item.subject_name}</strong><p>Profil : {item.profile_completion_pct}% · {item.participation_status}</p><small>{item.eligibility_reasons.length ? item.eligibility_reasons.map(reason=>eligibilityReasonNames[reason] ?? reason).join(" · ") : "Dimensions compatibles et consentement confirmé"}</small></div><span className="status"><i/>{item.compatible_for_comparison ? "Comparable" : "À compléter"}</span></article>)}</div> : <p className="pilot-hint">Aucune entreprise inscrite dans cette étude pour le moment.</p>}
          </div>}
          {engineResult?.report_id && <p className="pilot-hint">Rapport créé : {engineResult.report_id} · {engineResult.scoring?.scores_created ?? 0} scores · {engineResult.aggregation?.slices_written ?? 0} agrégats publiés.</p>}
        </section>

        <div className="sectionhead">
          <div><h2>Entreprises participantes</h2><p>Contacts, invitations et réponses</p></div>
          <button className="btn pilot-small-btn" type="button" onClick={()=>setShowCompanyForm(v=>!v)}>＋ Ajouter une entreprise</button>
        </div>
        {showCompanyForm && <form className="authcard pilot-wide-form" onSubmit={addCompany}>
          <h2>Inviter une entreprise</h2>
          <p>Ajoutez les coordonnées professionnelles du contact. Le lien de réponse sera généré après enregistrement.</p>
          <label className="field">Réutiliser un profil entreprise existant (même activité et même pays)</label>
          <select value={selectedCompanySubjectId} onChange={e=>{const id=e.target.value;setSelectedCompanySubjectId(id);const company=companyProfiles.find(item=>item.id===id);if(company){setCompanyName(company.subject_name);setLegalName(company.legal_name??"");setCompanySize(company.size_band??"small");}else{setCompanyName("");setLegalName("");setCompanySize("small");}}}>
            <option value="">Créer une nouvelle fiche participante</option>
            {matchingCompanyProfiles.map(company=><option key={company.id} value={company.id}>{company.subject_name} · {company.city ?? company.region ?? "Localisation non précisée"} · {company.size_band ?? "Taille non précisée"}</option>)}
          </select>
          {matchingCompanyProfiles.length===0 && <p className="pilot-hint">Aucun profil enregistré pour cette activité. Vous pouvez d’abord créer une fiche dans <a href="/dashboard/company">Profil entreprise</a>.</p>}
          <label className="field">Nom de l'entreprise</label><input required value={companyName} readOnly={!!selectedCompanySubjectId} onChange={e=>setCompanyName(e.target.value)} maxLength={160}/>
          <label className="field">Raison sociale (facultatif)</label><input value={legalName} readOnly={!!selectedCompanySubjectId} onChange={e=>setLegalName(e.target.value)} maxLength={200}/>
          <div className="pilot-form-grid">
            <div><label className="field">Nom du contact</label><input required value={contactName} onChange={e=>setContactName(e.target.value)} maxLength={120}/></div>
            <div><label className="field">E-mail professionnel</label><input required type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} maxLength={254}/></div>
            <div><label className="field">Taille de l'entreprise</label><select value={companySize} disabled={!!selectedCompanySubjectId} onChange={e=>setCompanySize(e.target.value)}><option value="micro">Micro</option><option value="small">Petite</option><option value="medium">Moyenne</option><option value="large">Grande</option><option value="enterprise">Entreprise</option></select></div>
          </div>
          <p className="pilot-hint">L'invitation expire après 14 jours. Le participant choisit séparément s'il autorise l'agrégation de ses données.</p>
          <button className="btn" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer et générer l'invitation"}</button>
        </form>}

        <section className="pilot-list">
          {activeParticipants.length === 0 ? <div className="feature"><h3>Votre cohorte est vide</h3><p>Ajoutez votre première entreprise volontaire. Vous pourrez lui transmettre son lien de consentement.</p></div> :
          activeParticipants.map(person=><article className="pilot-person" key={person.id}>
            <div><strong>{person.subject_name}</strong><p>{person.invitee_email ?? "Invitation en préparation"}</p><small>{person.legal_name ?? "Entreprise marocaine"}</small></div>
            <div className="pilot-person-status">
              <span className="status"><i/>{statusNames[person.participation_status] ?? person.participation_status}</span>
              <small>{person.revoked_at ? (person.response_status === "accepted" ? "Accès révoqué" : "Invitation annulée") : person.response_status === "accepted" ? (person.consent_to_aggregate ? "Agrégation autorisée" : "Participation seule") : person.response_status === "declined" ? "Invitation refusée" : person.expires_at ? `Expire le ${new Date(person.expires_at).toLocaleDateString("fr-FR")}` : "En attente"}</small>
              {!person.revoked_at && person.invitation_id && person.response_status !== "declined" && <button type="button" className="pilot-decline" disabled={busy} onClick={()=>void revokeParticipantAccess(person)}>{person.response_status === "accepted" ? "Révoquer l’accès portail" : "Annuler l’invitation"}</button>}
            </div>
          </article>)}
        </section>

        <div className="sectionhead"><div><h2>Registre de consentement</h2><p>Journal des réponses, version du texte et autorisation d'agrégation</p></div></div>
        <section className="pilot-list">
          {activeConsents.length === 0 ? <div className="feature"><p>Aucune réponse enregistrée pour le moment.</p></div> : activeConsents.map(c=><article className="pilot-person" key={c.id}>
            <div><strong>{c.invitee_email}</strong><p>{new Date(c.response_at).toLocaleString("fr-FR")}</p><small>Version : {c.consent_version}</small></div>
            <div className="pilot-person-status"><span className="status"><i/>{c.participation_accepted?"Participation acceptée":"Participation refusée"}</span><small>{c.aggregate_consent?"Agrégation autorisée":"Agrégation non autorisée"}</small></div>
          </article>)}
        </section>

        <div className="sectionhead"><div><h2>Collecte des indicateurs</h2><p>Saisie des valeurs communiquées par les entreprises, avec source documentaire</p></div></div>
        <form className="authcard pilot-wide-form" onSubmit={addObservation}>
          <h2>Ajouter une observation</h2>
          <p>Seules les entreprises ayant accepté l'invitation peuvent être renseignées. Toute valeur reste en attente jusqu'à sa vérification.</p>
          <div className="pilot-form-grid">
            <div><label className="field">Entreprise</label><select required value={selectedParticipantId} onChange={e=>setSelectedParticipantId(e.target.value)}><option value="">Choisir une entreprise acceptée</option>{acceptedPeople.map(p=><option key={p.id} value={p.id}>{p.subject_name}</option>)}</select></div>
            <div><label className="field">Indicateur</label><select required value={selectedMetricId} onChange={e=>setSelectedMetricId(e.target.value)}><option value="">Choisir un indicateur ({availableMetrics.length} disponibles)</option>{availableMetrics.map(m=><option key={m.id} value={m.id}>{metricCategoryLabel(m.category)} · {metricLabel(m)} · {metricUnitLabel(m.unit)}</option>)}</select></div>
            <div><label className="field">Valeur numérique</label><input required type="number" step="any" value={observationValue} onChange={e=>setObservationValue(e.target.value)} placeholder="Ex. 18.5"/></div>
            <div><label className="field">Unité de l'indicateur</label><input readOnly value={selectedMetricId ? metricUnitLabel(metrics.find(m=>m.id===selectedMetricId)?.unit ?? "") : "Sélectionnez un indicateur"}/></div>
            <div><label className="field">Début de période</label><input required type="date" min={activeProgram.period_start ?? undefined} max={activeProgram.period_end ?? undefined} value={observationPeriodStart} onChange={e=>setObservationPeriodStart(e.target.value)}/></div>
            <div><label className="field">Fin de période</label><input required type="date" min={observationPeriodStart > (activeProgram.period_start ?? observationPeriodStart) ? observationPeriodStart : (activeProgram.period_start ?? observationPeriodStart)} max={activeProgram.period_end ?? undefined} value={observationPeriodEnd} onChange={e=>setObservationPeriodEnd(e.target.value)}/></div>
            <div><label className="field">Titre de la source</label><input required value={sourceTitle} onChange={e=>setSourceTitle(e.target.value)} maxLength={200} placeholder="États financiers 2026"/></div>
            <div><label className="field">URL de la source (accès contrôlé)</label><input required type="url" value={sourceUrl} onChange={e=>setSourceUrl(e.target.value)} placeholder="https://…"/></div>
          </div>
          {selectedMetric && <p className="pilot-hint"><strong>{metricCategoryLabel(selectedMetric.category)} · {metricLabel(selectedMetric)}</strong><br/>{metricDescription(selectedMetric)}<br/>{metricScoringNote(selectedMetric)} Les montants sont exprimés dans la devise du profil entreprise (MAD par défaut). N’utilisez pas de lien public vers un document financier confidentiel.</p>}
          <button className="btn" disabled={busy || acceptedPeople.length===0 || availableMetrics.length===0}>{busy ? "Enregistrement…" : "Enregistrer l'observation"}</button>
        </form>

        <section className="pilot-list">
          {activeObservations.length === 0 ? <div className="feature"><p>Aucune observation saisie. Les premières valeurs apparaîtront ici après leur enregistrement.</p></div> : activeObservations.map(o=>{
            const metric = metricById.get(o.metric_id);
            const person = participantById.get(o.study_subject_id);
            return <article className="pilot-observation" key={o.id}>
              <div className="pilot-observation-head">
                <div><strong>{metric ? metricLabel(metric) : "Indicateur"}</strong><p>{person?.subject_name ?? "Entreprise"} · {o.period_start} → {o.period_end}</p></div>
                <span className="status"><i/>{statusNames[o.verification_status] ?? o.verification_status}</span>
              </div>
              <div className="pilot-observation-value">{o.numeric_value ?? "—"} <small>{metric ? metricUnitLabel(metric.unit) : ""}</small></div>
              <p className="pilot-observation-source">{o.source_title ?? "Source non précisée"} · <a href={o.source_url ?? "#"} target="_blank" rel="noreferrer">Consulter la source ↗</a></p>
              {o.verification_note && <p className="pilot-hint">Note : {o.verification_note}</p>}
              {o.verification_status === "unverified" && <div className="pilot-review">
                <input value={reviewNotes[o.id] ?? ""} onChange={e=>setReviewNotes(current=>({...current,[o.id]:e.target.value}))} placeholder="Note de vérification (12 caractères minimum)"/>
                <div><button type="button" className="pilot-review-approve" disabled={busy} onClick={()=>void reviewObservation(o,"verified")}>Vérifier</button><button type="button" className="pilot-review-reject" disabled={busy} onClick={()=>void reviewObservation(o,"rejected")}>Rejeter</button></div>
              </div>}
            </article>;
          })}
        </section>
      </>}
    </>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Programme pilote privé · Consentement traçable</span></footer>
  </main>;
}
