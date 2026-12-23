export const panoramaRoute = "/portal/panorama-03-6";

export function panoramaPreview() {
  const branch = process.env.VERCEL_GIT_COMMIT_REF;
  return process.env.VERCEL_ENV === "preview" && (
    branch === "codex/isolated-clean-preview-agence-v2-20261221" ||
    branch === "codex/isolated-clean-preview-visa-os-public-agence-20261223"
  );
}
