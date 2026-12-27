/** An identity comparison that never persists a traveller's personal data. */
export function attachmentOwner(name:string,nationality:string,passport:string,expiry:string) {
  return JSON.stringify([
    name.trim().replace(/\s+/g," ").toLowerCase(),
    nationality.trim().toUpperCase(),
    passport.trim().toUpperCase(),
    expiry
  ]);
}

export function failureState(input:{
  awaitingReceipt:boolean;
  confirmationStarted:boolean;
  finalStatus?:number;
  error:unknown;
}) {
  const {awaitingReceipt,confirmationStarted,finalStatus,error}=input;
  const rejected=confirmationStarted && finalStatus!==undefined && [400,401,403,413].includes(finalStatus);
  // A network failure when staging the files again can't settle an earlier
  // transfer. Only an authoritative response can resolve that uncertainty.
  const uncertain=(awaitingReceipt||confirmationStarted)&&!rejected;
  const interrupted=!uncertain&&(!error||typeof error!=="object"||!("code" in error)||error.code==="NETWORK");
  return {rejected,uncertain,interrupted};
}
