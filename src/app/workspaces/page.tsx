import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderUserSlot } from "@/components/header-user-slot";
import { Avatar, Skeleton } from "@/components/kit";
import { InvitationList } from "@/components/workspaces/invitation-list";
import { NewWorkspaceForm } from "@/components/workspaces/new-workspace-form";
import { HeaderUser, WorkspacesSidebar } from "@/components/workspaces/workspace-nav";
import { invitationsForMe, listWorkspaces } from "@/lib/workspaces/data";
import { workspaceCardStats } from "@/lib/workspaces/insights";
import { RelativeTime } from "@/components/workspaces/relative-time";
import { WORKSPACE_ROLE_LABELS } from "@/lib/workspaces/roles";

export const metadata: Metadata = { title: "Workspaces" };

/** Your team workspaces (with how busy each has been), invitations to others, and making a new one. */
export default function WorkspacesPage() {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <WorkspacesSidebar />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-10 md:py-8">
        <div className="mx-auto w-full max-w-[1140px]">
          <header className="mb-8 flex items-center justify-between gap-4">
            <h1 className="headline text-[40px] leading-[1.05] sm:text-[48px]">Workspaces</h1>
            <Suspense fallback={<HeaderUserSlot />}>
              <HeaderUser />
            </Suspense>
          </header>
          <Suspense
            fallback={
              <div className="grid gap-6">
                <Skeleton className="h-36 rounded-xl bg-card" />
                <Skeleton className="h-64 rounded-xl bg-card" />
              </div>
            }
          >
            <WorkspacesContent />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

/** A steady colour per workspace, from its id. */
const TILE = ["#277c78", "#3f6fc4", "#7c5cc4", "#c94736", "#d27a2c", "#b8962e", "#c4508a", "#2a9d9a"];
const tileOf = (id: string) => TILE[parseInt(id.replace(/-/g, "").slice(0, 6), 16) % TILE.length];

/** Two weeks of edits as small bars, today on the right. */
function EditBars({ daily }: { daily: number[] }) {
  const max = Math.max(1, ...daily);
  return (
    <svg viewBox={`0 0 ${daily.length * 7} 28`} className="h-7 w-full max-w-[112px]" aria-hidden>
      {daily.map((v, i) => {
        const h = v ? Math.max(3, (v / max) * 28) : 2;
        return <rect key={i} x={i * 7} y={28 - h} width={5} height={h} rx={1.5} fill={v ? "var(--color-green)" : "var(--border)"} />;
      })}
    </svg>
  );
}

async function WorkspacesContent() {
  const [list, invitations] = await Promise.all([listWorkspaces(), invitationsForMe()]);
  const stats = await workspaceCardStats(list.map((w) => w.id));
  const edits = [...stats.values()].reduce((t, s) => t + s.daily.reduce((a, b) => a + b, 0), 0);
  const drawingsTotal = list.reduce((t, w) => t + w.drawings, 0);
  return (
    <div className="grid gap-6">
      {invitations.length ? (
        <section aria-labelledby="invitations-title" className="rounded-xl bg-green/10 p-5 md:p-8">
          <h2 id="invitations-title" className="mb-4 text-xl font-bold">
            {invitations.length === 1 ? "You're invited to a workspace" : `You're invited to ${invitations.length} workspaces`}
          </h2>
          <InvitationList invitations={invitations} />
        </section>
      ) : null}

      {list.length ? (
        <>
          <dl className="grid grid-cols-3 gap-3" data-testid="workspaces-summary">
            {[
              { label: "Workspaces", value: list.length },
              { label: "Shared drawings", value: drawingsTotal },
              { label: "Edits, last 2 weeks", value: edits },
            ].map((s) => (
              <div key={s.label} className="box px-4 py-3">
                <dt className="eyebrow">{s.label}</dt>
                <dd className="headline mt-1 text-[28px] leading-tight">{s.value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="workspaces-title">
            <h2 id="workspaces-title" className="box-title mb-4">
              Your workspaces
            </h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="workspace-list">
              {list.map((w) => {
                const st = stats.get(w.id)!;
                const recent = st.daily.reduce((a, b) => a + b, 0);
                return (
                  <li key={w.id}>
                    <Link
                      href={`/workspaces/${w.id}`}
                      className="box flex h-full flex-col gap-4 p-5 outline-none transition-colors hover:border-grey-900/40 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className="grid size-11 shrink-0 place-items-center rounded-xl font-serif text-xl text-[#fff]"
                          style={{ background: tileOf(w.id) }}
                          aria-hidden
                        >
                          {w.name.trim().charAt(0).toUpperCase() || "W"}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-lg font-bold">{w.name}</span>
                          <span className="eyebrow block">{WORKSPACE_ROLE_LABELS[w.role]}</span>
                        </span>
                      </span>
                      <span className="flex items-end justify-between gap-3">
                        <span className="grid gap-1 text-sm text-muted-foreground">
                          <span>
                            {w.drawings} {w.drawings === 1 ? "drawing" : "drawings"}, {w.members} {w.members === 1 ? "person" : "people"}
                          </span>
                          <span>
                            {recent ? `${recent} ${recent === 1 ? "edit" : "edits"} in 2 weeks` : "Quiet for 2 weeks"}
                          </span>
                        </span>
                        <EditBars daily={st.daily} />
                      </span>
                      <span className="mt-auto flex items-center justify-between gap-3 border-t pt-3">
                        <span className="flex -space-x-2">
                          {st.people.map((p) => (
                            <Avatar key={p.userId} name={p.name} src={p.avatarUrl} className="size-7 text-[10px] ring-2 ring-card" />
                          ))}
                          {w.members > st.people.length ? (
                            <span className="grid size-7 place-items-center rounded-full bg-muted text-[10px] font-bold ring-2 ring-card">
                              +{w.members - st.people.length}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {st.lastActive ? (
                            <>
                              Active <RelativeTime iso={st.lastActive} />
                            </>
                          ) : (
                            "No drawings yet"
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : (
        <section className="box px-6 py-12 text-center">
          <h2 className="headline text-[26px] leading-tight">No workspaces yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Make one for a class, a study group or a team. Invite people once, and everyone in it can open its drawings
            and work on them together, live.
          </p>
        </section>
      )}

      <section className="box p-5 md:p-8">
        <NewWorkspaceForm />
      </section>
    </div>
  );
}
