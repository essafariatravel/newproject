import {qualificationCatalogue} from "@/lib/smart-rule-preview-catalogue";
import "../rules-preview/rules-preview.css";
import {smartAgencyAllowed,smartSubmissionEnabled} from "@/lib/smart-rule-draft-policy";
import {CHINA_FIRST_VISA_CODE} from "@/lib/china-minor-policy";
import {AcademyHelp} from "@/components/academy-help";
import {GroupWizard} from "./group-wizard";
import {canAccessGroups} from "@/lib/group-access";
import {groupCopy} from "@/lib/group-copy";
import Link from "next/link";
import {hubEnabled,documentIntelligenceEnabled,parallelStagingEnabled,uuid,type TravellerSource} from "@/lib/traveller-hub-policy";
import {groupReuseReady} from "@/lib/group-policy";
import {pool} from "@/lib/db";
import {qualifiedTable as qt} from "@/lib/database-schema";
import {repeatSource} from "@/lib/traveller-hub";
import {notFound} from "next/navigation";
import { configName, configDescription } from "@/lib/config-localization";
import { portalPageUser } from "@/lib/page-auth";
import { activeVisaOptions } from "@/lib/queries";
import { listRequirementsForVisaTypes } from "@/lib/requests";
import { getBalance } from "@/lib/wallet";
import { PageHeader, EmptyState } from "@/components/ui";
import { getUiLocale, localizedDocTypeName } from "@/lib/ui-i18n";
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
 * Phase 2-Final — exactly THREE user-facing steps:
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
  const [prefs,locale]=await Promise.all([readAgencyPrefs(user.id),getUiLocale(sp)]);
  const ct = contentT(locale);
  const hub=hubEnabled();const source=hub&&typeof sp.traveller==="string"?uuid(sp.traveller)?await repeatSource(user,sp.traveller):null:null;
  if(hub&&typeof sp.traveller==="string"&&!source)notFound();

  const load = await coreTimed("agency.booking.read",()=>Promise.all([
    activeVisaOptions(),
    getBalance(user.agencyId),
  ])).catch(() => null);
  if (!load) return <div className="card"><EmptyState title={ct("Visa services are temporarily unavailable")} body={ct("Please try again. Your wallet has not been charged.")} action={<a href="/portal/applications/new" className="btn-primary">{ct("Try again")}</a>} /></div>;
  const [visaOptions, wallet] = load;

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
      conditionalDraft:smartSubmissionEnabled()&&smartAgencyAllowed(user)&&v.code===CHINA_FIRST_VISA_CODE,
      previewEnvironment:process.env.VERCEL_ENV==="preview",
    });
  }

  const requirementMaps: Record<string, WizardRequirement[]> = {};
  const grouped=await coreTimed("agency.catalogue.requirements",()=>listRequirementsForVisaTypes(visaOptions.map(v=>v.id))).catch(()=>null);
  const requirementsLoaded=grouped!==null;
  const catalogueFingerprints:Record<string,string>={};
  if(grouped)for(const v of visaOptions)catalogueFingerprints[v.id]=bookingCatalogueFingerprint(v,grouped[v.id]??[]);
  if(grouped)for(const v of visaOptions)requirementMaps[v.id]=(grouped[v.id]??[]).map(r=>({...r,name:(locale==="fr"?r.nameFr:locale==="ar"?r.nameAr:null)?.trim()||localizedDocTypeName(r.code,r.name,locale)}));
  if (!requirementsLoaded) return <div className="card"><EmptyState title={ct("Visa services are temporarily unavailable")} body={ct("Please try again. Your wallet has not been charged.")} action={<a href="/portal/applications/new" className="btn-primary">{ct("Try again")}</a>} /></div>;

  for(const country of countries)for(const option of country.visaTypes){const product=visaOptions.find(v=>v.id===option.id);if(product){option.qualificationCatalogue=qualificationCatalogue(product,locale,requirementMaps[option.id]??[]);if(option.qualificationCatalogue){option.name=({fr:"Visa Sticker Première demande",en:"Sticker visa · First application",ar:"تأشيرة ملصقة · الطلب الأول"})[locale];}}}

  // ?destination=<countryId> deep link — shareable destination, and the only
  // way to reach the programme cards without JavaScript.
  const destinationParam = typeof sp.destination === "string" ? sp.destination : null;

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
    missingPrefix: ct("Required documents missing"),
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
  const modes=group?<nav className="group-mode-selector" aria-label={ct("New visa request")}><Link href="/portal/applications/new" aria-current={!groupedMode?"page":undefined}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="7" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>{groupCopy[uiLocale].single}</Link><Link href="/portal/applications/new?mode=group" aria-current={groupedMode?"page":undefined}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="9" cy="7" r="3.5"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 7m2 3a6 6 0 0 1 4 5v2"/></svg>{groupCopy[uiLocale].group}</Link></nav>:null;
  // The conditional qualification is now selected natively with the China programme.
  if(groupedMode)return <><PageHeader title={ct("New visa request")} actions={<AcademyHelp locale={uiLocale} module="groups"/>}/>{modes}<GroupWizard key={repeatId??"new"} initialRoster={initialRoster} rosterUnavailable={rosterUnavailable} locale={uiLocale} today={algeriaToday()} countries={countries} nationalities={NATIONALITIES.map(n=>({code:n.code,label:nationalityLabel(n.code,uiLocale)}))} requirementsByVisaType={requirementMaps} defaultNationality={prefs.nationality} walletBalance={wallet.balance} catalogueFingerprints={catalogueFingerprints} recoveryKey={"essafaria-group-attempt:"+user.id}/></>;
  return (
    <>
      <PageHeader
        title={ct("New visa request")}
        actions={<AcademyHelp locale={uiLocale} module="first"/>}
        subtitle={ct("Three steps: choose the destination and visa, upload the documents, preview and submit. Nothing is saved before the final confirmation.")}
      />
      {modes}
      
      <RequestWizard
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
        initialVisaTypeId={typeof sp.programme==="string"?sp.programme:null}
        topupPath="/portal/wallet"
      />
    </>
  );
}
