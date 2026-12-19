"use client";

import { useState } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { Button, Dialog, DialogContent, Input, toast } from "@/components/kit";

/**
 * "Embed": the code to show a published board in another page, and the
 * link to paste into Notion (/embed/<id>, see src/lib/boards/embed.ts).
 */
export function EmbedButton({ id, title, size = "md" }: { id: string; title: string; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const origin = typeof location === "undefined" ? "" : location.origin;
  const link = `${origin}/embed/${id}`;
  const safeTitle = title.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const code = `<iframe src="${link}" width="800" height="500" style="border:0;border-radius:12px" title="${safeTitle}" loading="lazy" allowfullscreen></iframe>`;
  const copy = async (what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? code : link);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      toast.error("Couldn't copy it. Select it and copy it yourself.");
    }
  };
  return (
    <>
      <Button variant="secondary" size={size === "sm" ? "sm" : undefined} onClick={() => setOpen(true)} data-testid="board-embed">
        <Code2 /> Embed
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Embed this board" description="Show it in another page. People can look around it and open it on Studiables.">
          <div className="grid gap-5" data-testid="embed-dialog">
            <div className="grid gap-2">
              <p className="text-sm font-semibold">In Notion, Google Sites or a learning platform</p>
              <p className="text-sm text-grey-500">Paste this link and choose Embed.</p>
              <div className="flex gap-2">
                <Input
                  readOnly
                  value={link}
                  fieldSize="sm"
                  className="min-w-0 flex-1 font-mono text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Embed link"
                  data-testid="embed-link-input"
                />
                <Button size="sm" variant="secondary" onClick={() => void copy("link")}>
                  {copied === "link" ? <Check /> : <Copy />} {copied === "link" ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
            <div className="grid gap-2">
              <p className="text-sm font-semibold">In a web page or blog</p>
              <textarea
                readOnly
                value={code}
                rows={4}
                className="w-full resize-none rounded-md border bg-background p-2 font-mono text-xs"
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Embed code"
                data-testid="embed-code"
              />
              <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => void copy("code")}>
                {copied === "code" ? <Check /> : <Copy />} {copied === "code" ? "Copied" : "Copy code"}
              </Button>
            </div>
            <p className="text-xs text-grey-500">The embed shows the board as it was when you last published it.</p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
