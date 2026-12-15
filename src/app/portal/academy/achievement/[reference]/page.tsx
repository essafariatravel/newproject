import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCertificate } from "./record";
import s from "./certificate.module.css";

export const dynamic="force-dynamic";

export default async function Achievement({params}:{params:Promise<{reference:string}>}) {
  const {reference}=await params;
  const data=await getCertificate(reference);
  if(!data) notFound();
  const c=data.copy, rtl=data.locale==="ar";
  const pdf="/portal/academy/achievement/"+encodeURIComponent(reference)+"/pdf";
  return <div dir={rtl?"rtl":"ltr"} className={s.wrap}>
    <div className={s.bar}>
      <Link href="/portal/academy?view=assessment"><span aria-hidden="true">{rtl?"→":"←"}</span> {c.back}</Link>
      <div className={s.buttons}>
        <a className="btn-secondary" href={pdf+"?view=inline"} target="_blank" rel="noopener noreferrer">{c.open}</a>
        <a className="btn-primary" href={pdf} download>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>
          </svg>{c.download}
        </a>
      </div>
    </div>
    <p className={s.explanation}>{data.sample?c.demo:c.hint}</p>
    <article id="academy-achievement" className={s.document} data-sample={data.sample}>
      <div className={s.main}>
        <div className={s.brand}>
          <Image src="/images/essafaria-logo.png" alt="ESSAFARIA TRAVEL" width={94} height={67} unoptimized/>
          <strong>{data.sample?c.sample:c.type}</strong>
        </div>
        <h1>{c.title}</h1>
        <p>{c.prefix}</p>
        <p className={s.name}><bdi>{data.name}</bdi></p>
        {data.agency && <p><bdi>{data.agency}</bdi></p>}
        <p className={s.method}>{c.passed}</p>
        <h2>{c.course}</h2>
        <dl>
          <div><dt>{c.date}</dt><dd>{data.date}</dd></div>
          <div><dt>{c.version}</dt><dd><bdi>V{data.bankVersion}</bdi></dd></div>
          <div className={s.reference}><dt>{c.ref}</dt><dd><bdi>{data.reference}</bdi></dd></div>
        </dl>
        <p className={s.foot}>{data.sample?c.disclaimer:c.limit}</p>
      </div>
      <div className={s.band}>
        <div dir="ltr" className={s.wordmark}>ESSAFARIA <span>ACADEMY</span></div>
        <svg aria-hidden="true" viewBox="0 0 160 160">
          <g stroke="currentColor" fill="none"><circle cx="80" cy="80" r="76"/><circle cx="80" cy="80" r="65"/>
            <circle cx="80" cy="80" r="69" strokeDasharray="1 5" strokeWidth="5"/></g>
          {Array.from({length:8},(_,i)=><g key={i} transform={"translate(80 80) rotate("+i*45+")"}>
            <path d={i%2?"M0 0L0 -38 5 -10Z":"M0 0L0 -57 5 -10Z"} fill="currentColor"/>
            <path d={i%2?"M0 0L0 -38 -5 -10Z":"M0 0L0 -57 -5 -10Z"} fill="#be9145"/>
          </g>)}
          <circle cx="80" cy="80" r="6" stroke="currentColor" fill="#0a223d"/>
        </svg>
        <div className={s.score}>{c.score}<strong dir="ltr">{data.score} / 8</strong>{data.sample?c.sample:c.award}</div>
        <span>{data.year}</span>
      </div>
    </article>
  </div>;
}
