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
import { Mark } from "../../applications/register-icon";
import {TravellerOptions} from "../traveller-options";
import { PassportNumber } from "../passport-number";

export async function TravellerRecord({id,embedded=false}:{id:string;embedded?:boolean}){
 if(!hubEnabled())notFound();
 const user=await portalPageUser(),locale=await getUiLocale(),t=hubCopy[locale];
 if(!hasPermission(user,"applicants.view.all"))notFound();
 const profile=await travellerProfile(user,id);if(!profile)notFound();
 const a=profile.anchor,state=profileIdentityComplete(a.passport,a.expiry)?expiryState(a.expiry,algeriaToday()):"unknown";
 const enabled=vaultEnabled()&&hasPermission(user,"documents.view.all");
 const vt=vaultCopy[locale];
 const canEdit=!a.archived_at&&hasPermission(user,"applications.create");
 const canUpload=enabled&&hasPermission(user,"documents.upload.own")&&hasPermission(user,"applications.create");
 const [docs,visas,saved,types,offers]=await Promise.all([
   travellerDocuments(user,profile).catch(()=>null),
   enabled?travellerVisas(user,a.id).catch(()=>null):null,
   enabled?vaultList(user,a.id).catch(()=>null):null,
   canUpload?vaultTypes(user).catch(()=>null):[],
   canEdit&&profile.history.length?activeVisaOptions().catch(()=>[]):[]
 ]);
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
 const openOffers=new Set(offers.map(p=>p.id));
 const manage=vaultEnabled()&&user.role==="AGENCY_ADMIN";
 const Title=embedded?"h2":"h1";
 const dob=civilDate(a.dob);
 return <section className="th-hub p36-person" dir={locale==="ar"?"rtl":"ltr"}>
   {!embedded&&<Link className="th-back" href="/portal/applicants">{locale==="ar"?"›":"‹"} {t.back}</Link>}
   <header className="th-header">
     <div>
       <Title><bdi>{a.name}</bdi></Title>
       <p>{nationalityLabel(a.nationality,locale)}{dob&&<> · <bdi dir="ltr">{locale==="en"?dob:dob.split("-").reverse().join("/")}</bdi></>}</p>
     </div>
     <div className="th-header-actions">
       {canEdit&&<Link prefetch={false} className="btn-primary" href={"/portal/applications/new?traveller="+a.id}><Mark name="plus"/>{t.new}</Link>}
       {embedded&&<TravellerOptions locale={locale} id={a.id} manage={manage}/>}
     </div>
   </header>
   {!a.archived_at&&!profileIdentityComplete(a.passport,a.expiry)?<p className="th-note" role="status">{({fr:"Complétez le numéro et la date d’expiration du passeport pour activer le coffre et la réutilisation automatique. Les anciennes demandes restent inchangées.",en:"Complete passport number and expiry to enable the vault and automatic reuse. Previous applications remain unchanged.",ar:"أكملوا رقم جواز السفر وتاريخ انتهائه لتفعيل الخزانة والاسترجاع التلقائي. تبقى الطلبات السابقة دون تغيير."}[locale])}</p>:null}
 <div className="th-meta">
   <svg className="p36-passport" aria-hidden="true" width="36" height="46" viewBox="0 0 36 46" fill="none">
     <rect x="1" width="34" height="46" rx="4" fill="currentColor"/>
     <path d="M5 0v46" stroke="white" opacity=".25"/>
     <g transform="translate(19 19)" stroke="#fff" strokeWidth="1.2">
       <circle r="8.5"/><ellipse rx="3.8" ry="8.5"/><path d="M-8.5 0h17M-7-5q7 3 14 0M-7 5q7-3 14 0M-5 15H5"/>
     </g>
   </svg>
   <div>
     <small>{t.passport}</small>
     {canEdit&&a.passport?<PassportNumber key={a.id+":"+a.version} locale={locale} number={a.passport}/>:<strong><bdi>{maskPassport(a.passport)}</bdi></strong>}
   </div>
   <div>
     <small>{t.expiry}</small><strong><bdi>{formatDate(a.expiry,locale)}</bdi></strong>
     <span className={state==="valid"?"sr-only":"th-status"} data-state={state}>{state==="valid"?t.valid:state==="renew"?t.renewState:state==="expired"?t.expired:t.unknownState}</span>
   </div>
   {canEdit&&<TravellerProfileForm key={a.id+":"+a.version} locale={locale} initial={{id:a.id,version:a.version,name:a.name,nationality:a.nationality,passport:a.passport,expiry:a.expiry,dob:a.dob}}/>}
 </div>
 {manage&&profile.candidates.length>0&&<a className="p36-person-compare" href="#traveller-management"><Mark name="copy"/>{t.candidate}<Mark name="next"/></a>}
 <TravellerSections key={a.id} locale={locale} counts={[a.case_count,enabled?saved?.filter(r=>r.latest).length??null:docs?.length??null,visas?.length??null]}
 history={<section id="traveller-cases" tabIndex={-1} style={{scrollMarginBlockStart:"112px"}}><h2 className="sr-only">{t.history}</h2>{!profile.history.length?<p className="th-note">{t.noHistory}</p>:null}{profile.history.map(r=><div className="p36-rebook" key={r.id}><Link className="th-history" href={"/portal/applications/"+r.application_id}><div><strong>{countryName({name:r.country_name,iso2:NATIONALITIES.find(n=>n.en.toLowerCase()===r.country_name.toLowerCase())?.code},locale)}</strong><small><bdi>{r.reference}</bdi> · {r.visa_type_name}</small></div><span>{localizedStatusName(r.status_code,r.status_name,locale)} <Mark name="chevronNext"/></span></Link>
 {openOffers.has(r.visa_type_id)&&r.country_id?<Link className="p36-command" prefetch={false}
 href={"/portal/applications/new?"+new URLSearchParams({destination:r.country_id,programme:r.visa_type_id,traveller:a.id}).toString()}>
 <Mark name="place"/>{{fr:"Même pays",en:"Same destination",ar:"نفس الوجهة"}[locale]}</Link>:null}</div>)}{a.case_count>100?<p className="th-note">{t.partial}</p>:null}{!enabled?<p className="th-note">{t.noRenewal}</p>:null}</section>}
 documents={<><div id="traveller-vault">{enabled?(saved===null?<p role="alert">{t.unavailable}</p>:<TravellerVault locale={locale} id={a.id} version={a.version} types={types??[]} typesUnavailable={canUpload&&(!types||!types.length)} rows={saved.map(r=>({...r,created_at:r.created_at.toISOString()}))} ready={Boolean(!a.archived_at&&passportKey(a.passport)&&civilDate(a.expiry))} today={algeriaToday()}/>):null}</div><section id="traveller-documents" tabIndex={-1} style={{scrollMarginBlockStart:"112px"}}><h2>{enabled?vt.historical:t.documents}</h2><DocumentViewerProvider files={files} locale={locale}>{docs===null?<p role="alert" className="th-note">{t.unavailable}</p>:docs.length?[...new Set(docs.map(d=>d.type_id))].map(typeId=>{const group=docs.filter(d=>d.type_id===typeId),d=group[0]!;return <article key={d.id} className="th-doc"><div><strong>{agencyDocumentName(d.code,d.label,locale)}</strong><small className="th-filename"><bdi>{d.filename}</bdi></small><small>{bytes(d.size)} · {formatDate(d.created_at,locale)} · <bdi>{d.reference}</bdi></small><small>{localizedDocStatus(d.status,locale,d.status)} · {d.reusable?t.reuse:t.notReusable}</small></div>{documentActions(d)}{group.length>1?<details className="th-version-history"><summary>{vt.history} ({group.length-1})</summary>{group.slice(1).map(x=><div key={x.id} className="th-old-version"><small><bdi>{x.filename} · {x.reference}</bdi></small>{documentActions(x)}</div>)}</details>:null}</article>}):<p className="th-note">{t.noDocs}</p>}{docs?.length===100?<p className="th-note">{t.docLimit}</p>:null}</DocumentViewerProvider></section></>}
 visas={enabled?<div id="traveller-visas">{enabled?(visas===null?<p role="alert">{t.unavailable}</p>:<TravellerVisaHistory locale={locale} profileId={a.id} today={algeriaToday()} canEdit={user.role==="AGENCY_ADMIN"&&!a.archived_at} visas={visas.map(v=>({...v,country:countryName({name:v.country,iso2:NATIONALITIES.find(n=>n.en.toLowerCase()===v.country.toLowerCase())?.code},locale)}))}/>):null}</div>:null}/>
 {manage?<TravellerLifecycle locale={locale} id={a.id} version={a.version} archived={Boolean(a.archived_at)} mergedInto={a.merged_into??null} anchor={{id:a.id,name:a.name,passport:maskPassport(a.passport),expiry:a.expiry,dob:a.dob,version:a.version,eligible:false}} candidates={profile.candidates.map(c=>({id:c.id,name:c.name,passport:maskPassport(c.passport),expiry:c.expiry,dob:c.dob,version:c.version,eligible:canConsolidate({...a,expiry:a.expiry??""},{...c,expiry:c.expiry??""})}))}/>:null}{profile.candidates.length?<section className="th-candidates"><h2>{t.candidate}</h2><p className="th-note">{t.candidateNote}</p>{profile.candidates.map(c=><Link className="th-history" key={c.id} href={"/portal/applicants/"+c.id}><div><strong>{c.name}</strong><small><bdi>{c.reference} · {maskPassport(c.passport)}</bdi></small></div><span>{formatDate(c.activity_at,locale)} {locale==="ar"?"←":"→"}</span></Link>)}</section>:null}</section>
}
