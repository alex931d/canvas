"use client";

import { Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, toast } from "@/components/kit";

/** Members: follow the course as a goal too (its steps, with tests), from the matching track. */
export function TrackGoalButton({
  track,
  title,
}: {
  track: string;
  title: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          source: { kind: "track", track },
          courseId: null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Couldn't make the goal.");
      toast.success("Added to your goals, with a test for each step.");
      if (json.id) router.push(`/goals/${json.id}`);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Button
      variant="secondary"
      onClick={start}
      disabled={busy}
      data-testid="course-track-goal"
    >
      <Flag /> {busy ? "Adding…" : "Track it as a goal, with tests"}
    </Button>
  );
}
