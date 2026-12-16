"use client";

import { useActionState } from "react";
import {
  reviewReportedBoard,
  type AdminActionState,
} from "@/app/admin/actions";
import { Button } from "@/components/kit";

export type ReportedBoardRow = {
  id: string;
  title: string;
  hidden: boolean;
  reports: number;
  reasons: string[];
  details: string[];
  owner: string;
};

const REASON = {
  spam: "spam",
  copied: "copied",
  rude: "rude",
  personal: "private details",
  other: "other",
} as Record<string, string>;

/** Public boards people have reported: look, then keep or take down. */
export function ReportedBoards({ rows }: { rows: ReportedBoardRow[] }) {
  return (
    <ul className="mt-4 grid gap-3" data-testid="reported-boards">
      {rows.map((r) => (
        <Row key={r.id} row={r} />
      ))}
    </ul>
  );
}

function Row({ row }: { row: ReportedBoardRow }) {
  const [state, run, pending] = useActionState<AdminActionState, FormData>(
    reviewReportedBoard,
    {},
  );
  return (
    <li className="grid gap-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`/boards/${row.id}`}
          target="_blank"
          rel="noreferrer"
          className="font-semibold underline-offset-4 hover:underline"
        >
          {row.title}
        </a>
        <span className="text-grey-500">by {row.owner}</span>
        <span className="ml-auto tabular-nums">
          {row.reports} report{row.reports === 1 ? "" : "s"}:{" "}
          {row.reasons.map((r) => REASON[r] ?? r).join(", ")}
        </span>
        {row.hidden ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">
            Hidden
          </span>
        ) : null}
      </div>
      {row.details.length ? (
        <ul className="grid gap-1 text-grey-500">
          {row.details.slice(0, 5).map((d, i) => (
            <li key={i}>“{d}”</li>
          ))}
        </ul>
      ) : null}
      <form action={run} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="board" value={row.id} />
        <Button
          size="sm"
          variant="secondary"
          name="decision"
          value="keep"
          disabled={pending}
        >
          Keep it up
        </Button>
        <Button
          size="sm"
          name="decision"
          value="remove"
          disabled={pending}
          data-testid={`take-down-${row.id}`}
        >
          Take it down
        </Button>
        {state.ok ? <span className="text-green">{state.ok}</span> : null}
        {state.error ? <span className="text-red">{state.error}</span> : null}
      </form>
    </li>
  );
}
