import { spawnSync } from "node:child_process";

type Step = { name: string; args: string[] };

// Invoke npm through Node. Windows cannot spawn npm.cmd without a shell.
const npmCli = process.env.npm_execpath;
if (!npmCli && process.platform === "win32") {
  throw new Error("Run the SEO gate with npm run verify:seo.");
}
const steps: Step[] = [
  { name: "typecheck", args: ["run", "typecheck"] },
  { name: "lint", args: ["run", "lint"] },
  {
    name: "seo-contracts",
    args: [
      "test",
      "--",
      "tests/seo-indexation.test.ts",
      "tests/seo-locale-routing.test.ts",
      "tests/seo-route-policy.test.ts",
      "tests/seo-private-resources.test.ts",
      "tests/seo-public-links.test.ts",
      "tests/seo-public-performance.test.ts",
      "tests/seo-metadata-safety.test.ts",
      "tests/build-preview-guard.test.ts",
    ],
  },
];

const results: Array<{ name: string; ok: boolean }> = [];

for (const step of steps) {
  console.log(`\n== SEO gate: ${step.name} ==`);
  const argv = npmCli ? [npmCli, ...step.args] : step.args;
  const result = spawnSync(npmCli ? process.execPath : "npm", argv, {
    stdio: "inherit",
    env: {
      ...process.env,
      VERCEL: "0",
      VERCEL_ENV: "",
      DATABASE_URL: "",
      ALLOW_DEMO_SEED: "false",
    },
  });
  if (result.error) console.error(result.error.message);
  const ok = result.status === 0;
  results.push({ name: step.name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${step.name}`);
}

console.log("\n== SEO static gate summary ==");
for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"} ${result.name}`);
}

if (results.every((result) => result.ok)) {
  console.log("SEO_STATIC_GATE_PASS");
} else {
  console.error("SEO_STATIC_GATE_FAIL");
  process.exit(1);
}
