export function releaseIdentity() {
  const deployment = process.env.NEXT_DEPLOYMENT_ID || process.env.VERCEL_DEPLOYMENT_ID;
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;
  return {
    deployment: typeof deployment === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(deployment) ? deployment : null,
    commit: commit && /^[0-9a-f]{40}$/.test(commit) ? commit : null,
  };
}
