import { adminPanelPage, getSession } from "@/lib/auth-helpers";
import { parseYearParam } from "../utils";
import { getDraftsForAdmin } from "./actions";
import { DraftsList } from "./components/drafts-list";

interface DraftsYearPageProps {
  params: Promise<{ year: string }>;
  searchParams: Promise<{ camp?: string }>;
}

async function DraftsYearPage({ params, searchParams }: DraftsYearPageProps) {
  const { year: yearParam } = await params;
  const { camp } = await searchParams;
  const year = parseYearParam(yearParam);
  const session = await getSession();

  const drafts = await getDraftsForAdmin(year);

  return (
    <DraftsList
      // Remount when the year changes so filters reset.
      key={year}
      drafts={drafts}
      year={year}
      initialCamp={camp ?? "all"}
      isAdmin={session?.user.role === "admin"}
    />
  );
}

export default adminPanelPage(DraftsYearPage);
