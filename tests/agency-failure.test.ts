import { expect, it } from "vitest";
import { z } from "zod";
import { AppError } from "@/lib/types";
import { agencyFailure } from "@/lib/agency-failure";

it.each([
  ["VALIDATION",400,"input"],["UNAUTHENTICATED",401,"session"],
  ["FORBIDDEN",403,"permission"],["NOT_FOUND",404,"input"],["SESSION_CHANGED",409,"session"],
  ["ATTEMPT_CHANGED",409,"conflict"],["FILE_TOO_LARGE",413,"input"],["RATE_LIMITED",429,"limit"],
  ["INTERNAL",500,"server"],["SERVICE_UNAVAILABLE",503,"server"],
  ["STORAGE_READ_FAILED",503,"storage"],["STORAGE_WRITE_FAILED",503,"storage"],
  ["VAULT_CAPACITY",409,"storage"],["CATALOGUE_CHANGED",409,"conflict"],
] as const)("classifies %s consistently, without including the exception", (code,status,category)=>{
  expect(agencyFailure(new AppError(code,"private"))).toEqual({code,status,category});
});
it("does not leak unexpected failures or validation values",()=>{
  expect(agencyFailure(new Error("private"))).toEqual({code:"INTERNAL",status:500,category:"server"});
  expect(agencyFailure(z.string().safeParse({secret:"private"}).error))
    .toEqual({code:"VALIDATION",status:400,category:"input"});
});
