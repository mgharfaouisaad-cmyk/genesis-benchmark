"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Industry = { id: string; name: string; code: string; parent_id: string | null; node_type: string; localized_names: Record<string,string> | null };
type Subject = { id: string; subject_name: string; legal_name: string | null; industry_id: string | null; country_code: string | null; region: string | null; size_band: string | null; currency: string };
type Profile = { subject_id: string; city: string | null; employee_count: number | null; revenue_band: string | null; annual_revenue: number | null; revenue_currency: string | null; revenue_fiscal_year: number | null; operating_capacity: number | null; capacity_unit: string | null; business_model: string | null; website_url: string | null; founded_year: number | null };

const blank = { name:"", legal:"", industry:"", country:"MA", region:"", city:"", size:"small", currency:"MAD", employees:"", revenueBand:"", revenue:"", revenueCurrency:"MAD", revenueYear:"2025", capacity:"", capacityUnit:"", model:"", website:"", founded:"" };

export default function CompanyProfilePage() {
  const [industries,setIndustries] = useState<Industry[]>([]);
  const [subjects,setSubjects] = useState<Subject[]>([]);
  const [subjectId,setSubjectId] = useState("");
  const [form,setForm] = useState(blank);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [readiness,setReadiness] = useState<{profile_completion_pct:number;missing_dimensions:string[];compatible_for_comparison:boolean}|null>(null);

  const label = (item:Industry) => item.localized_names?.fr ?? item.name;
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const db = createClient();
      const {data:{user},error:authError}=await db.auth.getUser();
      if(authError || !user){ window.location.replace("/"); return; }
      const [i,s] = await Promise.all([
        db.from("benchmark_industries").select("id,name,code,parent_id,node_type,localized_names").eq("active",true).order("name"),
        db.from("benchmark_subjects").select("id,subject_name,legal_name,industry_id,country_code,region,size_band,currency").eq("subject_type","company").order("created_at",{ascending:false})
      ]);
      if(i.error) throw i.error; if(s.error) throw s.error;
      const nodes=(i.data??[]) as Industry[]; const companies=(s.data??[]) as Subject[];
      setIndustries(nodes); setSubjects(companies);
      const current=companies[0];
      if(current){
        setSubjectId(current.id);
        const {data:p,error:profileError}=await db.from("benchmark_subject_profiles").select("subject_id,city,employee_count,revenue_band,annual_revenue,revenue_currency,revenue_fiscal_year,operating_capacity,capacity_unit,business_model,website_url,founded_year").eq("subject_id",current.id).maybeSingle();
        if(profileError) throw profileError;
        const profile=p as Profile|null;
        setForm({
          name:current.subject_name,legal:current.legal_name??"",industry:current.industry_id??"",country:current.country_code??"MA",
          region:current.region??"",city:profile?.city??"",size:current.size_band??"small",currency:current.currency??"MAD",
          employees:profile?.employee_count?.toString()??"",revenueBand:profile?.revenue_band??"",
          revenue:profile?.annual_revenue?.toString()??"",revenueCurrency:profile?.revenue_currency??current.currency??"MAD",
          revenueYear:profile?.revenue_fiscal_year?.toString()??"2025",capacity:profile?.operating_capacity?.toString()??"",
          capacityUnit:profile?.capacity_unit??"",model:profile?.business_model??"",website:profile?.website_url??"",founded:profile?.founded_year?.toString()??""
        });
        const {data:r,error:readinessError}=await db.rpc("benchmark_subject_profile_readiness",{p_subject_id:current.id});
        if(!readinessError && Array.isArray(r) && r[0]) setReadiness(r[0]);
      } else { setForm({...blank,name:String(user.user_metadata?.organization_name??""),industry:nodes.find(n=>n.node_type==="activity")?.id??nodes[0]?.id??""}); }
    } catch(e) { setError(e instanceof Error?e.message:"Impossible de charger le profil entreprise."); }
    finally { setLoading(false); }
  },[]);
  useEffect(()=>{void load();},[load]);

  function update<K extends keyof typeof blank>(key:K,value:string){ setForm(current=>({...current,[key]:value})); }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault(); setBusy(true);setError("");setNotice("");
    try{
      const db=createClient();
      const {data,error:saveError}=await db.rpc("benchmark_save_company_profile",{
        p_subject_id:subjectId||null,p_subject_name:form.name.trim(),p_legal_name:form.legal.trim()||null,
        p_industry_id:form.industry||null,p_country_code:form.country.toUpperCase(),p_region:form.region.trim()||null,
        p_city:form.city.trim()||null,p_size_band:form.size,p_currency:form.currency.toUpperCase(),
        p_employee_count:form.employees===""?null:Number(form.employees),p_revenue_band:form.revenueBand||null,
        p_annual_revenue:form.revenue===""?null:Number(form.revenue),p_revenue_currency:form.revenueCurrency.toUpperCase(),
        p_revenue_fiscal_year:form.revenueYear===""?null:Number(form.revenueYear),
        p_operating_capacity:form.capacity===""?null:Number(form.capacity),p_capacity_unit:form.capacityUnit.trim()||null,
        p_business_model:form.model.trim()||null,p_website_url:form.website.trim()||null,
        p_founded_year:form.founded===""?null:Number(form.founded)
      });
      if(saveError) throw saveError;
      setSubjectId(data as string);setNotice("Profil entreprise enregistré. Les informations déclarées restent privées et ne sont pas utilisées dans un benchmark agrégé sans consentement distinct.");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Enregistrement impossible.");}
    finally{setBusy(false);}
  }

  function newCompany(){setSubjectId("");setForm({...blank,industry:industries.find(n=>n.node_type==="activity")?.id??industries[0]?.id??""});setReadiness(null);setNotice("");setError("");}

  const activities=industries.filter(n=>n.node_type==="activity"||n.node_type==="profession");
  return <main className="shell">
    <header className="topbar"><Link className="brand" href="/dashboard"><span className="brandmark">G</span><span>GENESIS</span></Link><span className="topnote">Profil organisation</span><Link className="status" href="/dashboard">Retour au tableau de bord</Link></header>
    <div className="eyebrow">GENESIS / Organisation</div>
    <h1 style={{fontFamily:"Manrope",fontSize:"clamp(32px,5vw,48px)",letterSpacing:"-.04em",margin:"14px 0 8px"}}>Votre profil entreprise.</h1>
    <p className="lead">Définissez les caractéristiques qui permettront au moteur GENESIS de rechercher des groupes de comparaison réellement pertinents. Vos données financières et opérationnelles restent privées.</p>
    {subjects.length>0&&<section className="feature" style={{marginTop:20,display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap"}}>
      <div><strong>Organisation enregistrée</strong><p>Sélectionnez une entreprise ou créez un nouveau profil.</p></div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><select aria-label="Entreprise" value={subjectId} onChange={async e=>{const id=e.target.value;setSubjectId(id);const db=createClient();const s=subjects.find(x=>x.id===id);const {data:p}=await db.from("benchmark_subject_profiles").select("*").eq("subject_id",id).maybeSingle();if(s){const v=p as Profile|null;setForm({name:s.subject_name,legal:s.legal_name??"",industry:s.industry_id??"",country:s.country_code??"MA",region:s.region??"",city:v?.city??"",size:s.size_band??"small",currency:s.currency??"MAD",employees:v?.employee_count?.toString()??"",revenueBand:v?.revenue_band??"",revenue:v?.annual_revenue?.toString()??"",revenueCurrency:v?.revenue_currency??s.currency??"MAD",revenueYear:v?.revenue_fiscal_year?.toString()??"2025",capacity:v?.operating_capacity?.toString()??"",capacityUnit:v?.capacity_unit??"",model:v?.business_model??"",website:v?.website_url??"",founded:v?.founded_year?.toString()??""});const {data:r}=await db.rpc("benchmark_subject_profile_readiness",{p_subject_id:id});setReadiness(Array.isArray(r)&&r[0]?r[0]:null);}}}>{subjects.map(s=><option key={s.id} value={s.id}>{s.subject_name}</option>)}</select><button type="button" className="pilot-tab" onClick={newCompany}>+ Nouvelle entreprise</button></div>
    </section>}
    {error&&<p className="message" role="alert">{error}</p>}
    {notice&&<p className="message" role="status">{notice}</p>}
    {readiness&&<section className="grid" style={{marginTop:18,gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))"}}>
      <article className="tile"><div className="num">{readiness.profile_completion_pct}%</div><h3>Profil renseigné</h3><p>Complétude des dimensions de comparaison</p></article>
      <article className="tile"><div className="num">{readiness.compatible_for_comparison?"Prêt":"À compléter"}</div><h3>Comparabilité</h3><p>{readiness.compatible_for_comparison?"Dimensions minimales disponibles":"Des informations de référence manquent"}</p></article>
    </section>}
    {readiness && readiness.missing_dimensions.length > 0 && <p className="pilot-hint">À compléter : {readiness.missing_dimensions.join(" · ")}</p>}
    {loading?<p className="lead">Chargement du profil…</p>:<form className="authcard pilot-wide-form" onSubmit={save}>
      <h2>Identité et activité</h2><p>Ces informations servent à classer l'entreprise dans la bonne cohorte métier.</p>
      <div className="pilot-form-grid">
        <div><label className="field">Nom commercial *</label><input required maxLength={160} value={form.name} onChange={e=>update("name",e.target.value)} placeholder="Nom de l'entreprise"/></div>
        <div><label className="field">Raison sociale</label><input maxLength={180} value={form.legal} onChange={e=>update("legal",e.target.value)}/></div>
        <div><label className="field">Activité principale *</label><select required value={form.industry} onChange={e=>update("industry",e.target.value)}><option value="">Sélectionner une activité</option>{activities.map(n=><option key={n.id} value={n.id}>{label(n)} · {n.code}</option>)}</select></div>
        <div><label className="field">Pays (ISO alpha-2) *</label><input required minLength={2} maxLength={2} value={form.country} onChange={e=>update("country",e.target.value.toUpperCase())}/></div>
        <div><label className="field">Région</label><input maxLength={120} value={form.region} onChange={e=>update("region",e.target.value)} placeholder="Casablanca-Settat"/></div>
        <div><label className="field">Ville</label><input maxLength={120} value={form.city} onChange={e=>update("city",e.target.value)} placeholder="Casablanca"/></div>
        <div><label className="field">Taille de l'entreprise *</label><select value={form.size} onChange={e=>update("size",e.target.value)}><option value="micro">Micro-entreprise</option><option value="small">Petite entreprise</option><option value="medium">Moyenne entreprise</option><option value="large">Grande entreprise</option><option value="enterprise">Entreprise de très grande taille</option></select></div>
        <div><label className="field">Devise principale</label><input maxLength={3} value={form.currency} onChange={e=>update("currency",e.target.value.toUpperCase())}/></div>
        <div><label className="field">Année de création</label><input type="number" min="1800" max={new Date().getFullYear()} value={form.founded} onChange={e=>update("founded",e.target.value)} placeholder="2018"/></div>
        <div><label className="field">Site web</label><input type="url" value={form.website} onChange={e=>update("website",e.target.value)} placeholder="https://…"/></div>
      </div>
      <div className="sectionhead"><div><h2>Dimension économique</h2><p>Utilisée pour rapprocher les entreprises de taille et de capacité comparables.</p></div></div>
      <div className="pilot-form-grid">
        <div><label className="field">Effectif total</label><input type="number" min="0" value={form.employees} onChange={e=>update("employees",e.target.value)} placeholder="Nombre de salariés"/></div>
        <div><label className="field">Tranche de chiffre d'affaires annuel</label><select value={form.revenueBand} onChange={e=>update("revenueBand",e.target.value)}><option value="">Non renseigné</option><option value="under_1m">Moins de 1 million</option><option value="1m_5m">1 à 5 millions</option><option value="5m_20m">5 à 20 millions</option><option value="20m_100m">20 à 100 millions</option><option value="100m_500m">100 à 500 millions</option><option value="over_500m">Plus de 500 millions</option></select></div>
        <div><label className="field">Chiffre d'affaires exact (facultatif)</label><input type="number" min="0" step="0.01" value={form.revenue} onChange={e=>update("revenue",e.target.value)} placeholder="Montant annuel"/></div>
        <div><label className="field">Devise du chiffre d'affaires</label><input maxLength={3} value={form.revenueCurrency} onChange={e=>update("revenueCurrency",e.target.value.toUpperCase())}/></div>
        <div><label className="field">Année financière</label><input type="number" min="2000" max={new Date().getFullYear()+1} value={form.revenueYear} onChange={e=>update("revenueYear",e.target.value)}/></div>
        <div><label className="field">Capacité opérationnelle</label><input type="number" min="0" step="0.0001" value={form.capacity} onChange={e=>update("capacity",e.target.value)} placeholder="Ex. 1200"/></div>
        <div><label className="field">Unité de capacité</label><input maxLength={60} value={form.capacityUnit} onChange={e=>update("capacityUnit",e.target.value)} placeholder="chambres, tonnes/an, clients…"/></div>
        <div><label className="field">Modèle économique</label><input maxLength={120} value={form.model} onChange={e=>update("model",e.target.value)} placeholder="B2B, B2C, abonnement…"/></div>
      </div>
      <p className="pilot-hint">Le chiffre d'affaires exact est facultatif. Une tranche suffit pour améliorer la comparabilité. Les montants déclarés ne seront jamais publiés individuellement.</p>
      <button className="btn" disabled={busy}>{busy?"Enregistrement…":"Enregistrer le profil entreprise"}</button>
    </form>}
    <footer className="footer"><span>© 2026 GENESIS Benchmark</span><span>Profil privé · Comparabilité méthodologique</span></footer>
  </main>;
}
