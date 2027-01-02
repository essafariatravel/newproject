import "server-only";
import { messageNoticeId } from "@/lib/visa-os-gmail/portal-gmail";
import { sessionScope } from "@/lib/agency-workspace-scope";
import { cookies } from "next/headers";
import { workspaceQuery, workspaceSelect } from "./query";
import { qualifiedTable as table } from "@/lib/database-schema";
import { listBankAccounts } from "@/lib/bank-accounts";
import { hasPermission } from "@/lib/rbac";
import { canAccessGroups } from "@/lib/group-access";
import { GROUP_MAX } from "@/lib/group-policy";
import { AppError } from "@/lib/types";
import { algeriaToday } from "@/lib/travel-deadline";
import { getUiLocale } from "@/lib/ui-i18n";
import { minimumExpiry, vaultEnabled } from "@/lib/traveller-hub-policy";
import { NATIONALITIES,nationalityLabel } from "@/lib/nationalities";
import { prioritizeFavorites } from "@/lib/agency-preference-values";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { listAgencyNotifications } from "@/lib/agency-notification-center";
import { businessLabel } from "@/lib/business-labels";
import { publicContactDetails } from "@/lib/public-contact";
import { catalogueForWorkspace } from "./catalogue";
import { assertMember,dossiersFor,peopleFor,type Member } from "./dossiers";

// The former preference was often saved as "priority" by unrelated settings.
// Honour explicit new choices and keep previously selected alphabetical lists.
export const orderCookie="evos_panorama_sort_v2";
export function agencyOrder(memberId:string,current?:string,legacy?:string) {
  if(current===memberId+".priority")return "priority";
  if(current===memberId+".name"||(!current&&legacy===memberId+".name"))return "name";
  return "recent";
}
export const soundCookie="evos_agency_panorama_sound";
export function canReadLedger(member:Member){
  return hasPermission(member,"wallet.view.own")&&hasPermission(member,"transactions.view.own");
}
type Agency={name:string;legal:string;addr:string;city:string;country:string;email:string;tel:string;
  bill:string|null;tax:string|null;billingEmail:string|null;balance:string|null;logo:boolean;created:Date};
async function readAgency(member:Member){
  const financial=canReadLedger(member);
  const result=await workspaceQuery<Agency>(`select coalesce(nullif(g.trading_name,''),g.legal_name) name,g.legal_name legal,
    coalesce(g.address_line,'') addr,coalesce(g.city,'') city,coalesce(g.country,'') country,
    coalesce(g.email,'') email,coalesce(g.phone,'') tel,g.created_at created,g.logo_key is not null logo,
    ${hasPermission(member,"wallet.view.own")?"g.balance::text":"null"} balance,
    ${financial?'g.billing_name bill,g.billing_email "billingEmail",g.billing_tax_id tax':'null bill,null "billingEmail",null tax'}
    from ${table("agencies")} g join ${table("users")} u on u.agency_id=g.id
    where g.id=$1 and u.id=$2 and g.status='ACTIVE' and u.status='ACTIVE' and u.role=$3`,
    [member.agencyId,member.id,member.role]);
  const row=result.rows[0];
  if(!row)throw new AppError("FORBIDDEN","Unavailable");
  return {...row,logo:row.logo?"/api/agencies/"+member.agencyId+"/logo":null};
}
type Entry={id:string;reference:string;at:Date;before:string;after:string;ref:string|null;topup:string|null;type:string};
type Topup={id:string;key:string;at:Date;amount:string;note:string;proof:string;status:string};
type OptionalSection="notices"|"banks"|"contact";
async function optionalSection<T>(section:OptionalSection,unavailable:OptionalSection[],read:()=>Promise<T>){
  try{return await read()}
  catch(error){
    if(error instanceof AppError&&["UNAUTHENTICATED","SESSION_CHANGED","FORBIDDEN"].includes(error.code))throw error;
    unavailable.push(section);
    return undefined;
  }
}
// The public settings loader treats database errors as an empty configuration.
// Here an outage must instead preserve the last confirmed contact and retry.
async function readContact(){
  const keys=["site.contactEmail","site.contactPhone","site.address","site.officeHours","site.social"];
  const {rows}=await workspaceQuery<{key:string;value:unknown}>(
    `select key,value from ${table("site_settings")} where key=any($1::text[])`,[keys]);
  return publicContactDetails(Object.fromEntries(rows.map(row=>[row.key,row.value])));
}

