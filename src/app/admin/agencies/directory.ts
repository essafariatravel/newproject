// Only list parameters travel with a staff detail link. No general redirect URLs.
type Query = Record<string, string | string[] | undefined>;
export function directorySuffix(area: "agencies" | "registrations", input: Query) {
  const query = new URLSearchParams();
  if (typeof input.q === "string" && input.q.trim()) query.set("q", input.q);
  if (area === "agencies" && input.closed === "1") query.set("closed", "1");
  if (area === "registrations") {
    if (typeof input.status === "string" && ["PENDING","UNDER_REVIEW","MORE_INFORMATION_REQUIRED","APPROVED","REJECTED"].includes(input.status))
      query.set("status", input.status);
    if (typeof input.page === "string" && /^[1-9][0-9]*$/.test(input.page) && Number(input.page) > 1 && Number.isSafeInteger(Number(input.page)))
      query.set("page", input.page);
  }
  return query.size ? "?" + query.toString() : "";
}
