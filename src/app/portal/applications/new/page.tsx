import {AcademyHelp} from "@/components/academy-help";
import {RequestWorkspace} from "./request-modes";
import "./workflow.css";
import {GroupWizard} from "./group-wizard";
import {canAccessGroups} from "@/lib/group-access";
import {hubEnabled,documentIntelligenceEnabled,parallelStagingEnabled,uuid,type TravellerSource} from "@/lib/traveller-hub-policy";
import {groupReuseReady,GROUP_MAX,GROUP_MIN} from "@/lib/group-policy";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {directory,repeatSource} from "@/lib/traveller-hub";
import { notFound, redirect } from "next/navigation";
import { hasPermission } from "@/lib/rbac";
import { configName, configDescription } from "@/lib/config-localization";
import { portalPageUser } from "@/lib/page-auth";
import { activeVisaOptions } from "@/lib/queries";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { getBalance } from "@/lib/wallet";
import { PageHeader, EmptyState } from "@/components/ui";
import { getUiLocale } from "@/lib/ui-i18n";
import { agencyDocumentName } from "@/app/portal/agency-document-name";
import { contentT } from "@/lib/i18n-content";
import { countryName } from "@/lib/country-names";
import { NATIONALITIES, nationalityLabel } from "@/lib/nationalities";
import { bookingCatalogueFingerprint } from "@/lib/booking-catalogue-fingerprint";
import { algeriaToday } from "@/lib/travel-deadline";
import { coreTimed } from "@/lib/core-timing";
import { readAgencyPrefs } from "@/lib/agency-preferences";
import { RequestWizard, type WizardCountry, type WizardLabels, type WizardRequirement } from "./request-wizard";

export const dynamic = "force-dynamic";

/**
 * Three conceptual steps. Identity and file preparation share a screen.
 *   1. CHOOSE VISA — country-first, then visa-type cards; single applicant
 *      (Full Name + Nationality only)
 *   2. UPLOAD DOCUMENTS (from the visa-type requirement configuration)
 *   3. PREVIEW, CONFIRM & SUBMIT (one atomic server transaction)
 * Nothing is persisted before step 3 — no abandoned records, no early
 * reference allocation, no wallet interaction until the single final charge.
 */
