interface Window {
  pendingClient6():boolean;
  editVisaTraveller6(id:string,onSaved:()=>void|Promise<void>):Promise<void>;
  waitPassport6(input:HTMLInputElement):Promise<boolean>;
}
