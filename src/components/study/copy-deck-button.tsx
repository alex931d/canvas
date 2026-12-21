"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { copySharedDeck } from "@/app/study/actions";
import { Button, toast } from "@/components/kit";

export function CopyDeckButton({ shareId }: { shareId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await copySharedDeck(shareId).catch(() => ({ ok: false as const, error: "Couldn't reach the server." }));
          if (!res.ok) return void toast.error(res.error);
          toast.success(
            res.added ? `Added ${res.added} ${res.added === 1 ? "card" : "cards"} to your Study tab.` : "You already have all of these.",
          );
          router.push(`/study?deck=${encodeURIComponent(res.deck)}`);
        })
      }
      data-testid="copy-deck"
    >
      <Copy /> Copy to my Study tab
    </Button>
  );
}
