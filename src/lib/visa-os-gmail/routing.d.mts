export declare function notificationAudience(facts: {
  type: string; status: string; userId: string; role: string; to: string; pending: boolean;
  owner: string | null; agencyId: string | null; applicationId: string | null; link: string | null;
  agencyStatus: string | null; caseOwner: string | null; assigned: string | null;
  requestStatus: string | null; decidedAt: Date | null;
}): 'agency' | 'staff' | null;
