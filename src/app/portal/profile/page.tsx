import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { agencies, users } from "@/db/schema";
import { portalPageUser } from "@/lib/page-auth";
import { flashFrom } from "@/lib/action-helpers";
import { dateLocale, formatMonthYear, initials } from "@/lib/format";
import { identityT } from "@/lib/identity-copy";
import {logoutAction} from "@/app/actions/auth";
import { hasPermission } from "@/lib/rbac";
import { agencyLogoUrl } from "@/lib/branding";
import { getUiLocale } from "@/lib/ui-i18n";
import { contentT } from "@/lib/i18n-content";
import { businessLabel } from "@/lib/business-labels";
import { profileCopy, profileTab } from "./profile-copy";
import { ContactEditor, ContactCompletion, LogoEditor } from "./profile-interactions";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { personalProfileSecurity } from "@/lib/agency-profile-security";
import { NATIONALITIES,nationalityLabel } from "@/lib/nationalities";
import { activeVisaOptions } from "@/lib/queries";
import { countryName } from "@/lib/country-names";
import { getSiteSettings } from "@/lib/settings";
import { publicContactDetails } from "@/lib/public-contact";
import { UiLanguageSwitcher } from "@/components/ui-language-switcher";
import { PreferencesForm,SessionDisconnect,UsernameReveal,ActivityTimeline,ProfileIcon,ProfileTabScroll } from "./profile-extras";
import {SupportMessage} from "./support-message";
import {PartnerCare} from "./profile-care";
import {missingContactFields} from "./profile-r03-utils";
import {marketingCopy} from "@/lib/marketing-preferences-copy";
import "./profile.css";
export const dynamic = "force-dynamic";
export default async function PortalProfilePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const sp=await searchParams;
  const user=await portalPageUser();
  const locale=await getUiLocale();
  const ct=contentT(locale),it=identityT(locale),c=profileCopy(locale);
  // Existing agency contact/logo actions redirect here with a flash message.
  const tab=sp.tab==="language"?"language":profileTab(sp.tab==="team"||(!sp.tab&&!sp.ok&&!sp.error)?"account":sp.tab);
  const canBill=hasPermission(user,"transactions.view.own");
  const canEdit=user.role==="AGENCY_ADMIN";
  const [agencyRows,accountRows,security,prefs,options,contact]=await Promise.all([
    db.select({id:agencies.id,legalName:agencies.legalName,tradingName:agencies.tradingName,email:agencies.email,phone:agencies.phone,addressLine:agencies.addressLine,city:agencies.city,country:agencies.country,createdAt:agencies.createdAt,logoKey:agencies.logoKey,logoUploadedAt:agencies.logoUploadedAt,
      billingName:canBill?agencies.billingName:sql<string|null>`null`,billingEmail:canBill?agencies.billingEmail:sql<string|null>`null`,billingTaxId:canBill?agencies.billingTaxId:sql<string|null>`null`}).from(agencies).where(eq(agencies.id,user.agencyId)).limit(1),
    tab==="account"
      ? db.select({lastLoginAt:users.lastLoginAt}).from(users)
          .where(and(eq(users.agencyId,user.agencyId),eq(users.id,user.id))).limit(1)
      : Promise.resolve([]),
    tab==="account"?personalProfileSecurity(user).catch(()=>null):null,
    tab==="preferences"?readAgencyPrefs(user.id):null,
    tab==="preferences"?activeVisaOptions().catch(()=>null):null,
    tab==="support"||tab==="agency"?getSiteSettings().then(publicContactDetails).catch(()=>null):null
  ]);
  const agency=agencyRows[0];if(!agency)return null;
  const name=agency.tradingName||agency.legalName;
  const own=accountRows[0];
  const value=(s:string|null|undefined)=>s?.trim()||c.missing;
  const date=(d:Date|null|undefined)=>d?new Intl.DateTimeFormat(dateLocale(locale),{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Africa/Algiers"}).format(d):c.never;
  const missing=missingContactFields({phone:agency.phone??"",city:agency.city??"",addressLine:agency.addressLine??""});
  const missingLabels={phone:ct("Phone"),city:ct("City"),addressLine:ct("Address")};
  const flash=flashFrom(sp);
  const saved = tab==="agency" && flash.success==="Agency saved." && !flash.error;
  const agencyCountry = NATIONALITIES.find(n=>n.en.toLowerCase()===agency.country?.toLowerCase()||n.code===agency.country?.toUpperCase());
  const eventNames:Record<string,string>={USER_LOGIN:c.loginEvent,PASSWORD_CHANGED:c.passwordEvent,SESSION_REVOKED:c.sessionEvent,AGENCY_OTHER_SESSIONS_REVOKED:c.sessionEvent,AGENCY_CONTACT_UPDATED:c.contactEvent,AGENCY_LOGO_UPLOADED:c.logoEvent,AGENCY_LOGO_REMOVED:c.logoRemoved};
  const deviceLabel=(ua:string|null)=>{if(!ua)return c.unknownDevice;const browser=/Edg\//i.test(ua)?"Edge":/Firefox\//i.test(ua)?"Firefox":/Chrome\//i.test(ua)?"Chrome":/Safari\//i.test(ua)?"Safari":c.unknownDevice;const os=/Android/i.test(ua)?"Android":/iPhone|iPad/i.test(ua)?"iOS":/Windows/i.test(ua)?"Windows":/Macintosh/i.test(ua)?"macOS":/Linux/i.test(ua)?"Linux":"";return [browser,os].filter(Boolean).join(" · ")};
  const destinations=options?Array.from(new Map<string,{id:string;name:string;iso:string|null}>(options.map(v=>[v.countryId,{id:v.countryId,iso:v.countryIso2??null,name:countryName({name:v.countryName,iso2:v.countryIso2},locale)}] as const)).values()).sort((a,b)=>a.name.localeCompare(b.name,locale)):[];
  // Keep this device visible. Additional sessions remain available without
  // pushing the activity history past a long list of devices.
  const devices = [...(security?.devices ?? [])]
    .sort((a,b)=>Number(b.id===user.sessionId)-Number(a.id===user.sessionId))
    .map(d=><div className="profile-device-row" key={d.id}><ProfileIcon kind={/Android|iPhone|iPad|Mobile/i.test(d.userAgent??"")?"mobile":"device"}/><div><strong>{deviceLabel(d.userAgent)}</strong><p>{c.lastActivity} · {date(d.lastActivityAt)}</p></div>{d.id===user.sessionId?<span className="profile-current">{c.currentDevice}</span>:<SessionDisconnect target={d.id} c={c}/>}</div>);
  const otherSessions = {fr:"Autres sessions",en:"Other sessions",ar:"جلسات أخرى"}[locale];
  const title={fr:"Mon espace",en:"My space",ar:"مساحتي"}[locale];
  const language={fr:"Langue",en:"Language",ar:"اللغة"}[locale];
  const manage={fr:"Gérer",en:"Manage",ar:"إدارة"}[locale];
  const password={fr:"Mot de passe",en:"Password",ar:"كلمة المرور"}[locale];
  const changed=security?.events.find(e=>e.action==="PASSWORD_CHANGED");
  const count=devices.length;
  const sessions=count===1?{fr:"session active",en:"active session",ar:"جلسة نشطة"}[locale]:{fr:"sessions actives",en:"active sessions",ar:"جلسات نشطة"}[locale];
  const menu=[["account",c.account,"person"],["agency",ct("Agency profile"),"admin"],["preferences",c.preferences,"settings"],["language",language,"language"],["support",c.support,"help"]] as const;
  return <div className="agency-profile-r01 p36-space" dir={locale==="ar"?"rtl":"ltr"}>
    <ProfileTabScroll tab={tab}/>
    <header className="p36-space-title"><h1>{title}</h1><p><bdi>{name}</bdi></p></header>
    {flash.error||(flash.success&&!saved)?<div className="profile-flash" data-error={!!flash.error} role={flash.error?"alert":"status"}>{ct(flash.error??flash.success??"")}</div>:null}
    <div className="p36-space-grid">
      <nav className="profile-tabs" aria-label={ct("Profile")}>
        {menu.map(([key,label,icon])=><Link key={key} href={"/portal/profile?tab="+key} prefetch={false} aria-current={tab===key?"page":undefined}><ProfileIcon kind={icon}/>{label}</Link>)}
      </nav>
      <div className="profile-content" key={tab}>
      {tab==="agency"?<>
        <div className="profile-masthead"><div className="profile-identity">
          <LogoEditor key={agency.logoUploadedAt?.toString()??"none"} src={agencyLogoUrl(agency)} name={name} initials={initials(name)} canEdit={canEdit} c={c} partnerSince={ct("Partner since")+" · "+formatMonthYear(agency.createdAt,locale)}/>
        </div></div>
        {canEdit&&missing.length?<ContactCompletion c={c} missing={missing.map(k=>missingLabels[k])}/>:null}
        <ContactEditor feedback={saved?ct("Agency saved."):""} key={[agency.phone,agency.city,agency.addressLine].join("|")} initial={{phone:agency.phone??"",city:agency.city??"",addressLine:agency.addressLine??""}} labels={{phone:ct("Phone"),city:ct("City"),addressLine:ct("Address")}} c={c} canEdit={canEdit}/>
        <section className="profile-section"><header><h2>{c.identity}</h2></header><dl className="profile-fields"><div><dt>{ct("Legal name")}</dt><dd>{agency.legalName}</dd></div><div><dt>{ct("Trading name")}</dt><dd>{value(agency.tradingName)}</dd></div><div><dt>{ct("Email")}</dt><dd><bdi>{agency.email}</bdi></dd></div>{agency.country?<div><dt>{ct("Country")}</dt><dd>{agencyCountry?countryName({name:agencyCountry.en,iso2:agencyCountry.code},locale):agency.country}</dd></div>:null}</dl><div className="profile-note">{c.managed} <SupportMessage category={c.careAdmin} email={contact?.email||"info@essafariavoyages.com"} locale={locale} label={c.correction} legal/></div></section>
        <section className="profile-section"><header><h2>{canBill?c.billing:ct("Wallet currency")}</h2>{canBill&&<SupportMessage category={c.billing} email={contact?.email||"info@essafariavoyages.com"} locale={locale} label={c.correction} billing/>}</header><dl className="profile-fields">{canBill?<><div><dt>{ct("Legal name")}</dt><dd>{value(agency.billingName)}</dd></div><div><dt>{ct("Email")}</dt><dd><bdi>{value(agency.billingEmail)}</bdi></dd></div>{agency.billingTaxId?<div><dt>{ct("Billing tax ID")}</dt><dd><bdi>{agency.billingTaxId}</bdi></dd></div>:null}</>:null}<div><dt>{ct("Wallet currency")}</dt><dd>DZD</dd></div></dl></section>
      </>:tab==="account"?<>
        <div className="p36-user">
          <span aria-hidden="true">{Array.from(user.name.trim())[0]?.toLocaleUpperCase(locale)}</span>
          <div><h2><bdi>{user.name}</bdi></h2><p><bdi>{user.email}</bdi></p></div>
          <form action={logoutAction}><button type="submit" className="p36-space-button"><ProfileIcon kind="logout"/>{ct("Sign out")}</button></form>
        </div>
        <section className="p36-security"><h2>{c.security}</h2>
          <Link className="p36-space-row" href="/change-password">
            <span><strong>{password}</strong><small>{changed?<>{c.passwordEvent} · {date(changed.createdAt)}</>:c.passwordHint}</small></span>
            <span className="p36-space-button" title={it("Change password")}><ProfileIcon kind="key"/>{c.edit}</span>
          </Link>
          <details className="p36-expand">
            <summary className="p36-space-row">
              <span><strong>{c.devices}</strong><small>{security?<><bdi>{count}{count===100?"+":""}</bdi> {sessions}</>:c.unavailable}</small></span>
              <span className="p36-space-button"><ProfileIcon kind="device"/>{manage}</span>
            </summary>
            <div className="profile-section">
              {security&&security.devices.some(d=>d.id!==user.sessionId)?<SessionDisconnect target="all" c={c} all/>:null}
              {!security?<p>{c.unavailable}</p>:<>{devices.slice(0,3)}
          {devices.length>3&&<details className="profile-device-history">
            <summary>{otherSessions} <bdi>({devices.length-3})</bdi></summary>
            {devices.slice(3)}
          </details>}{!security.devices.some(d=>d.id!==user.sessionId)?<p className="profile-note">{c.noOther}</p>:null}</>}</div>
          </details>
          <details className="p36-expand">
            <summary className="p36-space-row"><span><strong>{c.personal}</strong><small>{businessLabel(user.role,locale)}</small></span><ProfileIcon kind="disclose"/></summary>
            <dl className="profile-fields">
              <div><dt>{ct("Full name")}</dt><dd>{user.name}</dd></div>
              <div><dt>{ct("Email")}</dt><dd><bdi>{user.email}</bdi></dd></div>
              <div><dt>{ct("Role")}</dt><dd>{businessLabel(user.role,locale)}</dd></div>
              {user.username?<div><dt>{c.login}</dt><dd><UsernameReveal username={user.username} c={c}/></dd></div>:null}
            </dl>
          </details>
          <details className="p36-expand">
            <summary className="p36-space-row"><span><strong>{c.activity}</strong><small>{c.lastLogin} · {date(own?.lastLoginAt)}</small></span><ProfileIcon kind="disclose"/></summary>
        <div className="profile-section"><p className="profile-note">{c.historyHint}</p>{!security?<p>{c.unavailable}</p>:security.events.length?<ActivityTimeline c={c} events={security.events.map(e=>({id:e.id,label:eventNames[e.action]??c.activity,date:date(e.createdAt),iso:e.createdAt.toISOString(),kind:e.action==="USER_LOGIN"?"login" as const:"account" as const,icon:e.action==="USER_LOGIN"?"login":e.action==="PASSWORD_CHANGED"?"password":e.action.includes("LOGO")?"image":"account"}))}/>:<p className="profile-note">{c.noActivity}</p>}</div></details>
        </section>
      </>:tab==="language"?<section className="profile-section p36-language">
        <header><h2>{c.language}</h2></header>
        <UiLanguageSwitcher locale={locale} nextPath="/portal/profile?tab=language"/>
      </section>:tab==="preferences"?<section className="profile-section"><header><h2>{c.workspace}</h2></header><div className="profile-setting-row"><strong>{marketingCopy[locale].title}</strong><Link className="profile-text-action" href="/portal/profile/marketing">{marketingCopy[locale].admin} <span aria-hidden="true">{locale==="ar"?"←":"→"}</span></Link></div>{prefs&&options?<PreferencesForm key={JSON.stringify(prefs)} prefs={prefs} c={c} nationalities={NATIONALITIES.map(n=>({code:n.code,label:nationalityLabel(n.code,locale)})).sort((a,b)=>a.label.localeCompare(b.label,locale))} destinations={destinations}/>:<p>{c.unavailable}</p>}</section>:<PartnerCare locale={locale} key={typeof sp.category==="string"?sp.category:"visa"} c={c} email={contact?.email||"info@essafariavoyages.com"} phone={contact?.phone??""} hours={contact?.officeHours??""} canWallet={hasPermission(user,"wallet.view.own")} initialCategory={typeof sp.category==="string"?sp.category:"visa"}/>}
      </div>
    </div>
  </div>
}
