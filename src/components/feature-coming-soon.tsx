import Link from "next/link";
import Image from "next/image";
import type { UiLocale } from "@/lib/ui-i18n";
import type { PortalFeature } from "@/lib/portal-feature-policy";
const common={fr:{status:"COMING SOON",back:"Retour à l’accueil",note:"Nous préparons cette rubrique. Elle sera disponible prochainement dans votre espace professionnel."},en:{status:"COMING SOON",back:"Back to home",note:"We are preparing this section. It will be available in your professional workspace soon."},ar:{status:"قريبًا",back:"العودة إلى الرئيسية",note:"نعمل على إعداد هذا القسم، وسيتاح قريبًا في فضائكم المهني."}};
const copy={
 academy:{
 fr:{name:"ESSAFARIA Academy",title:"Votre expertise mérite d’aller plus loin.",intro:"Un espace de formation conçu pour les professionnels du voyage.",items:["Formations professionnelles","Expertise visas et tourisme","Développement des compétences"]},
 en:{name:"ESSAFARIA Academy",title:"Take your expertise further.",intro:"A learning space designed for travel professionals.",items:["Professional training","Visa and tourism expertise","Skills development"]},
 ar:{name:"أكاديمية ESSAFARIA",title:"ارتقوا بخبرتكم المهنية.",intro:"فضاء تكوين مخصص لمهنيي السفر.",items:["التكوين المهني","خبرة التأشيرات والسياحة","تطوير المهارات"]}},
 partners:{
 fr:{name:"Programme partenaires",title:"Grandissons ensemble.",intro:"Un programme en préparation pour accompagner la croissance de votre agence.",items:["Avantages partenaires","Reconnaissance de votre activité","Programme de parrainage"]},
 en:{name:"Partner programme",title:"Let’s grow together.",intro:"A programme in preparation to support your agency’s growth.",items:["Partner benefits","Recognition of your activity","Referral programme"]},
 ar:{name:"برنامج الشركاء",title:"لننمو معًا.",intro:"برنامج قيد الإعداد لدعم نمو وكالتكم.",items:["مزايا الشركاء","تقدير نشاطكم","برنامج الإحالة"]}}
};
export function FeatureComingSoon({feature,locale}:{feature:PortalFeature;locale:UiLocale}){
 const c=copy[feature][locale],t=common[locale];
 const visual=feature==="academy"?{src:"/images/coming-soon/academy.webp",width:710,height:710}:{src:"/images/coming-soon/partners.webp",width:744,height:700};
 return <section className="feature-coming-soon" dir={locale==="ar"?"rtl":"ltr"} aria-labelledby="feature-coming-soon-title">
 <div className="feature-coming-soon-copy"><header className="feature-coming-soon-top"><span>{c.name}</span><span className="feature-coming-soon-status">{t.status}</span></header>
 <div className="feature-coming-soon-main">
 <div className="feature-coming-soon-symbol" aria-hidden="true"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"><path d={feature==="academy"?"M2 9l10-5 10 5-10 5-10-5Zm4 2v6c4 3 8 3 12 0v-6m4-2v7":"M3 12l5-5 4 2 4-2 5 5-7 7a2 2 0 0 1-3 0l-8-7Zm5-5 4 5 2-2 4 4"}/></svg></div>
 <h1 id="feature-coming-soon-title">{c.title}</h1><p className="feature-coming-soon-intro">{c.intro}</p>
 <ol className="feature-coming-soon-items">{c.items.map((item,index)=><li key={item}><span aria-hidden="true" className="feature-coming-soon-index"><bdi>{String(index+1).padStart(2,"0")}</bdi></span><span>{item}</span></li>)}</ol>
 <p className="feature-coming-soon-note">{t.note}</p>
 <Link className="btn-secondary feature-coming-soon-back" href="/portal"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={locale==="ar"?"M5 12h14m-6-6 6 6-6 6":"M19 12H5m6-6-6 6 6 6"}/></svg>{t.back}</Link>
 </div></div>
 <figure className="feature-coming-soon-visual"><Image src={visual.src} width={visual.width} height={visual.height} alt="" unoptimized loading="eager" fetchPriority="high" className="feature-coming-soon-photo"/></figure>
 </section>
}
