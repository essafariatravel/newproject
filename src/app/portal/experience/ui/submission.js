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
// Stable document type IDs survive reordering and translations. Retain files
// for retired requirements only in this traveller's in-memory shelf.
function moveDraftFiles(person,previous,next){
  const shelf=new Map(person.shelf);
  previous.requirements.forEach(({id},i)=>{
    const entries=person.files[i];
    const portable=entries?.filter(ref=>!ref.source?.tripSpecific);
    const bound=entries?.filter(ref=>ref.source?.tripSpecific&&ref.source.programmeId===previous.id);
    const key=previous.id+'/'+id;
    if(portable?.length)shelf.set(id,portable);else shelf.delete(id);
    if(bound?.length)shelf.set(key,bound);else shelf.delete(key);
  });
  const files={};
  next.requirements.forEach(({id,shared},i)=>{
    const entries=[...(shelf.get(id)||[]),...(shelf.get(next.id+'/'+id)||[])]
      .filter(ref=>(shared||!ref.shared)&&(!ref.source?.tripSpecific||ref.source.programmeId===next.id));
    if(entries.length>3)throw bookingError('SLOT_LIMIT');
    if(entries?.length)files[i]=entries;
  });
  return {...person,files,shelf};
}
function rebaseDraft(previous,next,members){
  if(!next||next.id!==previous.id||next.countryId!==previous.countryId||
    !Array.isArray(next.requirements)||next.requirements.some(r=>!r?.id)||
    new Set(next.requirements.map(r=>r.id)).size!==next.requirements.length)
    throw bookingError('OFFER_UNAVAILABLE');
  return members.map(p=>moveDraftFiles(p,previous,next));
}
async function checkBeforeSend(offer,members){
  const checks=await Promise.all(members.map(p=>jsonPost(agencyRequests,{
    action:'preflight',visaTypeId:offer.id,countryId:offer.countryId,expectedCatalogue:offer.fingerprint,
    fullName:p.name,nationality:nationalityCode(p.nationality),
  })));
  if(checks.some(c=>c.catalogueChanged||c.fee==null||Number(c.fee)!==offer.price))throw bookingError('CATALOGUE_CHANGED');
  const balance=Math.min(...checks.map(c=>Number(c.balance)));
  if(!Number.isFinite(balance))throw bookingError('UNAVAILABLE');
  if(balance<members.length*offer.price)throw Object.assign(bookingError('INSUFFICIENT_FUNDS'),{balance});
  return checks;
}
/** @param {{group:string;persons:string[]}} key @returns {Promise<PanoramaOrder>} */
async function prepareApplication(offer,members,departure,key){
  const estimate=members.flatMap(p=>Object.values(p.files).flat());
  if(members.length>1&&(estimate.length>30||estimate.reduce((v,f)=>v+f.bytes,0)>24*1024*1024))throw bookingError('GROUP_TOO_LARGE');
  const roster=[];
  for(const [i,p] of members.entries()){
    const attempt=key.persons[i],files=[];
    for(const [index,list] of Object.entries(p.files)){
      const requirement=offer.requirements[index];
      for(const [slot,ref] of list.entries()){
        if(ref.source?.tripSpecific&&ref.source.programmeId!==offer.id)throw bookingError('TRAVELLER_CHANGED');
        files.push(await stagePiece(p,ref,{attempt,visaTypeId:offer.id},requirement.id,slot));
      }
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
/** @param {PanoramaOrder} order @param {unknown} reply @returns {PanoramaReceipt[]} */
function verifiedReceipts(order,reply){
  const grouped=order.path===agencyGroups,expected=grouped?order.request.members.length:1;
  const list=grouped?(reply&&typeof reply==='object'&&'applications' in reply?reply.applications:null):[reply];
  if(!Array.isArray(list)||list.length!==expected||grouped&&(expected<2||expected>5))
    throw bookingError('INVALID_RECEIPT');
  const ids=new Set(),references=new Set();
  for(const row of list){
    const id=row?.applicationId,ref=row?.reference;
    if(typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)||ids.has(id.toLowerCase()))
      throw bookingError('INVALID_RECEIPT');
    ids.add(id.toLowerCase());
    if(grouped){
      if(typeof ref!=='string'||!ref.trim()||references.has(ref.trim()))throw bookingError('INVALID_RECEIPT');
      references.add(ref.trim());
    }
  }
  return list;
}
/** @param {PanoramaOrder} order @returns {Promise<PanoramaReceipt[]>} */
async function confirmApplication(order){
  if(order.sent){
    // An uncertain write is read back first. A missing receipt is not a
    // failed payment and never starts another submission on this click.
    const group=order.path===agencyGroups;
    const receipt=group?await jsonPost(agencyGroups,{action:'receipt',id:order.request.id}):
      await operation('requestReceipt',{attempt:order.request.attempt});
    if((group?receipt.applications:receipt.applicationId)===null){
      order.sent=false;
      throw bookingError('NO_RECEIPT');
    }
    return verifiedReceipts(order,receipt);
  }
  order.sent=true;
  try{
    return verifiedReceipts(order,await jsonPost(order.path,order.request));
  }catch(e){
    // Only a definitive rejection permits editing the attempted request.
    if(e.status>=400&&e.status<500&&![408,429].includes(e.status))order.rejected=true;
    throw e;
  }
}
/** @param {PanoramaTransfer} order @returns {Promise<string>} */
async function confirmTransfer(order){
  const checking=order.sent;
  order.sent=true;
  try{
    const {reference}=checking?await operation('topupReceipt',{attempt:order.request.attempt}):
      await operation('topup',order.request);
    if(checking&&reference===null){
      order.sent=false;
      throw bookingError('NO_TRANSFER');
    }
    if(typeof reference!=='string'||!reference.trim())throw bookingError('INVALID_RECEIPT');
    return reference;
  }catch(e){
    if(!checking&&e.status>=400&&e.status<500&&![408,429].includes(e.status))order.sent=false;
    throw e;
  }
}
/** @param {PanoramaError} e */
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
