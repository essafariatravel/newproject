/** The custom letterforms of the original destination films, including the ascending bars on A. */
const s = "M74 15C65 5 53 0 36 0 15 0 2 12 2 29c0 17 12 24 35 29 16 4 21 7 21 13 0 7-7 11-19 11-12 0-22-5-31-13L0 85c10 10 24 15 40 15 23 0 38-11 38-30 0-16-11-24-34-29-17-4-22-7-22-13 0-6 6-10 16-10 10 0 19 4 27 11Z";
const a = "M0 98 41 2H62L103 98H80L51.5 27 23 98ZM24 84 31 67 69 57 76 74Z";

function EssafariaWordmark() {
  return (
    <svg viewBox="0 0 773 100" fill="currentColor" className="essafaria-wordmark" aria-hidden="true" focusable="false">
      <path d="M0 2H73V20H21V40H66V58H21V80H74V98H0Z" />
      <path transform="translate(83)" d={s} />
      <path transform="translate(169)" d={s} />
      <path transform="translate(250)" d={a} />
      <path d="M362 2H436L428 21H383V43H421L413 62H383V98H362Z" />
      <path transform="translate(424)" d={a} />
      <path transform="translate(536)" fillRule="evenodd" d="M0 2H44C68 2 81 14 81 34 81 49 74 59 61 64L85 98H60L39 68H21V98H0ZM21 21V50H43C54 50 60 45 60 35 60 26 54 21 43 21Z" />
      <path d="M639 2H660V98H639Z" />
      <path transform="translate(670)" d={a} />
    </svg>
  );
}

/** Independent from the approved agency masthead. A configured logo takes precedence. */
export function PublicBrandLockup({ logoUrl }: { logoUrl: string | null }) {
  return (
    <span className="public-signature" dir="ltr" role="img" aria-label="ESSAFARIA VISA OS">
      {logoUrl ? (
        <img className="home-configured-logo" src={logoUrl} alt="" width="126" height="42" />
      ) : <EssafariaWordmark />}
      <span className="signature-product">Visa OS</span>
    </span>
  );
}
