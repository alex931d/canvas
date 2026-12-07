"use client";

import { FolderInput, Users } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { setDrawingCourse } from "@/app/space-actions";
import { DrawingCard } from "@/components/gallery/drawing-card";
import { DrawingMenu } from "@/components/gallery/drawing-menu";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  toast,
} from "@/components/kit";
import { LocalTime } from "@/components/local-time";
import type { CourseSummary } from "@/lib/space/data";
import { pastelBg } from "@/lib/space/shared";
import { cn } from "@/lib/utils";

/*
 * Notes: your drawings on the dashboard, filtered by course (?course=),
 * each with a chip to file it under a course.
 */

type Note = {
  id: string;
  title: string;
  thumbnail: string | null;
  updatedAt: string;
  courseId: string | null;
  workspace: string | null;
  workspaceId: string | null;
  members: number;
  linkShared: boolean;
};

function FileUnder({
  note,
  courses,
}: {
  note: Note;
  courses: CourseSummary[];
}) {
  const [pending, start] = useTransition();
  const current = courses.find((c) => c.id === note.courseId);
  const move = (courseId: string | null) =>
    start(async () => {
      const r = await setDrawingCourse(note.id, courseId);
      if (!r.ok) toast.error(r.error);
    });
  return (
    <Menu>
      <MenuTrigger
        className={cn(
          "absolute top-2 right-2 flex max-w-[60%] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-grey-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
          current
            ? pastelBg(current.color)
            : "bg-white/90 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
          pending && "opacity-60",
        )}
        aria-label={
          current
            ? `${note.title}: in ${current.name}. Change course`
            : `File ${note.title} under a course`
        }
        data-testid="note-course"
      >
        {current ? (
          <>
            <span aria-hidden>{current.icon}</span>
            <span className="truncate">{current.name}</span>
          </>
        ) : (
          <>
            <FolderInput className="size-3.5" aria-hidden /> Course
          </>
        )}
      </MenuTrigger>
      <MenuContent align="end">
        <MenuLabel>File under</MenuLabel>
        {courses.map((c) => (
          <MenuItem
            key={c.id}
            onSelect={() => move(c.id)}
            aria-checked={c.id === note.courseId}
            role="menuitemradio"
          >
            <span aria-hidden>{c.icon}</span> {c.name}
          </MenuItem>
        ))}
        {current ? (
          <>
            <MenuSeparator />
            <MenuItem onSelect={() => move(null)}>No course</MenuItem>
          </>
        ) : null}
      </MenuContent>
    </Menu>
  );
}

export function NotesGallery({
  notes,
  courses,
  active,
  workspaces = [],
}: {
  notes: Note[];
  courses: CourseSummary[];
  active: string | null;
  /** Workspaces a drawing can be moved into. */
  workspaces?: { id: string; name: string }[];
}) {
  const shown = active ? notes.filter((n) => n.courseId === active) : notes;
  return (
    <>
      {courses.length ? (
        <nav
          aria-label="Filter by course"
          className="mb-5 flex flex-wrap gap-1.5"
          data-testid="notes-filter"
        >
          <Link
            href="/#notes"
            scroll={false}
            className={cn(
              "rounded-full px-3 py-1 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !active
                ? "bg-grey-900 text-white"
                : "bg-grey-100 hover:bg-grey-300/50",
            )}
            aria-current={!active ? "true" : undefined}
          >
            all ({notes.length})
          </Link>
          {courses.map((c) => (
            <Link
              key={c.id}
              href={`/?course=${c.id}#notes`}
              scroll={false}
              className={cn(
                "rounded-full px-3 py-1 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active === c.id
                  ? "bg-grey-900 text-white"
                  : cn(pastelBg(c.color), "hover:brightness-95"),
              )}
              aria-current={active === c.id ? "true" : undefined}
            >
              {c.icon} {c.name.toLowerCase()}
            </Link>
          ))}
        </nav>
      ) : null}
      {shown.length ? (
        <ul
          className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 xl:grid-cols-3"
          data-testid="notes"
        >
          {shown.map((d, i) => (
            <div key={d.id} className="contents">
              <DrawingCard
                index={i}
                id={d.id}
                title={d.title}
                thumbnail={d.thumbnail}
                accent={d.courseId ? "bg-green" : "bg-grey-300"}
                detail={
                  <>
                    Edited <LocalTime iso={d.updatedAt} />
                    {d.workspace ? ` · ${d.workspace}` : ""}
                  </>
                }
                chip={
                  d.members > 0 || d.linkShared ? (
                    <>
                      <Users className="size-3.5" />
                      {d.members > 0 ? `${d.members} ${d.members === 1 ? "person" : "people"}` : "Link on"}
                    </>
                  ) : null
                }
                menu={
                  <>
                    {courses.length ? (
                      <FileUnder note={d} courses={courses} />
                    ) : null}
                    <DrawingMenu
                      id={d.id}
                      title={d.title}
                      kind="own"
                      move={{
                        current: d.workspaceId ? { id: d.workspaceId, name: d.workspace ?? "Workspace" } : null,
                        to: workspaces,
                        canTakeOut: true,
                      }}
                    />
                  </>
                }
              />
            </div>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-beige-100/70 px-5 py-8 text-center text-sm text-grey-500 dark:bg-white">
          {active
            ? "No notes in this course yet. Start one with New drawing, or file a drawing here from its course chip."
            : "No drawings yet. Start one with New drawing."}
        </p>
      )}
    </>
  );
}
