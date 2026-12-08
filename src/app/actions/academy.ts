"use server";
import {requireAgencyUser,requireStaff} from "@/lib/auth";
import {recordLearning,saveDraft,publishDraft,beginAssessment,submitAssessment,academyRevisionHistory} from "@/lib/academy-lms";
import {revalidatePath} from "next/cache";
export async function academyRecord(input:Parameters<typeof recordLearning>[1]){try{return {ok:true as const,state:await recordLearning(await requireAgencyUser(),input)}}catch{return {ok:false as const}}}
export async function academySaveDraft(id:unknown,base:unknown,expected:unknown,bundle:unknown){try{const draft=await saveDraft(await requireStaff(),id,base,expected,bundle);revalidatePath("/admin/academy");return {ok:true as const,draft}}catch{return {ok:false as const}}}
export async function academyPublish(id:unknown,draft:unknown,confirmed:unknown){try{const version=await publishDraft(await requireStaff(),id,draft,confirmed);revalidatePath("/admin/academy");revalidatePath("/portal/academy");return {ok:true as const,version}}catch{return {ok:false as const}}}

export async function academyBegin(locale:unknown){try{return {ok:true as const,challenge:await beginAssessment(await requireAgencyUser(),locale)}}catch{return {ok:false as const}}}
export async function academySubmit(id:unknown,answers:unknown){try{const result=await submitAssessment(await requireAgencyUser(),id,answers);revalidatePath("/portal/academy");return {ok:true as const,result}}catch{return {ok:false as const}}}

export async function academyHistory(id:unknown){try{return {ok:true as const,revisions:await academyRevisionHistory(await requireStaff(),id)}}catch{return {ok:false as const}}}
