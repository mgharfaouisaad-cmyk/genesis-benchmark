"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Node = {
  id: string; code: string; name: string; parent_id: string | null;
  node_type: "sector" | "subsector" | "activity" | "profession";
  description: string | null; localized_names: Record<string,string> | null;
  sort_order: number; active: boolean;
};
type Metric = {
  id: string; metric_code: string; name: string; category: string; description: string | null;
  unit: string; value_type: string; direction: string; metadata: Record<string,any>;
};
type Mapping = {
  industry_id: string; metric_id: string; relevance: string;
  required_for_profile: boolean; methodology_note: string | null;
};
type ComparisonProfile = {
  activity_id: string; metric_id: string; comparison_review_status: string;
  normalization_method: string; canonical_unit: string | null;
  denominator: string | null; period_granularity: string;
  minimum_sample_size: number;
};

const typeLabel: Record<string,string> = {
  sector: "Secteur", subsector: "Sous-secteur", activity: "Activité", profession: "Métier"
};
const directionLabel: Record<string,string> = {
  higher_is_better: "Plus élevé = mieux", lower_is_better: "Plus faible = mieux",
  target_range: "Zone cible", informational: "Indicateur descriptif"
};
const relevanceLabel: Record<string,string> = {
  core: "Essentiel", important: "Important", optional: "Optionnel"
};

