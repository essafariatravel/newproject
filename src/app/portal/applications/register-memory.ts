// Memory only. Nothing typed into search is sent to browser history or storage.
let pending:{scope:string;term:string}|undefined;
export function queueSearch(scope:string,term:string){
  pending={scope,term};
  window.dispatchEvent(new Event("agency-register-search"));
}
export function takeSearch(scope:string){
  const value=pending?.scope===scope?pending.term:undefined;
  pending=undefined;
  return value;
}
