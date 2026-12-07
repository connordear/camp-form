"use client";

import { formatDistanceToNow } from "date-fns";
import {
  ClipboardCopyIcon,
  DownloadIcon,
  FilterIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DRAFT_STATES,
  type DraftState,
  toCsv,
  uniqueEmails,
} from "@/lib/draft-progress";
import type { AdminDraft } from "@/lib/services/draft-admin-service";
import { formatDateRange } from "@/lib/utils";
import { deleteEndedDrafts } from "../actions";
import { RegisterManuallyDialog } from "./register-manually-dialog";

/** "active" is the default: drafts a reminder or a phone call can still help. */
type StateFilter = "active" | "all" | DraftState;

const STATE_BADGE: Record<DraftState, string> = {
  open: "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  closed:
    "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  ended: "text-muted-foreground",
};

const stateLabel = (state: DraftState) =>
  DRAFT_STATES.find((s) => s.state === state)?.label ?? state;

function matchesState(draft: AdminDraft, filter: StateFilter): boolean {
  if (filter === "all") return true;
  if (filter === "active") return draft.state !== "ended";
  return draft.state === filter;
}

function matchesSearch(draft: AdminDraft, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [draft.camperName, draft.parentName, draft.parentEmail, draft.campName]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function downloadCsv(drafts: AdminDraft[], year: number) {
  const csv = toCsv([
    [
      "Parent",
      "Email",
      "Camper",
      "Camp",
      "Status",
      "Steps done",
      "Next step",
      "Last updated",
    ],
    ...drafts.map((d) => [
      d.parentName,
      d.parentEmail,
      d.camperName,
      d.campName,
      stateLabel(d.state),
      `${d.stepsDone}/${d.stepsTotal}`,
      d.nextStep,
      new Date(d.updatedAt).toISOString().slice(0, 10),
    ]),
  ]);
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `draft-registrations-${year}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}

function DeleteEndedButton({ year, count }: { year: number; count: number }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={count === 0}>
          <Trash2Icon className="size-4" />
          Delete ended drafts ({count})
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {count} ended drafts?</AlertDialogTitle>
          <AlertDialogDescription>
            These are unfinished sign-ups for {year} camps that are already
            over. Families can no longer see or pay for them. The campers,
            contacts and medical info are kept; only the drafts go. This
            can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() =>
              startTransition(async () => {
                try {
                  const { deleted } = await deleteEndedDrafts(year);
                  toast.success(
                    `Deleted ${deleted} draft${deleted === 1 ? "" : "s"}`,
                  );
                  router.refresh();
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Could not delete",
                  );
                }
              })
            }
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DraftsList({
  drafts,
  year,
  initialCamp,
  isAdmin,
}: {
  drafts: AdminDraft[];
  year: number;
  initialCamp: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [camp, setCamp] = useState(initialCamp);
  const [stateFilter, setStateFilter] = useState<StateFilter>("active");
  const [registering, setRegistering] = useState<AdminDraft | null>(null);

  const camps = useMemo(() => {
    const byId = new Map(drafts.map((d) => [d.campId, d.campName]));
    return [...byId]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [drafts]);

  const visible = useMemo(
    () =>
      drafts.filter(
        (d) =>
          (camp === "all" || d.campId === camp) &&
          matchesState(d, stateFilter) &&
          matchesSearch(d, search),
      ),
    [drafts, camp, stateFilter, search],
  );

  const counts = useMemo(() => {
    const c: Record<DraftState, number> = { open: 0, closed: 0, ended: 0 };
    for (const d of drafts) c[d.state]++;
    return c;
  }, [drafts]);

  const emails = uniqueEmails(visible);

  const copyEmails = async () => {
    try {
      await navigator.clipboard.writeText(emails.join(", "));
      toast.success(
        `Copied ${emails.length} email${emails.length === 1 ? "" : "s"}`,
      );
    } catch {
      toast.error("Could not copy to the clipboard");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Drafts</h1>
          <p className="text-muted-foreground">
            Unfinished sign-ups for {year}: who to remind, and how far they got.
          </p>
        </div>
        {isAdmin && <DeleteEndedButton year={year} count={counts.ended} />}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Open" value={counts.open} />
        <SummaryCard label="Sign-up closed" value={counts.closed} />
        <SummaryCard label="Camp ended" value={counts.ended} />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="relative flex-1 min-w-64">
          <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by camper, parent, email or camp..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={camp} onValueChange={setCamp}>
          <SelectTrigger className="w-48" aria-label="Filter by camp">
            <SelectValue placeholder="Filter by camp" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Camps</SelectItem>
            {camps.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <FilterIcon className="size-4 text-muted-foreground" />
          <Select
            value={stateFilter}
            onValueChange={(v) => setStateFilter(v as StateFilter)}
          >
            <SelectTrigger className="w-44" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Open + closed</SelectItem>
              {DRAFT_STATES.map((s) => (
                <SelectItem key={s.state} value={s.state}>
                  {s.label}
                </SelectItem>
              ))}
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={copyEmails}
          disabled={emails.length === 0}
        >
          <ClipboardCopyIcon className="size-4" />
          Copy {emails.length} email{emails.length === 1 ? "" : "s"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => downloadCsv(visible, year)}
          disabled={visible.length === 0}
        >
          <DownloadIcon className="size-4" />
          Download CSV
        </Button>
        <span className="text-sm text-muted-foreground">
          {visible.length} of {drafts.length} drafts shown
        </span>
      </div>

      <Card className="p-0">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Camper</TableHead>
                <TableHead>Camp</TableHead>
                <TableHead>Parent</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead className="hidden md:table-cell">Updated</TableHead>
                {isAdmin && <TableHead className="sr-only">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isAdmin ? 7 : 6}
                    className="h-32 text-center text-muted-foreground"
                  >
                    {drafts.length === 0
                      ? `No drafts for ${year}.`
                      : "No drafts match your filters."}
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">
                      {d.camperName}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{d.campName}</div>
                      <div className="text-sm text-muted-foreground">
                        {formatDateRange(d.startDate, d.endDate)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>{d.parentName}</div>
                      <a
                        href={`mailto:${d.parentEmail}`}
                        className="text-sm text-muted-foreground underline underline-offset-2"
                      >
                        {d.parentEmail}
                      </a>
                    </TableCell>
                    <TableCell>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="cursor-default">
                            <div className="text-sm tabular-nums">
                              {d.stepsDone}/{d.stepsTotal} steps
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Next: {d.nextStep}
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          {d.incompleteSteps.length === 0
                            ? "Every form is filled in; only payment is left."
                            : `Missing: ${d.incompleteSteps.map((s) => s.label).join(", ")}`}
                        </TooltipContent>
                      </Tooltip>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant="outline" className={STATE_BADGE[d.state]}>
                        {stateLabel(d.state)}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                      {formatDistanceToNow(new Date(d.updatedAt), {
                        addSuffix: true,
                      })}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        {d.state !== "ended" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRegistering(d)}
                          >
                            Register
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {isAdmin && (
        <RegisterManuallyDialog
          draft={registering}
          onClose={() => setRegistering(null)}
          onRegistered={() => {
            setRegistering(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
