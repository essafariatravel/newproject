import Link from "next/link";
import { conversationInbox } from "@/lib/inbox";
import { contentT } from "@/lib/i18n-content";
import { formatDateTime } from "@/lib/format";
import { openConversationAction } from "@/app/actions/communications";
import { EmptyState,PageHeader } from "@/components/ui";
import type { AuthUser } from "@/lib/types";
import type { UiLocale } from "@/lib/ui-i18n";
export async function ConversationInbox({user,locale,sp}:{user:AuthUser;locale:UiLocale;sp:Record<string,string|undefined>}){
  const ct = contentT(locale);
  const filter = sp.filter === "reply" || sp.filter === "unread" ? sp.filter : "all";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0,160) : "";
  const n = Number(sp.page);
  const page = Number.isSafeInteger(n) && n > 0 && n <= 10000 ? n : 1;
  const threads = await conversationInbox(user, {q, filter, page});
  const href = (selection: string, number = 1) => {
    const query = new URLSearchParams({filter:selection});
    if (q) query.set("q",q);
    if (number > 1) query.set("page",String(number));
    return `?${query.toString()}`;
  };
  const labels = {
    fr:{previous:"Précédent",empty:"Aucune conversation pour cette sélection",clear:"Voir tous les échanges",pages:"Pages des conversations"},
    en:{previous:"Previous",empty:"No conversations match these filters",clear:"All conversations",pages:"Conversation pages"},
    ar:{previous:"السابق",empty:"لا توجد محادثات مطابقة",clear:"كل المحادثات",pages:"صفحات المحادثات"},
  }[locale];
  return <>
    <PageHeader title={ct("Communications")} subtitle={ct("Conversations attached to your travellers' dossiers.")}/>
    <form method="get" role="search" className="ops-query mb-4 flex flex-col gap-2 sm:flex-row">
      <label htmlFor="inbox-search" className="sr-only">{ct("Search")}</label>
      <input type="hidden" name="filter" value={filter} />
      <input key={q} id="inbox-search" className="input flex-1" dir="auto" name="q" type="search" maxLength={160}
        defaultValue={q} placeholder={ct("Traveller, agency or reference")}/>
      <button type="submit" className="btn-secondary">{ct("Search")}</button>
    </form>
    <nav className="ops-index" aria-label={ct("Filter")}>
      {([["all","All"],["reply","Needs reply"],["unread","Unread"]] as const).map(([key,label]) =>
        <Link key={key} href={href(key)} aria-current={key === filter ? "page" : undefined}>{ct(label)}</Link>
      )}
    </nav>
    {threads.length ? <ol className="conversation-inbox ops-thread-list">
      {threads.map(thread => <li key={thread.applicationId}>
        <form action={openConversationAction}>
          <input type="hidden" name="applicationId" value={thread.applicationId}/>
          <button className="conversation-thread" type="submit">
            <span className="conversation-heading">
              <strong><bdi>{thread.traveller || thread.reference}</bdi></strong>
              <small>{!user.agencyId && thread.agencyName ? <><bdi>{thread.agencyName}</bdi> · </> : null}<bdi>{thread.destination}</bdi> · <bdi>{thread.visa}</bdi></small>
            </span>
            <span className="conversation-preview">
              {!user.agencyId && thread.visibility === "INTERNAL" ? <strong className="ops-note">{ct("Internal note")} · </strong> : null}
              <bdi>{thread.body}</bdi>
              <small><bdi>{thread.reference}</bdi> · <bdi>{formatDateTime(thread.createdAt,locale)}</bdi></small>
            </span>
            <span className="conversation-state">
              {thread.unread ? <strong>{ct("Unread")}</strong> : null}
              {thread.needsReply ? <span>{ct("Needs reply")}</span> : null}
              <span className="directional-arrow" aria-hidden="true">→</span>
            </span>
          </button>
        </form>
      </li>)}
    </ol> : <div className="ops-no-results">
      <EmptyState title={q || filter !== "all" || page > 1 ? labels.empty : ct("No messages yet")} body={ct("Messages remain attached to each dossier.")}/>
      {q || filter !== "all" ? <Link className="btn-secondary" href="?filter=all">{labels.clear}</Link> : null}
    </div>}
    {page > 1 || threads.length === 100 ? <nav aria-label={labels.pages} className="mt-6 flex items-center gap-4">
      {page > 1 ? <Link className="btn-secondary" href={href(filter,page-1)}>{labels.previous}</Link> : null}
      <span aria-current="page">{page}</span>
      {threads.length === 100 && page < 10000 ? <Link className="btn-secondary" href={href(filter,page+1)}>{ct("Next")}</Link> : null}
    </nav> : null}
  </>;
}
