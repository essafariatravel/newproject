"use server";
import {requireOpenPortalFeature} from "@/lib/portal-feature-access";
import {requireAgencyUser,requireStaff} from "@/lib/auth";
import {recordLearning,saveDraft,publishDraft,beginAssessment,submitAssessment,academyRevisionHistory,saveAcademyContent,publishAcademyContent,cancelAcademySchedule,completeAcademySupplement,setTrainingAssignment,verifyTeamAchievement,saveAssessmentDraft,setAcademyDependency,purgeExpiredAcademyDrafts} from "@/lib/academy-lms";
import {revalidatePath} from "next/cache";
async function openAcademyAgency(){const user=await requireAgencyUser();await requireOpenPortalFeature("academy");return user}
export async function academyRecord(input:Parameters<typeof recordLearning>[1]){try{return {ok:true as const,state:await recordLearning(await openAcademyAgency(),input)}}catch{return {ok:false as const}}}
export async function academySaveDraft(id:unknown,base:unknown,expected:unknown,bundle:unknown){try{const draft=await saveDraft(await requireStaff(),id,base,expected,bundle);revalidatePath("/admin/academy");return {ok:true as const,draft}}catch{return {ok:false as const}}}
export async function academyPublish(id:unknown,draft:unknown,confirmed:unknown){try{const version=await publishDraft(await requireStaff(),id,draft,confirmed);revalidatePath("/admin/academy");revalidatePath("/portal/academy");return {ok:true as const,version}}catch{return {ok:false as const}}}

export async function academyBegin(locale:unknown){try{return {ok:true as const,challenge:await beginAssessment(await openAcademyAgency(),locale)}}catch{return {ok:false as const}}}
export async function academySubmit(id:unknown,answers:unknown,revision:unknown){try{const result=await submitAssessment(await openAcademyAgency(),id,answers,revision);revalidatePath("/portal/academy");return {ok:true as const,result}}catch{return {ok:false as const}}}

export async function academyHistory(id:unknown){try{return {ok:true as const,revisions:await academyRevisionHistory(await requireStaff(),id)}}catch{return {ok:false as const}}}

export async function academyContentSave(kind:unknown,key:unknown,expected:unknown,content:unknown){try{const revision=await saveAcademyContent(await requireStaff(),kind,key,expected,content);revalidatePath("/admin/academy/content");revalidatePath("/admin/academy/resources");return {ok:true as const,revision}}catch{return {ok:false as const}}}
export async function academyContentPublish(kind:unknown,key:unknown,id:unknown,when:unknown,confirmed:unknown){try{const revision=await publishAcademyContent(await requireStaff(),kind,key,id,when,confirmed);revalidatePath("/admin/academy/content");revalidatePath("/admin/academy/resources");revalidatePath("/portal/academy");return {ok:true as const,revision}}catch{return {ok:false as const}}}
export async function academyContentCancel(id:unknown){try{await cancelAcademySchedule(await requireStaff(),id);revalidatePath("/admin/academy/content");revalidatePath("/admin/academy/resources");return {ok:true as const}}catch{return {ok:false as const}}}
export async function academySupplementRecord(key:unknown,version:unknown,locale:unknown,answer:unknown){try{return {ok:true as const,...await completeAcademySupplement(await openAcademyAgency(),key,version,locale,answer)}}catch{return {ok:false as const}}}

export async function academyAssign(target:unknown,module:unknown,due:unknown,remove:unknown){try{await setTrainingAssignment(await openAcademyAgency(),target,module,due,remove);revalidatePath("/portal/academy/profile");revalidatePath("/portal/academy");return {ok:true as const}}catch{return {ok:false as const}}}
export async function academyVerifyTeam(reference:unknown){try{return {ok:true as const,result:await verifyTeamAchievement(await openAcademyAgency(),reference)}}catch{return {ok:false as const}}}

export async function academySaveAssessmentDraft(id:unknown,expected:unknown,answers:unknown){try{return {ok:true as const,revision:await saveAssessmentDraft(await openAcademyAgency(),id,expected,answers)}}catch{return {ok:false as const}}}

export async function academyDependencySet(module:unknown,visa:unknown,moduleVersion:unknown,ruleVersion:unknown,remove:unknown,confirmed:unknown){try{await setAcademyDependency(await requireStaff(),module,visa,moduleVersion,ruleVersion,remove,confirmed);revalidatePath("/admin/academy/dependencies");revalidatePath("/admin/academy/analytics");return {ok:true as const}}catch{return {ok:false as const}}}

export async function academyPurgeExpiredDrafts(confirmed:unknown){try{return {ok:true as const,count:await purgeExpiredAcademyDrafts(await requireStaff(),confirmed)}}catch{return {ok:false as const}}}
