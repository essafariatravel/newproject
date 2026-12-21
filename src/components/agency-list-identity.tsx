import Link from "next/link";
import { agencyPrimaryLabel } from "@/lib/agency-display";

export function AgencyListIdentity(props: {
  id: string;
  legalName: string | null;
  tradingName: string | null;
  email: string;
  listSuffix?: string;
}) {
  const label = agencyPrimaryLabel(props);
  return (
    <span className="min-w-0">
      <Link
        href={`/admin/agencies/${props.id}${props.listSuffix ?? ""}`}
        className="block truncate font-semibold text-navy-900 hover:underline"
      >
        {label}
      </Link>
      <bdi dir="ltr" className="block truncate text-sm text-slate-600">{props.email}</bdi>
    </span>
  );
}
