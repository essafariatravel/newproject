export const panoramaRoute = "/portal/panorama-03-6";

export function panoramaPreview() {
  return process.env.VERCEL_ENV === "preview"
    && process.env.VERCEL_GIT_COMMIT_REF === "codex/isolated-clean-preview-agence-v2-20261221";
}