export default async function NewApplicationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const user = await portalPageUser();
  // Open the same chooser from bookmarks and the agency navigation. Keep all
  // contextual URLs (drafts, a traveller, group rosters and programme links).
  if (Object.keys(sp).length === 0 && hasPermission(user, "applications.create")) {
    redirect("/portal?start=visa");
  }
  if (sp.mode === "group" && Object.keys(sp).length === 1 && canAccessGroups(user)) {
    redirect("/portal?start=group");
  }
  const [prefs,locale]=await Promise.all([readAgencyPrefs(user.id),getUiLocale(sp)]);
  const ct = contentT(locale);
  const hub=hubEnabled();const source=hub&&typeof sp.traveller==="string"?uuid(sp.traveller)?await repeatSource(user,sp.traveller):null:null;
  if(hub&&typeof sp.traveller==="string"&&!source)notFound();

  const load = await coreTimed("agency.booking.read",()=>Promise.all([
    activeVisaOptions(),
    getBalance(user.agencyId),
    hub ? directory(user,"",1,"all","recent")
      .then(d=>d.rows.slice(0,3).map(({id,name,reference})=>({id,name,reference})))
      .catch(()=>[]) : [],
  ])).catch(() => null);
  if (!load) return <div className="card"><EmptyState title={ct("Visa services are temporarily unavailable")} body={ct("Please try again. Your wallet has not been charged.")} action={<a href="/portal/applications/new" className="btn-primary">{ct("Try again")}</a>} /></div>;
  const [visaOptions, wallet, suggestions] = load;

  // Correction 3: group ACTIVE visa types under their ACTIVE destination
  // country; a country appears only when it has at least one active type.
  const countries: WizardCountry[] = [];
  const countryIndex=new Map<string,WizardCountry>();
  for (const v of visaOptions) {
    let c = countryIndex.get(v.countryId);
    if (!c) {
      c = { id: v.countryId, name: countryName({ name: v.countryName, iso2: v.countryIso2 }, locale), iso: v.countryIso2, visaTypes: [] };
      countries.push(c);
      countryIndex.set(v.countryId,c);
    }
    c.visaTypes.push({
      id: v.id,
      countryId: v.countryId,
      name: configName(v, locale),
      categoryName: configName({ name: v.categoryName, nameFr: v.categoryNameFr, nameAr: v.categoryNameAr }, locale),
      fee: v.fee,
      currency: v.currency,
      minDays: v.minDays,
      maxDays: v.maxDays,
      description: configDescription(v, locale) || null,
    });
  }

  // Sort once using the UI locale: ICU ordering can differ during hydration.
  countries.sort((a,b)=>a.name.localeCompare(b.name,locale));
  const requirementMaps: Record<string, WizardRequirement[]> = {};
  const grouped=await coreTimed("agency.catalogue.requirements",()=>listRequirementsForVisaTypes(visaOptions.map(v=>v.id))).catch(()=>null);
  const requirementsLoaded=grouped!==null;
  const catalogueFingerprints:Record<string,string>={};
  if(grouped)for(const v of visaOptions)catalogueFingerprints[v.id]=bookingCatalogueFingerprint(v,grouped[v.id]??[]);
  if(grouped)for(const v of visaOptions)requirementMaps[v.id]=(grouped[v.id]??[]).map(r=>({...r,name:agencyDocumentName(r.code,r.name,locale,locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)}));
  if (!requirementsLoaded) return <div className="card"><EmptyState title={ct("Visa services are temporarily unavailable")} body={ct("Please try again. Your wallet has not been charged.")} action={<a href="/portal/applications/new" className="btn-primary">{ct("Try again")}</a>} /></div>;

  // ?destination=<countryId> deep link — shareable destination, and the only
  // way to reach the programme cards without JavaScript.
  const initialCountry = typeof sp.destination === "string" ? countryIndex.get(sp.destination) : undefined;
  const initialVisa = initialCountry?.visaTypes.find(v=>v.id===sp.programme);
  const destinationParam = initialCountry?.id ?? null;

  const errorCode = typeof sp.error === "string" ? sp.error : null;
  const serverError = errorCode
    ? ct(`request.error.${errorCode}`) === `request.error.${errorCode}`
      ? ct("request.error.INTERNAL")
      : ct(`request.error.${errorCode}`)
    : null;

  const labels: WizardLabels = {
    stepChoose: ct("Visa & Traveller"),
    stepUpload: ct("Documents"),
    stepPreview: ct("Review & Submit"),
    destinationQuestion: ct("Where is your traveler going?"),
    destinationHint: ct("Search a destination and pick a visa programme. Only destinations with a bookable DZD programme are shown."),
    searchDestination: ct("Search a destination…"),
    noDestinationMatch: ct("No destination matches your search."),
    destinationsAvailable: ct("{count} destinations available"),
    popularDestinations: ct("Popular destinations"),
    destination: ct("Destination"),
    change: ct("Change"),
    chooseVisa: ct("Choose visa type"),
    selectVisa: ct("Pick a destination to see its visa programmes."),
    availableProgrammes: ct("Available visa programmes"),
    fee: ct("Fee"),
    processing: ct("Processing time"),
    days: ct("days"),
    processingUnspecified: ct("Processing time not specified"),
    notes: ct("Notes for ESSAFARIA (optional)"),
    notesPlaceholder: ct("Travel dates, group context, special requests…"),
    applicant: ct("Applicant"),
    fullName: ct("Full name"),
    fullNamePlaceholder: ct("Full name as in passport"),
    nationality: ct("Nationality"),
    next: ct("Next"),
    back: ct("Back"),
    required: ct("Required"),
    optional: ct("Optional"),
    uploadHint: ct("PDF, JPEG, PNG, WEBP, DOC or DOCX · maximum 2 MB per file"),
    fileTooLarge: ct("Files must be 2 MB or smaller."),
    chooseFile: ct("Choose file"),
    documents: ct("Upload the required documents"),
    reviewTitle: ct("Preview & confirm"),
    reviewSubtitle: ct("Check your visa, traveller and documents before submitting."),
    walletBalance: ct("Wallet balance"),
    balanceAfter: ct("Balance after submission"),
    chargeNote: ct("Your wallet will be charged when your application is submitted."),
    confirmSubmit: ct("Confirm & submit"),
    submitApplication: ct("Submit application"),
    submitting: ct("Submitting…"),
    missingPrefix: ({fr:"Prochaine pièce à ajouter",en:"Next required document",ar:"الوثيقة المطلوبة التالية"})[locale],
    summaryApplicant: ct("Applicant"),
    summaryDocuments: ct("Documents"),
    noDocumentsRequired: ct("This visa programme has no document requirements."),
    validationChooseCountry: ct("Choose a destination to continue."),
    validationChooseVisa: ct("Choose a visa programme to continue."),
    validationApplicant: ct("Enter the applicant's full name and choose a nationality."),
    searchNationality: ct("Choose nationality"),
    sectionVisa: ct("Visa"),
    programme: ct("Visa programme"),
    sectionApplicant: ct("Applicant"),
    sectionPayment: ct("Payment summary"),
    insufficientTitle: ct("Insufficient wallet balance"),
    requiredAmount: ct("Required amount"),
    currentBalance: ct("Current balance"),
    missingAmount: ct("Missing amount"),
    requestTopup: ct("Request wallet top-up"),
    uploaded: ct("Selected"),
    remove: ct("Remove"),
  };

  const uiLocale = locale === "ar" ? "ar" : locale === "fr" ? "fr" : "en";

  const group=canAccessGroups(user);
  const groupedMode=sp.mode==="group";
  const size=typeof sp.size==="string"?Number(sp.size):NaN;
  const initialSize=groupedMode&&Number.isSafeInteger(size)&&size>=GROUP_MIN&&size<=GROUP_MAX?size:undefined;
  if(groupedMode&&!group)notFound();
  let initialRoster:TravellerSource[]|undefined,rosterUnavailable=false;
  const repeatId=typeof sp.repeatGroup==="string"?sp.repeatGroup:undefined;
  if(groupedMode&&group&&repeatId){
    if(!uuid(repeatId))notFound();
    const roster=await pool.query<{member_count:number;profile_id:string|null}>(`select g.member_count,l.profile_id from ${qt("visa_request_groups")} g join ${qt("visa_request_group_members")} m on m.group_id=g.id and m.agency_id=g.agency_id join ${qt("applications")} a on a.id=m.application_id and a.agency_id=m.agency_id left join ${qt("applicants")} t on t.application_id=a.id left join ${qt("traveller_profile_links")} l on l.applicant_id=t.id and l.agency_id=g.agency_id where g.id=$1 and g.agency_id=$2 order by m.position`,[repeatId,user.agencyId]);
    if(!roster.rows.length)notFound();
    const ids=roster.rows.map(r=>r.profile_id);
    if(groupReuseReady(ids,roster.rows[0]!.member_count)){
      const sources=await Promise.all(ids.map(id=>repeatSource(user,id!))).catch(()=>null);
      if(sources&&sources.every((x):x is TravellerSource=>Boolean(x)))initialRoster=sources;else rosterUnavailable=true;
    }else rosterUnavailable=true;
  }
  const scope=user.id+":"+user.agencyId;
  const resume=typeof sp.resume==="string"&&uuid(sp.resume)?sp.resume:undefined;
  const modeLabel = group ? ct("New visa request") : undefined;
  const groupForm = group ? <><PageHeader title={ct("New visa request")} actions={<AcademyHelp locale={uiLocale} module="groups"/>}/><GroupWizard initialSize={initialSize} modeLabel={modeLabel} initialCountryId={destinationParam} initialVisaTypeId={initialVisa?.id} key={repeatId??"new"} initialRoster={initialRoster} rosterUnavailable={rosterUnavailable} locale={uiLocale} today={algeriaToday()} countries={countries} nationalities={NATIONALITIES.map(n=>({code:n.code,label:nationalityLabel(n.code,uiLocale)}))} requirementsByVisaType={requirementMaps} defaultNationality={prefs.nationality} walletBalance={wallet.balance} catalogueFingerprints={catalogueFingerprints} recoveryKey={"essafaria-group-attempt:"+user.id}/></> : null;
  const individualForm = (
    <>
      <PageHeader
        title={ct("New visa request")}
        actions={<AcademyHelp locale={uiLocale} module="first"/>}
      />
      <RequestWizard
        modeLabel={modeLabel}
        recoveryKey={"essafaria-request-attempt:"+user.id}
        documentIntelligence={documentIntelligenceEnabled()}
        travellerHub={hub}
        travellerSource={source}
        parallelStaging={parallelStagingEnabled()}
        catalogueFingerprints={catalogueFingerprints}
        today={algeriaToday()}
        countries={countries}
        nationalities={NATIONALITIES.map((n) => ({ code: n.code, label: nationalityLabel(n.code, uiLocale) }))}
        defaultNationality={prefs.nationality}
        requirementsByVisaType={requirementMaps}
        walletBalance={wallet.balance}
        walletCurrency={wallet.currency}
        locale={uiLocale}
        labels={labels}
        serverError={serverError}
        initialCountryId={destinationParam}
        initialVisaTypeId={initialVisa?.id}
        topupPath="/portal/wallet"
      />
    </>
  );
  return <RequestWorkspace key={[scope,repeatId,source?.id,resume,initialVisa?.id,initialCountry?.id,initialSize].join(":")}
    scope={scope} suggestions={suggestions} locale={uiLocale}
    resume={resume} initialVisaId={initialVisa?.id} initialCountryId={initialCountry?.id}
    fingerprint={initialVisa?catalogueFingerprints[initialVisa.id]:undefined} initialGroup={groupedMode} single={individualForm} group={groupForm}/>;
}
