import { TravellerSections } from "../traveller-sections";
import { activeVisaOptions } from "@/lib/queries";
import {previewExceedsLimit} from "@/lib/document-preview-limits";
import {supportsDocumentPreview} from "../../applications/document-preview-blob";
import {DocumentPreviewButton,DocumentViewerProvider} from "../../applications/document-viewer";
import {travellerVisas} from "@/lib/traveller-visa-dates";
import {TravellerVisaHistory} from "../traveller-visa-history";
import {TravellerLifecycle} from "../traveller-lifecycle";
import {canConsolidate} from "@/lib/traveller-hub-policy";
import {countryName} from "@/lib/country-names";
import {NATIONALITIES} from "@/lib/nationalities";
import {TravellerVault} from "../traveller-vault";
import {vaultList,vaultTypes} from "@/lib/traveller-vault";
import {vaultEnabled,passportKey,civilDate,profileIdentityComplete} from "@/lib/traveller-hub-policy";
import {vaultCopy} from "@/lib/traveller-vault-copy";
import {TravellerProfileForm} from "../traveller-profile-form";
import Link from "next/link";
import {notFound} from "next/navigation";
import {portalPageUser} from "@/lib/page-auth";
import { getUiLocale, localizedStatusName, localizedDocStatus } from "@/lib/ui-i18n";
import { agencyDocumentName } from "@/app/portal/agency-document-name";
import {travellerProfile,travellerDocuments} from "@/lib/traveller-hub";
import {hubCopy} from "@/lib/traveller-hub-copy";
import {hubEnabled,expiryState,maskPassport} from "@/lib/traveller-hub-policy";
import {algeriaToday} from "@/lib/travel-deadline";
import {formatDate,bytes} from "@/lib/format";
import {nationalityLabel} from "@/lib/nationalities";
import {hasPermission} from "@/lib/rbac";
export const dynamic="force-dynamic";
export default async function TravellerPage({params}:{params:Promise<{id:string}>}){
 if(!hubEnabled())notFound();const user=await portalPageUser(),locale=await getUiLocale(),t=hubCopy[locale],{id}=await params;
 if(!hasPermission(user,"applicants.view.all"))notFound();
 const profile=await travellerProfile(user,id);if(!profile)notFound();
 const a=profile.anchor,state=profileIdentityComplete(a.passport,a.expiry)?expiryState(a.expiry,algeriaToday()):"unknown",docs=await travellerDocuments(user,profile).catch(()=>null);
 const enabled=vaultEnabled()&&hasPermission(user,"documents.view.all");const visas=enabled?await travellerVisas(user,a.id).catch(()=>null):null;const vt=vaultCopy[locale];const saved=enabled?await vaultList(user,a.id).catch(()=>null):null;const canUpload=enabled&&hasPermission(user,"documents.upload.own")&&hasPermission(user,"applications.create");const types=canUpload?await vaultTypes(user).catch(()=>null):[];
 const files=(docs??[])
   .filter(d=>supportsDocumentPreview(d.mime)&&!previewExceedsLimit(d.size))
   .map(d=>({id:d.id,name:d.filename,mime:d.mime,scope:d.reference||d.id,
     label:agencyDocumentName(d.code,d.label,locale),size:bytes(d.size),date:formatDate(d.created_at,locale)}));
 const previews=new Set(files.map(d=>d.id));
 const previewLabel={fr:"Aperçu",en:"Preview",ar:"معاينة"}[locale];
 function documentActions(file:{id:string;filename:string;reference:string}){
   const context=<span className="sr-only"> · <bdi>{file.filename}</bdi> · <bdi>{file.reference}</bdi></span>;
   return <div style={{display:"flex",gap:"12px",flexWrap:"wrap"}}>
     {previews.has(file.id)&&<DocumentPreviewButton id={file.id} locale={locale}>{previewLabel}{context}</DocumentPreviewButton>}
     <a href={"/api/documents/"+encodeURIComponent(file.id)} download className="booking-link">{t.download}{context}</a>
   </div>;
 }
 const openOffers=new Set(!a.archived_at&&profile.history.length&&hasPermission(user,"applications.create")?(await activeVisaOptions().catch(()=>[])).map(p=>p.id):[]);
 return <section className="th-hub" dir={locale==="ar"?"rtl":"ltr"}><Link className="th-back" href="/portal/applicants">{locale==="ar"?"›":"‹"} {t.back}</Link><header className="th-header"><div><h1>{a.name}</h1><p>{nationalityLabel(a.nationality,locale)}{a.reference?<> · <bdi>{a.reference}</bdi></>:null}</p></div><div className="th-header-actions">{!a.archived_at&&hasPermission(user,"applications.create")?<TravellerProfileForm key={a.id+":"+a.version} locale={locale} initial={{id:a.id,version:a.version,name:a.name,nationality:a.nationality,passport:a.passport,expiry:a.expiry,dob:a.dob}}/>:null}{!a.archived_at&&hasPermission(user,"applications.create")?<Link className="btn-primary" href={"/portal/applications/new?traveller="+a.id}>{t.repeat}</Link>:null}</div></header>{!a.archived_at&&!profileIdentityComplete(a.passport,a.expiry)?<p className="th-note" role="status">{({fr:"Complétez le numéro et la date d’expiration du passeport pour activer le coffre et la réutilisation automatique. Les anciennes demandes restent inchangées.",en:"Complete passport number and expiry to enable the vault and automatic reuse. Previous applications remain unchanged.",ar:"أكملوا رقم جواز السفر وتاريخ انتهائه لتفعيل الخزانة والاسترجاع التلقائي. تبقى الطلبات السابقة دون تغيير."}[locale])}</p>:null}
 <div className="th-meta"><div><small>{t.passport}</small><strong><bdi>{maskPassport(a.passport)}</bdi></strong></div><div><small>{t.expiry}</small><strong><bdi>{formatDate(a.expiry,locale)}</bdi></strong><span className="th-status" data-state={state}>{state==="valid"?t.valid:state==="renew"?t.renewState:state==="expired"?t.expired:t.unknownState}</span></div><div><small>{t.cases}</small><strong><bdi>{a.case_count}</bdi></strong></div></div>
 <TravellerSections key={a.id} locale={locale} counts={[a.case_count,enabled?saved?.filter(r=>r.latest).length??null:docs?.length??null,visas?.length??null]}
 history={<section id="traveller-cases" tabIndex={-1} style={{scrollMarginBlockStart:"112px"}}><h2>{t.history}</h2>{!profile.history.length?<p className="th-note">{t.noHistory}</p>:null}{profile.history.map(r=><div className="p36-rebook" key={r.id}><Link className="th-history" href={"/portal/applications/"+r.application_id}><div><strong>{countryName({name:r.country_name,iso2:NATIONALITIES.find(n=>n.en.toLowerCase()===r.country_name.toLowerCase())?.code},locale)} · {r.visa_type_name}</strong><small><bdi>{r.reference}</bdi> · {formatDate(r.activity_at,locale)}</small></div><span>{localizedStatusName(r.status_code,r.status_name,locale)} {locale==="ar"?"←":"→"}</span></Link>
 {openOffers.has(r.visa_type_id)&&r.country_id?<Link className="p36-command" prefetch={false}
 href={"/portal/applications/new?"+new URLSearchParams({destination:r.country_id,programme:r.visa_type_id,traveller:a.id}).toString()}>
 {{fr:"Même formule",en:"Same option",ar:"نفس الصيغة"}[locale]}<span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link>:null}</div>)}{a.case_count>100?<p className="th-note">{t.partial}</p>:null}{!enabled?<p className="th-note">{t.noRenewal}</p>:null}</section>}
 documents={<><div id="traveller-vault">{enabled?(saved===null?<p role="alert">{t.unavailable}</p>:<TravellerVault locale={locale} id={a.id} version={a.version} types={types??[]} typesUnavailable={canUpload&&(!types||!types.length)} rows={saved.map(r=>({...r,created_at:r.created_at.toISOString()}))} ready={Boolean(!a.archived_at&&passportKey(a.passport)&&civilDate(a.expiry))} today={algeriaToday()}/>):null}</div><section id="traveller-documents" tabIndex={-1} style={{scrollMarginBlockStart:"112px"}}><h2>{enabled?vt.historical:t.documents}</h2><DocumentViewerProvider files={files} locale={locale}>{docs===null?<p role="alert" className="th-note">{t.unavailable}</p>:docs.length?[...new Set(docs.map(d=>d.type_id))].map(typeId=>{const group=docs.filter(d=>d.type_id===typeId),d=group[0]!;return <article key={d.id} className="th-doc"><div><strong>{agencyDocumentName(d.code,d.label,locale)}</strong><small className="th-filename"><bdi>{d.filename}</bdi></small><small>{bytes(d.size)} · {formatDate(d.created_at,locale)} · <bdi>{d.reference}</bdi></small><small>{localizedDocStatus(d.status,locale,d.status)} · {d.reusable?t.reuse:t.notReusable}</small></div>{documentActions(d)}{group.length>1?<details className="th-version-history"><summary>{vt.history} ({group.length-1})</summary>{group.slice(1).map(x=><div key={x.id} className="th-old-version"><small><bdi>{x.filename} · {x.reference}</bdi></small>{documentActions(x)}</div>)}</details>:null}</article>}):<p className="th-note">{t.noDocs}</p>}{docs?.length===100?<p className="th-note">{t.docLimit}</p>:null}</DocumentViewerProvider></section></>}
 visas={enabled?<div id="traveller-visas">{enabled?(visas===null?<p role="alert">{t.unavailable}</p>:<TravellerVisaHistory locale={locale} profileId={a.id} today={algeriaToday()} canEdit={user.role==="AGENCY_ADMIN"&&!a.archived_at} visas={visas.map(v=>({...v,country:countryName({name:v.country,iso2:NATIONALITIES.find(n=>n.en.toLowerCase()===v.country.toLowerCase())?.code},locale)}))}/>):null}</div>:null}/>
 {vaultEnabled()&&user.role==="AGENCY_ADMIN"?<TravellerLifecycle locale={locale} id={a.id} version={a.version} archived={Boolean(a.archived_at)} mergedInto={a.merged_into??null} anchor={{id:a.id,name:a.name,passport:maskPassport(a.passport),expiry:a.expiry,dob:a.dob,version:a.version,eligible:false}} candidates={profile.candidates.map(c=>({id:c.id,name:c.name,passport:maskPassport(c.passport),expiry:c.expiry,dob:c.dob,version:c.version,eligible:canConsolidate({...a,expiry:a.expiry??""},{...c,expiry:c.expiry??""})}))}/>:null}{profile.candidates.length?<section className="th-candidates"><h2>{t.candidate}</h2><p className="th-note">{t.candidateNote}</p>{profile.candidates.map(c=><Link className="th-history" key={c.id} href={"/portal/applicants/"+c.id}><div><strong>{c.name}</strong><small><bdi>{c.reference} · {maskPassport(c.passport)}</bdi></small></div><span>{formatDate(c.activity_at,locale)} {locale==="ar"?"←":"→"}</span></Link>)}</section>:null}</section>
}
