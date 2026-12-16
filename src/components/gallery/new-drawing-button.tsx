"use client";

import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { createDrawing } from "@/app/actions";
import { Button } from "@/components/kit";
import type { TemplateId } from "@/lib/canvas/templates";
import { TemplatePicker } from "./template-picker";

/**
 * Without a label: "New Drawing", just "New" on the narrowest phones (read
 * out in full). In a workspace with `workspaceId`. Opens the template picker;
 * the board is made with the template chosen.
 */
export function NewDrawingButton({
  label,
  workspaceId,
  courseId,
}: {
  label?: string;
  workspaceId?: string;
  courseId?: string | null;
}) {
  const form = useRef<HTMLFormElement>(null);
  const template = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<TemplateId | null>(null);
  return (
    <form ref={form} action={createDrawing}>
      {workspaceId ? (
        <input type="hidden" name="workspace" value={workspaceId} />
      ) : null}
      {courseId ? <input type="hidden" name="course" value={courseId} /> : null}
      <input
        ref={template}
        type="hidden"
        name="template"
        defaultValue="blank"
      />
      <Button
        type="button"
        size="xl"
        loading={!!busy}
        className="shrink-0 px-5"
        onClick={() => setOpen(true)}
        data-testid="new-drawing"
      >
        {busy ? null : <Plus />}
        {busy
          ? "Opening…"
          : (label ?? (
              // One flex item, so the button's gap doesn't add a second space.
              <span>
                New<span className="max-[399px]:sr-only"> Drawing</span>
              </span>
            ))}
      </Button>
      <TemplatePicker
        open={open}
        onOpenChange={(o) => !busy && setOpen(o)}
        busy={busy}
        onPick={(id) => {
          setBusy(id);
          template.current!.value = id;
          form.current!.requestSubmit();
        }}
      />
    </form>
  );
}
