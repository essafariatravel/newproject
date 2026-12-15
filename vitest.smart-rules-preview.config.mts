import {defineConfig} from "vitest/config";
import path from "node:path";
if(process.env.VERCEL_ENV!=="preview"||process.env.DATABASE_SCHEMA!=="visa_os_preview"||process.env.VERCEL_GIT_COMMIT_REF!=="codex/essafaria-autonomous-completion-smart-rules-v1-20261215"||process.env.SMART_RULES_DB_QA!=="true")throw Error("Live QA is restricted to the authorized Preview branch");
export default defineConfig({resolve:{alias:{"@":path.resolve(import.meta.dirname,"./src")}},test:{include:["tests/smart-rule-live-db.test.ts"],env:{SMART_RULES_QA_RUNNER:"true"},fileParallelism:false,maxWorkers:1,testTimeout:60000}});