export default function IndustryCataloguePage() {
  const [nodes,setNodes] = useState<Node[]>([]);
  const [metrics,setMetrics] = useState<Metric[]>([]);
  const [mappings,setMappings] = useState<Mapping[]>([]);
  const [profiles,setProfiles] = useState<ComparisonProfile[]>([]);
  const [selectedId,setSelectedId] = useState("");
  const [search,setSearch] = useState("");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const db = createClient();
        const [n,m,x,p] = await Promise.all([
          db.from("benchmark_industries").select("id,code,name,parent_id,node_type,description,localized_names,sort_order,active").eq("active",true).order("sort_order").order("name"),
          db.from("benchmark_metric_catalog").select("id,metric_code,name,category,description,unit,value_type,direction,metadata").eq("active",true).is("owner_id",null).order("category").order("name"),
          db.from("benchmark_industry_metric_map").select("industry_id,metric_id,relevance,required_for_profile,methodology_note").eq("active",true),
          db.from("benchmark_activity_metric_profile").select("activity_id,metric_id,comparison_review_status,normalization_method,canonical_unit,denominator,period_granularity,minimum_sample_size")
        ]);
        if (n.error) throw n.error;
        if (m.error) throw m.error;
        if (x.error) throw x.error;
        if (p.error) throw p.error;
        if (!alive) return;
        const nodeRows = (n.data ?? []) as Node[];
        setNodes(nodeRows); setMetrics((m.data ?? []) as Metric[]); setMappings((x.data ?? []) as Mapping[]);
        setProfiles((p.data ?? []) as ComparisonProfile[]);
        setSelectedId(nodeRows.find(v=>v.node_type==="sector")?.id ?? "");
      } catch(e) {
        if (alive) setError(e instanceof Error ? e.message : "Impossible de charger le catalogue sectoriel.");
      } finally { if (alive) setLoading(false); }
    }
    void load();
    return () => { alive = false; };
  }, []);

  const selected = nodes.find(n=>n.id===selectedId) ?? null;
  const children = useMemo(()=>nodes.filter(n=>n.parent_id===selectedId),[nodes,selectedId]);
  const ancestors = useMemo(()=>{
    const result: Node[]=[]; let cursor=selected;
    while(cursor) { result.unshift(cursor); cursor=nodes.find(n=>n.id===cursor?.parent_id) ?? null; }
    return result;
  },[nodes,selected]);
  const filtered = useMemo(()=>{
    const q=search.trim().toLocaleLowerCase("fr");
    if(!q) return [];
    return nodes.filter(n=>[n.name,n.code,n.localized_names?.fr,n.description].some(v=>v?.toLocaleLowerCase("fr").includes(q))).slice(0,30);
  },[nodes,search]);
  const ancestorIds = new Set(ancestors.map(n=>n.id));
  const selectedMappings = mappings.filter(x=>ancestorIds.has(x.industry_id));
  const metricById = new Map(metrics.map(m=>[m.id,m]));
  const linkedMetrics = selectedMappings.map(x=>({mapping:x,metric:metricById.get(x.metric_id)})).filter(x=>x.metric);
  const roots = nodes.filter(n=>n.node_type==="sector");
  const subCount = nodes.filter(n=>n.node_type==="subsector").length;
  const activityCount = nodes.filter(n=>n.node_type==="activity").length;
  const sectorKpiCount = metrics.filter(m=>m.metadata?.scope==="sector_specific").length;

  function label(n:Node) { return n.localized_names?.fr || n.name; }
  function choose(n:Node) { setSelectedId(n.id); setSearch(""); }

  return <main className="shell">
    <header className="topbar">
      <Link className="brand" href="/dashboard"><span className="brandmark">G</span><span>GENESIS</span></Link>
      <span className="topnote">Bibliothèque métier</span>
      <Link className="status" href="/dashboard/pilot">Programme pilote ↗</Link>
    </header>
    <div className="eyebrow">GENESIS / Référentiel sectoriel</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em",margin:"14px 0 8px"}}>Catalogue des secteurs & métiers.</h1>
    <p className="lead">Une taxonomie structurée pour sélectionner la bonne activité, charger les indicateurs pertinents et comparer uniquement des organisations réellement comparables.</p>

    <section className="grid" style={{marginTop:24,gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))"}}>
      <article className="tile"><div className="num">{roots.length}</div><h3>Secteurs</h3><p>Classification ISIC Rev.4</p></article>
      <article className="tile"><div className="num">{subCount}</div><h3>Sous-secteurs</h3><p>Segments d’activité spécialisés</p></article>
      <article className="tile"><div className="num">{activityCount}</div><h3>Activités</h3><p>Catégories métier opérationnelles</p></article>
      <article className="tile"><div className="num">{sectorKpiCount}</div><h3>Indicateurs sectoriels</h3><p>Indicateurs reliés aux activités</p></article>
    </section>

    {error && <p className="message" role="alert">{error}</p>}
    <section className="feature" style={{marginTop:22}}>
      <div className="sectionhead" style={{marginTop:0}}><div><h2>Explorer la taxonomie</h2><p>Sélectionnez un secteur, puis descendez jusqu’à l’activité précise.</p></div></div>
      <input aria-label="Rechercher un secteur ou métier" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher : école primaire, hôtel, SaaS, transport routier…" style={{width:"100%",padding:14,borderRadius:12,border:"1px solid var(--line)",background:"#0b1423",color:"var(--text)",marginBottom:16}}/>
      {search.trim() && <div style={{display:"grid",gap:8,marginBottom:18}}>
        {filtered.map(n=><button key={n.id} className="pilot-tab" style={{textAlign:"left"}} onClick={()=>choose(n)}><strong>{label(n)}</strong><small style={{display:"block",color:"var(--muted)"}}>{typeLabel[n.node_type]} · {n.code}</small></button>)}
        {!filtered.length && <p className="pilot-hint">Aucun résultat pour cette recherche.</p>}
      </div>}
      {loading ? <p className="lead">Chargement du référentiel…</p> : <>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:18}}>
          {ancestors.map((n,i)=><span key={n.id} style={{display:"flex",gap:8,alignItems:"center"}}>
            {i>0 && <span style={{color:"var(--muted)"}}>›</span>}
            <button className={n.id===selectedId?"btn":"pilot-tab"} onClick={()=>choose(n)}>{label(n)}</button>
          </span>)}
        </div>
        <div className="pilot-form-grid">
          <div>
            <h3 style={{fontFamily:"Manrope",marginTop:0}}>{selected ? label(selected) : "Choisir un secteur"}</h3>
            <p className="pilot-hint">{selected?.description ?? "Sélectionnez un secteur pour afficher ses sous-secteurs et activités."}</p>
            <small style={{color:"var(--muted)"}}>{selected ? typeLabel[selected.node_type]+" · "+selected.code : "Référentiel GENESIS"}</small>
          </div>
          <div>
            <h3 style={{fontFamily:"Manrope",marginTop:0}}>Niveau suivant</h3>
            <div style={{display:"grid",gap:7}}>
              {children.map(n=><button key={n.id} className="pilot-tab" style={{textAlign:"left",padding:12}} onClick={()=>choose(n)}>
                <span style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{label(n)}</strong><span>→</span></span>
                <small style={{color:"var(--muted)"}}>{typeLabel[n.node_type]}</small>
              </button>)}
              {!children.length && <p className="pilot-hint">Aucun niveau inférieur enregistré à ce stade.</p>}
            </div>
          </div>
        </div>
      </>}
    </section>

    {selected && <section className="feature" style={{marginTop:16}}>
      <div className="sectionhead" style={{marginTop:0}}><div><h2>Indicateurs associés</h2><p>{linkedMetrics.length} indicateur(s) applicables, hérités du niveau sélectionné et de ses parents</p></div></div>
      {linkedMetrics.length ? <div style={{display:"grid",gap:10}}>
        {linkedMetrics.map(({mapping,metric})=><article key={metric!.id} className="pilot-observation">
          <div className="pilot-observation-head"><div><strong>{metric!.name}</strong><p>{metric!.category} · {metric!.unit}</p></div><span className="status"><i/>{relevanceLabel[mapping.relevance] ?? mapping.relevance}</span></div>
          <p className="pilot-hint">{metric!.description}</p>
          <p className="pilot-hint">Périmètre d’affectation : {label(nodes.find(n=>n.id===mapping.industry_id) ?? selected!)}</p>
          <p className="pilot-hint"><strong>Règle de lecture :</strong> {directionLabel[metric!.direction] ?? metric!.direction}{mapping.required_for_profile ? " · Requis pour le profil métier" : ""}</p>
          {mapping.methodology_note && <p className="pilot-hint">{mapping.methodology_note}</p>}
          {(() => {
            const profile = profiles.find(v => v.activity_id === selectedId && v.metric_id === metric!.id);
            if (!profile) return <p className="pilot-hint"><strong>Comparabilité :</strong> profil méthodologique non configuré.</p>;
            return <p className="pilot-hint"><strong>Comparabilité :</strong> {profile.comparison_review_status === "approved" ? "Validée" : profile.comparison_review_status === "blocked" ? "Bloquée" : "En attente de validation"} · normalisation : {profile.normalization_method} · période : {profile.period_granularity} · échantillon minimal : {profile.minimum_sample_size}{profile.denominator ? " · dénominateur : " + profile.denominator : ""}</p>;
          })()}
          {metric!.metadata?.formula && <p className="pilot-hint"><strong>Formule :</strong> <code>{metric!.metadata.formula}</code></p>}
        </article>)}
      </div> : <p className="lead">Aucun indicateur spécialisé n’est encore affecté à ce niveau. Les indicateurs hérités du secteur parent seront intégrés dans la prochaine étape du moteur de sélection.</p>}
    </section>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Taxonomie GENESIS-INDUSTRY-1.0 · ISIC Rev.4</span></footer>
  </main>;
}
