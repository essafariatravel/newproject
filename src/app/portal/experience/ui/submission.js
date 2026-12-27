// A request is only complete once its agency-scoped receipt has been read.
// Keep keys and final payload in this tab until the server gives a definite answer.
const agencyRequests='/api/agency/requests',agencyGroups='/api/agency/groups';
const bookingError=code=>Object.assign(new Error(code),{code});
function linkedAttachment(profileId,file){
  const key=encodeURIComponent(file.id);
  return {id:file.id,name:file.name,mime:file.mime,size:file.size,
    url:file.vault?'/api/agency/travellers/'+encodeURIComponent(profileId)+'/vault/'+key:'/api/documents/'+key};
}
async function loadPiece(p,ref,slot){
  if(ref.file)return ref.file;
  const entry=ref.source;
  if(!entry||entry.typeId!==slot.id||!p.id||ref.owner!==p.id)throw bookingError('TRAVELLER_CHANGED');
  const file=linkedAttachment(p.id,entry);
  const bytes=await verifiedAttachment(file.url,file);
  if(bytes.size!==entry.size)throw bookingError('TRAVELLER_CHANGED');
  return new File([bytes],entry.name,{type:entry.mime});
}
async function stagePiece(p,ref,config,documentTypeId,slot){
  const file=await loadPiece(p,ref,{id:documentTypeId});
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  const sha256=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  const transfer={...config,documentTypeId,slot};
  const result=ref.source?
    await jsonPost(agencyRequests,{...transfer,action:'stageTravellerReference',profileId:p.id,documentId:ref.source.id,vault:!!ref.source.vault,sha256}):
    await post(agencyRequests,dataForm({...transfer,file}));
  if(!result.token)throw bookingError('UPLOAD_INVALID');
  return {token:result.token,sha256};
}
async function checkBeforeSend(offer,members){
  const checks=await Promise.all(members.map(p=>jsonPost(agencyRequests,{
    action:'preflight',visaTypeId:offer.id,countryId:offer.countryId,expectedCatalogue:offer.fingerprint,
    fullName:p.name,nationality:nationalityCode(p.nationality),
  })));
  if(checks.some(c=>c.catalogueChanged||c.fee==null||Number(c.fee)!==offer.price))throw bookingError('CATALOGUE_CHANGED');
  if(checks.some(c=>Number(c.balance)<members.length*offer.price))throw bookingError('INSUFFICIENT_FUNDS');
  return checks.find(c=>c.possibleDuplicate);
}
async function prepareApplication(offer,members,departure,key){
  const estimate=members.flatMap(p=>Object.values(p.files).flat());
  if(members.length>1&&(estimate.length>30||estimate.reduce((v,f)=>v+f.bytes,0)>24*1024*1024))throw bookingError('GROUP_TOO_LARGE');
  const roster=[];
  for(const [i,p] of members.entries()){
    const attempt=key.persons[i],files=[];
    for(const [index,list] of Object.entries(p.files)){
      const requirement=offer.requirements[index];
      for(const [slot,ref] of list.entries())files.push(await stagePiece(p,ref,{attempt,visaTypeId:offer.id},requirement.id,slot));
    }
    const notes=[departure?'Départ le '+departure:'',p.note].filter(Boolean).join('\n');
    roster.push({attempt,profileId:p.id||undefined,name:p.name,nationality:nationalityCode(p.nationality),
      passport:p.passport,expiry:p.expiry,notes,files});
  }
  const offerDetails={visaTypeId:offer.id,countryId:offer.countryId,expectedFee:offer.fee,expectedCatalogue:offer.fingerprint};
  if(roster.length>1)return {path:agencyGroups,request:{...offerDetails,id:key.group,members:roster}};
  const entry=roster[0];
  return {path:agencyRequests,request:{...offerDetails,locale:prefs3.lang,attempt:entry.attempt,
    travellerProfileId:entry.profileId,passportNumber:entry.passport,passportExpiry:entry.expiry,
    notes:entry.notes,fullName:entry.name,nationality:entry.nationality,tokens:entry.files.map(f=>f.token)}};
}
async function confirmApplication(order){
  if(order.path===agencyGroups&&order.sent){
    const receipt=await jsonPost(agencyGroups,{action:'receipt',id:order.request.id});
    if(receipt.applications?.length)return receipt.applications;
  }
  order.sent=true;
  const reply=await jsonPost(order.path,order.request);
  const receipts=order.path===agencyGroups?reply.applications:[reply];
  if(!receipts?.length||receipts.some(r=>!r.applicationId))throw bookingError('UNAVAILABLE');
  return receipts;
}
function purchaseFeedback(e){
  const labels={
    TRAVELLER_CHANGED:'Les informations de ce voyageur ont changé. Sélectionnez-le à nouveau.',
    TRAVELLER_DUPLICATE:'Vérifiez le nom et le numéro de passeport du voyageur.',
    GROUP_TOO_LARGE:'30 fichiers et 24 Mo maximum pour le groupe.',
    INSUFFICIENT_FUNDS:'Solde insuffisant pour cette formule.',
    PASSPORT_VALIDITY:'Passeport valable moins de sept mois.',
    CATALOGUE_CHANGED:'Le programme a changé. Consultez les dernières conditions avant l’envoi.',
  };
  return labels[e?.code]||e?.feedback||failureText(e);
}
