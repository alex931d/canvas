"use client";

import { useState, useTransition } from "react";
import { saveWeeklyEmail } from "@/app/settings/actions";
import { Switch, toast } from "@/components/kit";

/** Emails you can choose: the weekly summary. (Emails about your account, like sign-in codes, always come.) */
export function EmailsSection({ weekly }: { weekly: boolean }) {
  const [on, setOn] = useState(weekly);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-start justify-between gap-6">
      <label htmlFor="weekly-email" className="grid gap-1">
        <span className="font-bold">Weekly summary</span>
        <span className="text-sm leading-relaxed text-grey-500">
          On Sunday evenings after a week you&apos;ve studied: the days you
          studied and your streak, flashcards reviewed, tests, boards, and how
          far you are through your courses.
        </span>
      </label>
      <Switch
        id="weekly-email"
        data-testid="weekly-email"
        checked={on}
        disabled={pending}
        onCheckedChange={(next) => {
          setOn(next);
          start(async () => {
            const r = await saveWeeklyEmail(next);
            if (!r.ok) {
              setOn(!next);
              toast.error(r.error);
            } else
              toast.success(next ? "Weekly summary on" : "Weekly summary off");
          });
        }}
      />
    </div>
  );
}
