"use client";

import { useActionState } from "react";
import { buyCourse, type BuyState } from "@/app/learn/actions";
import { Button } from "@/components/kit";
import { COURSE_PRICE } from "@/lib/learn/types";

/** Buy a course: off to Stripe, $13 once. */
export function BuyButton({
  course,
  className,
}: {
  course: string;
  className?: string;
}) {
  const [state, action, pending] = useActionState<BuyState, FormData>(
    buyCourse,
    {},
  );
  return (
    <form action={action} className={className}>
      <input type="hidden" name="course" value={course} />
      <Button
        type="submit"
        size="lg"
        disabled={pending}
        data-testid="buy-course"
      >
        {pending ? "Opening checkout…" : `Buy for ${COURSE_PRICE}`}
      </Button>
      {state.error ? (
        <p className="mt-2 text-sm text-red" role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
