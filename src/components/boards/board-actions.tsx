"use client";

import { Check, Copy, Flag, Link2, LoaderCircle } from "lucide-react";
import { EmbedButton } from "./embed-button";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Textarea,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import { BrowserLibrary } from "@/lib/local-store/library";
import type { DrawingData } from "@/lib/canvas/schema";

const REASONS = [
  ["spam", "Spam or ads"],
  ["copied", "Copied from someone else"],
  ["rude", "Rude or hateful"],
  ["personal", "Someone's private details"],
  ["other", "Something else"],
] as const;

/** Copy it into your own boards, copy its link, or report it. */
export function BoardActions({
  id,
  title,
  member,
  mine,
}: {
  id: string;
  title: string;
  member: boolean;
  mine: boolean;
}) {
  const router = useRouter();
  const [copying, setCopying] = useState(false);
  const [linked, setLinked] = useState(false);
  const [reporting, setReporting] = useState(false);

  const copyBoard = async () => {
    setCopying(true);
    try {
      if (member) {
        const res = await fetch(`/api/public/boards/${id}/copy`, {
          method: "POST",
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          router.push(`/drawings/${json.id}`);
          return;
        }
        if (res.status !== 402)
          throw new Error(json.error ?? "Couldn't copy it.");
      }
      // The free plan: a copy kept in this browser (pictures stay on the public page).
      const res = await fetch(`/api/public/boards/${id}/copy`);
      const json = (await res.json()) as { title: string; data: DrawingData };
      const media = new Set(["image", "gif", "video", "voice"]);
      const data = {
        ...json.data,
        elements: json.data.elements.filter((e) => !media.has(e.type)),
      };
      const drawing = await BrowserLibrary.shared.create({
        title: json.title,
        data,
      });
      if (data.elements.length < json.data.elements.length)
        toast.info(
          "Pictures, videos and voice notes stay on the public page: the membership copies them too.",
        );
      router.push(`/local/${drawing.id}`);
    } catch (e) {
      setCopying(false);
      toast.error(e instanceof Error ? e.message : "Couldn't copy it.");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        onClick={() => void copyBoard()}
        disabled={copying}
        data-testid="board-copy"
      >
        {copying ? <LoaderCircle className="animate-spin" /> : <Copy />} Copy to
        my boards
      </Button>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.href.split("?")[0]);
            setLinked(true);
            setTimeout(() => setLinked(false), 1800);
          } catch {
            toast.error(
              "Couldn't copy the link. Copy it from the address bar.",
            );
          }
        }}
        data-testid="board-link"
      >
        {linked ? <Check /> : <Link2 />} {linked ? "Link copied" : "Copy link"}
      </Button>
      <EmbedButton id={id} title={title} />
      {mine ? null : (
        <Button
          variant="ghost"
          onClick={() => setReporting(true)}
          data-testid="board-report"
        >
          <Flag /> Report
        </Button>
      )}
      <ReportDialog
        id={id}
        open={reporting}
        onClose={() => setReporting(false)}
      />
    </div>
  );
}

function ReportDialog({
  id,
  open,
  onClose,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/public/boards/${id}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error ?? "Couldn't send the report.");
        return;
      }
      toast.success("Thanks. We'll look at it.");
      onClose();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="md"
        title="Report this board"
        description="Tell us what's wrong. Boards reported by several people are hidden until we've looked."
      >
        <div className="grid gap-4" data-testid="report-dialog">
          <ToggleGroup
            value={reason}
            onValueChange={setReason}
            aria-label="What's wrong"
            className="flex flex-wrap"
          >
            {REASONS.map(([value, label]) => (
              <ToggleGroupItem
                key={value}
                value={value}
                data-testid={`report-${value}`}
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={1000}
            placeholder="Anything that helps (optional)"
            aria-label="Details"
          />
        </div>
        <DialogFooter>
          <Button variant="light" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void send()}
            disabled={!reason || busy}
            data-testid="report-send"
          >
            Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
