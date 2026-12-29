"use server";

import { requireStaff } from "@/lib/auth";
import { cancelStaffUpload, stageStaffChunk } from "@/lib/staff-uploads";

export async function stageStaffChunkAction(form: FormData) {
  const actor = await requireStaff();
  try {
    await stageStaffChunk(actor, form);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function cancelStaffUploadAction(form: FormData) {
  await cancelStaffUpload(await requireStaff(), form);
}
