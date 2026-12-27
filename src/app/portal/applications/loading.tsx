import {getUiLocale} from "@/lib/ui-i18n";
import {registerCopy} from "./register-copy";
import "./register.css";
export default async function CasesLoading(){
  const locale=await getUiLocale(),t=registerCopy(locale);
  return <div className="reg reg-cold" role="status" aria-busy="true" aria-label={t.loading} dir={locale==="ar"?"rtl":"ltr"}>
    <header className="reg-head"><h1>{t.title}</h1></header>
    <div className="reg-grid" data-detail="true" aria-hidden="true">
      <section>{Array.from({length:7},(_,i)=><div className="reg-placeholder" key={i}><span/><span/><span/></div>)}</section>
      <aside className="reg-side"><div className="reg-landscape"/></aside>
    </div>
  </div>;
}