export async function financeFor(member:Member,unavailable:OptionalSection[]=[]){
  assertMember(member);
  if(!canReadLedger(member))return {ledger:[],topups:[],banks:[]};
  const [entries,requests,banks]=await Promise.all([
    workspaceQuery<Entry>(`select w.id,w.reference,w.created_at at,w.balance_before::text "before",w.balance_after::text "after",
      a.reference ref,t.reference topup,w.type from ${table("wallet_transactions")} w
      left join ${table("applications")} a on a.id=w.application_id and a.agency_id=w.agency_id
      left join ${table("wallet_topup_requests")} t on t.wallet_transaction_id=w.id and t.agency_id=w.agency_id
      where w.agency_id=$1 and w.currency='DZD' order by w.created_at desc,w.reference desc,w.id desc`,[member.agencyId]),
    workspaceQuery<Topup>(`select t.reference id,t.id "key",t.created_at at,t.amount::text amount,t.note,
      t.proof_filename proof,t.status from ${table("wallet_topup_requests")} t
      where t.agency_id=$1 and t.currency='DZD' order by t.created_at desc,t.id desc`,[member.agencyId]),
    optionalSection("banks",unavailable,()=>workspaceSelect(reader=>listBankAccounts(member,reader)))
  ]);
  return {ledger:entries.rows,topups:requests.rows,banks:(banks??[]).map(({holderName,bankName,rib})=>({holderName,bankName,rib}))};
}

