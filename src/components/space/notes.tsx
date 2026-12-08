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
          "absolute top-4 right-4 flex max-w-[60%] items-center gap-1 rounded-full border border-black/10 px-2.5 py-1 font-mono text-[11px] text-[#18181b] outline-none focus-visible:ring-2 focus-visible:ring-ring",
          current
            ? "bg-white/90 backdrop-blur"
            : "bg-white/90 opacity-100 backdrop-blur sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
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
        <nav aria-label="Filter by course" className="-mt-1 mb-6 flex flex-wrap gap-x-6 gap-y-2 border-b" data-testid="notes-filter">
          <Link
            href="/#notes"
            scroll={false}
            className={cn(
              "-mb-px border-b pb-2.5 font-mono text-xs tracking-[0.12em] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !active ? "border-grey-900 text-grey-900" : "border-transparent text-grey-500 hover:text-grey-900",
            )}
            aria-current={!active ? "true" : undefined}
          >
            All ({notes.length})
          </Link>
          {courses.map((c) => (
            <Link
              key={c.id}
              href={`/?course=${c.id}#notes`}
              scroll={false}
              className={cn(
                "-mb-px border-b pb-2.5 font-mono text-xs tracking-[0.12em] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active === c.id ? "border-grey-900 text-grey-900" : "border-transparent text-grey-500 hover:text-grey-900",
              )}
              aria-current={active === c.id ? "true" : undefined}
              data-testid="course-list-item"
            >
              {c.name}
            </Link>
          ))}
        </nav>
      ) : null}
      {shown.length ? (
        <ul
          className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3"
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
        <p className="box px-5 py-10 text-center font-serif text-lg text-grey-500 italic">
          {active
            ? "No notes in this course yet. Start one with New drawing, or file a drawing here from its course chip."
            : "No drawings yet. Start one with New drawing."}
        </p>
      )}
    </>
  );
}
