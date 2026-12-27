import "server-only";
import { sessionScope } from "@/lib/agency-workspace-scope";
import { cookies } from "next/headers";
import { pool } from "@/lib/db";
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
import { getSiteSettings } from "@/lib/settings";
import { publicContactDetails } from "@/lib/public-contact";
import { catalogueForWorkspace } from "./catalogue";
import { assertMember,dossiersFor,peopleFor,type Member } from "./dossiers";

export const orderCookie="evos_panorama_sort";
export const soundCookie="evos_agency_panorama_sound";
export function canReadLedger(member:Member){
  return hasPermission(member,"wallet.view.own")&&hasPermission(member,"transactions.view.own");
}
type Agency={name:string;legal:string;addr:string;city:string;country:string;email:string;tel:string;
  bill:string|null;tax:string|null;billingEmail:string|null;balance:string|null;logo:boolean;created:Date};
async function readAgency(member:Member){
  const financial=canReadLedger(member);
  const result=await pool.query<Agency>(`select coalesce(nullif(g.trading_name,''),g.legal_name) name,g.legal_name legal,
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
export async function financeFor(member:Member){
  assertMember(member);
  if(!canReadLedger(member))return {ledger:[],topups:[],banks:[]};
  const [entries,requests,banks]=await Promise.all([
    pool.query<Entry>(`select w.id,w.reference,w.created_at at,w.balance_before::text "before",w.balance_after::text "after",
      a.reference ref,t.reference topup,w.type from ${table("wallet_transactions")} w
      left join ${table("applications")} a on a.id=w.application_id and a.agency_id=w.agency_id
      left join ${table("wallet_topup_requests")} t on t.wallet_transaction_id=w.id and t.agency_id=w.agency_id
      where w.agency_id=$1 and w.currency='DZD' order by w.created_at desc,w.reference desc,w.id desc`,[member.agencyId]),
    pool.query<Topup>(`select t.reference id,t.id "key",t.created_at at,t.amount::text amount,t.note,
      t.proof_filename proof,t.status from ${table("wallet_topup_requests")} t
      where t.agency_id=$1 and t.currency='DZD' order by t.created_at desc,t.id desc`,[member.agencyId]),
    listBankAccounts(member)
  ]);
  return {ledger:entries.rows,topups:requests.rows,banks:banks.map(({holderName,bankName,rib})=>({holderName,bankName,rib}))};
}

export async function noticesFor(member:Member){
  assertMember(member);
  const financial=canReadLedger(member);
  const list=await listAgencyNotifications(member.id,100,"all",{agencyId:member.agencyId,financial,requestContext:true});
  return list.flatMap(n=>{
    const wallet=n.type.includes("WALLET")||n.type==="TOPUP_REQUESTED";
    if(wallet&&!financial)return [];
    const kind=wallet?"wallet":n.type==="MESSAGE_POSTED"?"message":n.type.startsWith("TRAVELLER_")?"person":
      n.type.startsWith("DOCUMENT_")||n.type==="RESUBMISSION_REQUIRED"?"doc":"case";
    const profile=kind==="person"?n.link?.match(/^\/portal\/applicants\/([a-f0-9-]{36})(?:[?#]|$)/i)?.[1]:undefined;
    return [{id:n.id,kind,profile,ref:n.reference??n.topupReference??n.ledgerReference??"",read:!!n.readAt,at:n.createdAt,
      title:businessLabel(n.type,"fr"),titleEn:businessLabel(n.type,"en"),titleAr:businessLabel(n.type,"ar"),
      body:[n.travellerName,n.requestNameFr??n.requestName,n.topupReference,n.ledgerReference,n.reference].filter(Boolean).join(" · ")}];
  });
}

export async function readWorkspace(member:Member,lang?:string){
  assertMember(member);
  const [agency,cases,people,finance,notices,locale,prefs,catalogue,contact,store]=await Promise.all([
    readAgency(member),dossiersFor(member),peopleFor(member),financeFor(member),noticesFor(member),
    getUiLocale({lang}),readAgencyPrefs(member.id),catalogueForWorkspace(),
    getSiteSettings().then(publicContactDetails),cookies()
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
      sort:store.get(orderCookie)?.value===member.id+".name"?"name":
        store.get(orderCookie)?.value===member.id+".recent"?"recent":"priority",favorites:prioritizeFavorites(prefs.favorites,ids,ids),
      sound:store.get(soundCookie)?.value===member.id},
    nationalities:NATIONALITIES.map(n=>[n.code,nationalityLabel(n.code,"fr"),nationalityLabel(n.code,"en"),nationalityLabel(n.code,"ar")]),
    agency,contact,cases,people,finance,notices,...catalogue
  };
}
