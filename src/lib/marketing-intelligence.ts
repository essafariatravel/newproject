import type {Frequency} from "./marketing-preferences";
export type Product={id:string;countryId:string;iso:string;country:string;name:string};
export type Usage={agencyId:string;productId:string;total:number;n30:number;n90:number;n180:number;first:Date;last:Date};
export type Contact={agencyId:string;productId:string|null;campaign:string;sentAt:Date;messageId:string;source:"reconciled"|"attested"};
export type Agency={id:string;name:string;status:string;frequency:Frequency;destinations:string[];duplicate:boolean};
const DAY=86400000;
export function algerDay(date:Date):string{
 return new Date(date.getTime()+3600000).toISOString().slice(0,10);
}
export function earliestReview(frequency:Frequency,last:Date|null,now:Date):string|null{
 if(frequency==="none")return null;
 if(!last)return algerDay(now);
 const days=frequency==="daily"?1:frequency==="weekly"?7:30;
 const candidate=new Date(last.getTime()+days*DAY);
 return algerDay(candidate>now?candidate:now);
}
export function opportunities(agency:Agency,products:Product[],usage:Usage[],allUsage:Usage[],now:Date){
 const own=new Map(usage.filter(u=>u.agencyId===agency.id).map(u=>[u.productId,u]));
 const used=new Set(own.keys());
 const ownCountries=new Set(products.filter(p=>used.has(p.id)).map(p=>p.countryId));
 const peers=new Set(allUsage.filter(u=>used.has(u.productId)&&u.agencyId!==agency.id).map(u=>u.agencyId));
 return products.filter(p=>!agency.destinations.length||agency.destinations.includes(p.iso)).flatMap(p=>{
  const previous=own.get(p.id);
  if(previous&&now.getTime()-previous.last.getTime()<60*DAY)return [];
  const kind=previous?"reactivation":!used.size?"discovery":"crossSell";
  const audience=new Set(allUsage.filter(u=>u.productId===p.id&&u.n180>0).map(u=>u.agencyId));
  const overlap=[...audience].filter(id=>peers.has(id)).length;
  // Transparent heuristic, not predicted purchase probability. Diversification
  // and observed peer usage are signals; no inferred traveller attributes.
  const score=(previous?12:20)+(ownCountries.has(p.countryId)?0:8)+Math.min(overlap,15)*3+Math.min(audience.size,15);
  return [{product:p,kind:kind as "reactivation"|"discovery"|"crossSell",score,peerCount:overlap,users:audience.size}];
 }).sort((a,b)=>b.score-a.score||a.product.name.localeCompare(b.product.name)||a.product.id.localeCompare(b.product.id));
}
export function campaignObservation(contacts:Contact[],usage:Usage[],now:Date){
 const results={matched:0,unclassified:0,alreadyUsed:0,eligible:0,observed7:0,observed30:0,mature7:0,mature30:0};
 const firstBy=new Map(usage.map(u=>[u.agencyId+":"+u.productId,u.first]));
 const seen=new Set<string>();
 for(const c of [...contacts].sort((a,b)=>a.sentAt.getTime()-b.sentAt.getTime())){
  if(c.sentAt>now)continue;
  if(!c.productId){results.unclassified++;continue}
  const key=c.agencyId+":"+c.productId;if(seen.has(key))continue;seen.add(key);
  results.matched++;
  const first=firstBy.get(key);
  if(first&&first<=c.sentAt){results.alreadyUsed++;continue}
  results.eligible++;
  const elapsed=now.getTime()-c.sentAt.getTime();
  if(elapsed>=7*DAY)results.mature7++;
  if(elapsed>=30*DAY)results.mature30++;
  if(first&&first<=now&&first>c.sentAt){
   const delta=first.getTime()-c.sentAt.getTime();
   if(delta<=7*DAY)results.observed7++;
   if(delta<=30*DAY)results.observed30++;
  }
 }
 return results;
}
export function parseContact(row:{agencyId:string|null;metadata:Record<string,unknown>|null},now:Date):Contact|null{
 const m=row.metadata;if(!row.agencyId||!m||typeof m.sentAt!=="string"||typeof m.messageId!=="string"||!/^[a-f0-9]{12,64}$/i.test(m.messageId))return null;
 const sentAt=new Date(m.sentAt);if(!Number.isFinite(sentAt.getTime())||sentAt>now)return null;
 const campaign=typeof m.campaign==="string"?m.campaign:typeof m.campaignId==="string"?m.campaignId:"";
 if(!campaign||campaign.length>100)return null;
 return {agencyId:row.agencyId,productId:typeof m.productId==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(m.productId)?m.productId:null,campaign,sentAt,messageId:m.messageId.toLowerCase(),source:m.source==="gmail_export"?"reconciled":"attested"};
}
export function escapeHtml(s:string){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c))}
export function previewHtml(input:{title:string;body:string;cta:string;notice:string;locale:"fr"|"en"|"ar";product?:Product}){
 const e=escapeHtml,origin="https://visa.essafariavoyages.com",dir=input.locale==="ar"?"rtl":"ltr";
 // Preview only: no tracking pixel, recipient address, unsubscribe token or sending mechanism.
 return '<!doctype html><html lang="'+input.locale+'" dir="'+dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://visa.essafariavoyages.com; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"></head><body style="margin:0;background:#f3f5f7;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif;color:#0B1C30"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:16px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:white"><tr><td style="padding:24px 32px"><img src="'+origin+'/images/essafaria-logo-header.webp" width="145" alt="ESSAFARIA TRAVEL" style="vertical-align:middle;max-width:45%;height:auto"><span style="display:inline-block;margin:0 12px;font-size:14px;font-weight:600">Visa OS</span></td></tr><tr><td style="padding:30px 32px;background:#0B1C30;color:white"><p style="margin:0 0 18px;color:#d2aa51;font-size:11px;letter-spacing:1.4px">ESSAFARIA · B2B</p><h1 style="font-size:36px;line-height:1.13;margin:0;font-weight:650">'+e(input.title)+'</h1></td></tr><tr><td><img src="'+origin+'/images/travel/dulles-terminal.webp" width="620" alt="Airport terminal" style="display:block;width:100%;height:auto"></td></tr><tr><td style="padding:30px 32px"><p style="margin:0 0 18px;font-size:16px;line-height:1.6">'+e(input.body)+'</p>'+(input.product?'<p style="border-top:1px solid #dce0e4;border-bottom:1px solid #dce0e4;padding:14px 0;font-size:16px;font-weight:600">'+e(input.product.country+" — "+input.product.name)+'</p>':'')+'<p style="margin:26px 0"><span style="display:inline-block;padding:13px 20px;background:#C99A32;color:#0B1C30;font-weight:600;border-radius:3px">'+e(input.cta)+' →</span></p><p style="font-size:12px;line-height:1.5;color:#647182">'+e(input.notice)+'</p></td></tr><tr><td style="padding:22px 32px;background:#0B1C30;color:white;font-size:12px;line-height:1.7">ESSAFARIA TRAVEL · B2B<br>visa.essafariavoyages.com</td></tr></table></td></tr></table></body></html>';
}
