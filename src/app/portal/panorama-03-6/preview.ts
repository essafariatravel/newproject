export const panoramaRoute = "/portal/panorama-03-6";

export function panoramaPreview() {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  // The archived, self-contained reference is exclusive to the original design branch.
  return process.env.VERCEL_ENV === "preview" && branch === "codex/isolated-clean-preview-agence-v2-20261221";
}
