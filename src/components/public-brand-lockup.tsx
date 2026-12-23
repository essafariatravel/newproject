/** Shared public mark. The parent link carries the configured accessible name. */
export function PublicBrandLockup({ logoUrl }: { logoUrl: string | null }) {
  return (
    <>
      {logoUrl ? (
        <img className="home-configured-logo" src={logoUrl} alt="" width="126" height="42" />
      ) : (
        <img className="os-mark" src="/brand/visa-os/orbite.png" width="150" height="102" alt="" />
      )}
      <span className="home-brand-name" dir="ltr">
        <b>ESSAFARIA</b>{" "}
        <span className="os-brand-product">VISA OS</span>
      </span>
    </>
  );
}
