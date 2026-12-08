import { BookCheck, FilePlus2, GraduationCap, PencilLine, UserPlus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/kit";
import { RelativeTime } from "@/components/workspaces/relative-time";
import type { ActivityItem } from "@/lib/workspaces/insights";

const ICON = {
  edit: PencilLine,
  drawing: FilePlus2,
  joined: UserPlus,
  mastered: GraduationCap,
  test: BookCheck,
} as const;

/** What's happened in the workspace lately: edits, new drawings, people joining, and shared study wins. */
export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (!items.length) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nothing yet this month. Edits, new drawings and people joining show up here.</p>;
  }
  return (
    <ol className="grid" data-testid="workspace-activity">
      {items.map((it, i) => {
        const Icon = ICON[it.kind];
        const body = (
          <>
            <span className="font-bold">{it.who}</span> {it.what}
          </>
        );
        return (
          <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
            {/* The thread down the left, between avatars. */}
            {i < items.length - 1 ? <span aria-hidden className="absolute top-9 bottom-0 left-[15px] w-px bg-border" /> : null}
            <span className="relative">
              <Avatar name={it.who} src={it.avatarUrl} className="size-8 text-xs" />
              <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full border bg-card" aria-hidden>
                <Icon className="size-2.5" />
              </span>
            </span>
            <span className="min-w-0 flex-1 pt-0.5 text-sm">
              {it.href ? (
                <Link href={it.href} className="hover:underline">
                  {body}
                </Link>
              ) : (
                body
              )}
              <span className="block text-xs text-muted-foreground">
                <RelativeTime iso={it.at} />
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