export async function noticesFor(member:Member,workspaceHistory:"full"|"updates"="full"){
  assertMember(member);
  const financial=canReadLedger(member);
  const list=await workspaceSelect(reader=>listAgencyNotifications(
    member.id,100,"all",{agencyId:member.agencyId,financial,requestContext:true,workspaceHistory},reader));
  return list.flatMap(n=>{
    const wallet=n.type.includes("WALLET")||n.type==="TOPUP_REQUESTED";
    if(wallet&&!financial)return [];
    const kind=wallet?"wallet":n.type==="MESSAGE_POSTED"?"message":n.type.startsWith("TRAVELLER_")?"person":
      n.type.startsWith("DOCUMENT_")||n.type==="RESUBMISSION_REQUIRED"?"doc":"case";
    const profile=kind==="person"?n.link?.match(/^\/portal\/applicants\/([a-f0-9-]{36})(?:[?#]|$)/i)?.[1]:undefined;
    const filed=n.type==="STATUS_CHANGED"&&n.title==="Application "+n.reference+": Filing confirmed";
    return [{id:n.id,kind,profile,ref:n.reference??n.topupReference??n.ledgerReference??"",read:!!n.readAt,at:n.createdAt,
      title:filed?"Demande déposée":businessLabel(n.type,"fr"),titleEn:filed?"Application filed":businessLabel(n.type,"en"),titleAr:filed?"تم إيداع الطلب":businessLabel(n.type,"ar"),
      body:[n.travellerName,n.requestNameFr??n.requestName,n.topupReference,n.ledgerReference,n.reference].filter(Boolean).join(" · ")}];
  });
}

export const workspaceParts=["agency","cases","people","finance","messages","notices","contact"] as const;
type Part=typeof workspaceParts[number];

async function messagesFor(member:Member) {
  assertMember(member);
  if(!hasPermission(member,"communications.post.agency"))throw new AppError("FORBIDDEN","Unavailable");
  const {rows}=await workspaceQuery<{id:string;applicationId:string;agency:boolean;body:string;at:Date}>(`
    select m.id,m.application_id "applicationId",u.agency_id is not null agency,m.body,m.created_at at
    from ${table("communications")} m join ${table("applications")} a on a.id=m.application_id
    join ${table("users")} u on u.id=m.author_id
    where a.agency_id=$1 and m.visibility='AGENCY' and (u.agency_id is null or u.agency_id=a.agency_id)
    order by m.application_id,m.created_at,m.id`,[member.agencyId]);
  return rows.map(m=>m.agency?m:{...m,noticeId:messageNoticeId(m.id,member.id)});
}

export async function caseHistoryFor(member:Member,id:string){
  const [item]=await dossiersFor(member,"history",id);
  if(!item)throw new AppError("NOT_FOUND","Unavailable");
  return {steps:item.steps,scope:sessionScope(member)};
}

// Only requested slices are read or returned. A failed optional read is
// omitted so an existing tab can retain its last confirmed snapshot.
export async function readWorkspaceParts(member:Member,parts:readonly Part[]){
  assertMember(member);
  const want=new Set(parts);
  if(want.has("finance")&&!canReadLedger(member))throw new AppError("FORBIDDEN","Unavailable");
  const unavailable:OptionalSection[]=[];
  const [agency,cases,people,finance,messages,notices,contact]=await Promise.all([
    want.has("agency")?readAgency(member):undefined,
    want.has("cases")?dossiersFor(member,"index"):undefined,
    want.has("people")?peopleFor(member):undefined,
    want.has("finance")?financeFor(member,unavailable):undefined,
    want.has("messages")?messagesFor(member):undefined,
    want.has("notices")?optionalSection("notices",unavailable,()=>noticesFor(member,want.size===1?"updates":"full")):undefined,
    want.has("contact")?optionalSection("contact",unavailable,readContact):undefined,
  ]);
  return {scope:sessionScope(member),unavailable,
    ...(agency&&{agency}),...(cases&&{cases}),...(people&&{people}),...(finance&&{finance}),
    ...(messages&&{messages}),...(notices&&{notices}),...(contact&&{contact})};
}

export async function readWorkspace(member:Member,lang?:string,complete=false){
  assertMember(member);
  const unavailable:OptionalSection[]=[];
  const [agency,cases,people,notices,locale,prefs,catalogue,contact,store,finance]=await Promise.all([
    readAgency(member),dossiersFor(member,complete?"all":"index"),peopleFor(member),
    optionalSection("notices",unavailable,()=>noticesFor(member)),getUiLocale({lang}),
    readAgencyPrefs(member.id),catalogueForWorkspace(),
    optionalSection("contact",unavailable,readContact),cookies(),
    complete?financeFor(member,unavailable):undefined,
  ]);
  const today=algeriaToday();
  const ids=catalogue.offers.map(o=>o.countryId);
  const admin=member.role==="AGENCY_ADMIN";
  return {
    scope:sessionScope(member),today,minimumExpiry:minimumExpiry(today),
    me:{name:member.name,email:member.email,admin},
    can:{create:hasPermission(member,"applications.create"),ledger:canReadLedger(member),fund:admin&&canReadLedger(member),
      post:hasPermission(member,"communications.post.agency"),vault:vaultEnabled(),groups:canAccessGroups(member),
      maxParty:canAccessGroups(member)?GROUP_MAX:1},
    preferences:{...prefs,lang:locale,
      sort:agencyOrder(member.id,store.get(orderCookie)?.value,store.get("evos_panorama_sort")?.value),
      favorites:prioritizeFavorites(prefs.favorites,ids,ids),
      sound:store.get(soundCookie)?.value===member.id},
    nationalities:NATIONALITIES.map(n=>[n.code,nationalityLabel(n.code,"fr"),nationalityLabel(n.code,"en"),nationalityLabel(n.code,"ar")]),
    agency,contact:contact??{email:"",phone:"",address:"",officeHours:"",social:{}},cases,people,
    finance:finance??{ledger:[],topups:[],banks:[],deferred:canReadLedger(member)},notices:notices??[],unavailable,...catalogue
  };
}
