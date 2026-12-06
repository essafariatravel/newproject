export async function postVersionedForm(path: string, form: FormData): Promise<Response> {
  const body = new URLSearchParams();
  for (const [key, value] of form) {
    if (typeof value !== "string") throw new Error("Unexpected form field");
    body.append(key, value);
  }
  return fetch(path, { method: "POST", body, cache: "no-store", redirect: "error" });
}
