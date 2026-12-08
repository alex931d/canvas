"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { createCourse, deleteCourse, updateCourse } from "@/app/space-actions";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  Input,
  Label,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  toast,
} from "@/components/kit";
import type { CourseSummary } from "@/lib/space/data";
import {
  COVERS,
  coverUrl,
  ICONS,
  PASTEL_BG,
  PASTELS,
  pastelBg,
  type CourseInput,
} from "@/lib/space/shared";
import { cn } from "@/lib/utils";

/*
 * Courses on the dashboard: subjects that drawings and goals are filed
 * under. A card each (cover, name, what's in it, how far its goals are), a
 * compact list for the side column, and a dialog to make or change one.
 */

const EMPTY: CourseInput = {
  name: "",
  icon: "📘",
  color: "sky",
  cover: "forest",
};

function CourseForm({
  initial,
  id,
  onDone,
}: {
  initial: CourseInput;
  id?: string;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = id
            ? await updateCourse(id, draft)
            : await createCourse(draft);
          if (!r.ok) return void toast.error(r.error);
          toast.success(id ? "Course saved." : `${draft.name} added.`);
          onDone();
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="course-name">Name</Label>
        <Input
          id="course-name"
          autoFocus
          maxLength={60}
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          placeholder="Pre-calculus"
          data-testid="course-name"
        />
      </div>
      <div className="grid gap-2">
        <span className="text-xs font-bold text-grey-500">Icon</span>
        <div
          className="flex flex-wrap gap-1"
          role="radiogroup"
          aria-label="Icon"
        >
          {ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              role="radio"
              aria-checked={draft.icon === icon}
              aria-label={icon}
              onClick={() => setDraft((d) => ({ ...d, icon }))}
              className={cn(
                "grid size-9 place-items-center rounded-lg text-xl outline-none hover:bg-beige-100 focus-visible:ring-2 focus-visible:ring-ring",
                draft.icon === icon && "bg-beige-100 ring-2 ring-grey-900",
              )}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <span className="text-xs font-bold text-grey-500">Colour</span>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label="Colour"
        >
          {PASTELS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={draft.color === p}
              aria-label={p}
              title={p}
              onClick={() => setDraft((d) => ({ ...d, color: p }))}
              className={cn(
                "size-8 rounded-full border border-black/10 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                PASTEL_BG[p],
                draft.color === p &&
                  "ring-2 ring-grey-900 ring-offset-2 ring-offset-white",
              )}
            />
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <span className="text-xs font-bold text-grey-500">Cover</span>
        <div
          className="grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Cover"
        >
          {COVERS.map((c) => (
            <button
              key={c.name}
              type="button"
              role="radio"
              aria-checked={draft.cover === c.name}
              aria-label={c.label}
              onClick={() => setDraft((d) => ({ ...d, cover: c.name }))}
              className={cn(
                "overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring",
                draft.cover === c.name
                  ? "ring-2 ring-grey-900"
                  : "opacity-75 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny previews */}
              <img
                src={coverUrl(c.name, true)}
                alt=""
                className="pixelated block h-10 w-full object-cover"
              />
            </button>
          ))}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={pending || !draft.name.trim()}
          data-testid="course-save"
        >
          {pending ? "Saving…" : id ? "Save" : "Add course"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A button that opens the new-course dialog. */
export function NewCourseButton({
  className,
  label = "New course",
  variant = "ghost",
}: {
  className?: string;
  label?: string;
  variant?: "ghost" | "secondary";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant={variant}
        className={className}
        onClick={() => setOpen(true)}
        data-testid="new-course"
      >
        <Plus /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="New course"
          description="A subject to file your drawings, goals and tests under."
          size="md"
        >
          {open ? (
            <CourseForm initial={EMPTY} onDone={() => setOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CourseMenu({ course }: { course: CourseSummary }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <Menu>
        <MenuTrigger
          className="grid size-8 place-items-center rounded-lg bg-white/85 text-grey-900 outline-none backdrop-blur hover:bg-white focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${course.name}: more`}
        >
          <MoreHorizontal className="size-4" />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit
          </MenuItem>
          <MenuItem tone="danger" onSelect={() => setDeleting(true)}>
            <Trash2 /> Delete
          </MenuItem>
        </MenuContent>
      </Menu>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent title={`Edit ${course.name}`} size="md">
          {editing ? (
            <CourseForm
              id={course.id}
              initial={{
                name: course.name,
                icon: course.icon,
                color: course.color as CourseInput["color"],
                cover: course.cover as CourseInput["cover"],
              }}
              onDone={() => setEditing(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${course.name}?`}
        description="Its drawings and goals stay: they just won't be filed under it any more."
        confirmLabel="Delete course"
        onConfirm={async () => {
          const r = await deleteCourse(course.id);
          if (!r.ok) toast.error(r.error);
          setDeleting(false);
        }}
      />
    </>
  );
}

/** A course: its cover inset at the top, its name in the serif, and its counts in monospace. Picking it shows only its notes. */
export function CourseCard({ course, active = false }: { course: CourseSummary; active?: boolean }) {
  const share = course.steps ? course.mastered / course.steps : 0;
  return (
    <li
      className={cn("group box relative overflow-hidden transition-colors hover:border-grey-300", active && "border-grey-900 hover:border-grey-900")}
      data-testid="course-card"
    >
      <Link
        href={active ? "/#notes" : `/?course=${course.id}#notes`}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        aria-current={active ? "true" : undefined}
      >
        <div className="p-2 pb-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art cover */}
          <img src={coverUrl(course.cover, true)} alt="" className="pixelated block h-28 w-full rounded-lg object-cover dark:brightness-[0.82]" />
        </div>
        <div className="grid gap-3 p-4 pt-3.5">
          <p className="headline flex items-center gap-2 text-[24px] leading-tight">
            <span className="truncate">{course.name}</span>
            <span aria-hidden className="text-lg">
              {course.icon}
            </span>
          </p>
          <dl className="grid gap-1 font-mono text-[11px] text-grey-500">
            <div className="flex justify-between">
              <dt>Notes</dt>
              <dd className="text-grey-900 tabular-nums">{course.drawings}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Goals</dt>
              <dd className="text-grey-900 tabular-nums">{course.goals}</dd>
            </div>
          </dl>
          <div
            className="flex items-center gap-3"
            role="meter"
            aria-label={`${course.name}: steps mastered`}
            aria-valuenow={Math.round(share * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-grey-100">
              <span className="block h-full rounded-full bg-green" style={{ width: `${Math.max(share * 100, share ? 6 : 0)}%` }} />
            </span>
            <span className="font-mono text-[11px] text-grey-500 tabular-nums">{Math.round(share * 100)}%</span>
          </div>
        </div>
      </Link>
      <div className="absolute top-3.5 right-3.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        <CourseMenu course={course} />
      </div>
    </li>
  );
}

/** The side column's list: one pastel row per course. */
export function CourseList({
  courses,
  active,
}: {
  courses: CourseSummary[];
  active: string | null;
}) {
  return (
    <ul className="grid gap-1" data-testid="course-list">
      {courses.map((c) => (
        <li key={c.id}>
          <Link
            href={active === c.id ? "/#notes" : `/?course=${c.id}#notes`}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-1.5 font-mono text-sm outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring",
              pastelBg(c.color),
              active === c.id && "ring-2 ring-grey-900",
            )}
            aria-current={active === c.id ? "true" : undefined}
          >
            <span aria-hidden>{c.icon}</span>
            <span className="truncate underline decoration-grey-900/25 underline-offset-4">
              {c.name.toLowerCase()}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
