"use client";

import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { makeApiToken, removeApiToken } from "@/app/settings/api-token-actions";
import { Button, ConfirmDialog, Input, Label, toast } from "@/components/kit";
import type { ApiTokenSummary } from "@/lib/api/tokens";

/**
 * Settings › API and AI assistant: personal API tokens, and how to connect AI assistant
 * with the MCP server on the repository's `mcp` branch. A new token is shown
 * once, already filled into the setup lines for coding assistants and desktop assistants.
 */

const MCP_PACKAGE = "github:alex931d/canvas#mcp";
const MCP_PAGE = "https://github.com/alex931d/canvas/tree/mcp";

function assistantCode(token: string, origin: string) {
  // coding assistants's options come before the name, and the name can't directly follow --env.
  return `assistant mcp add --env STUDIABLES_TOKEN=${token} --env STUDIABLES_URL=${origin} --scope user studiables -- npx -y ${MCP_PACKAGE}`;
}

function assistantDesktop(token: string, origin: string) {
  return JSON.stringify(
    { mcpServers: { studiables: { command: "npx", args: ["-y", MCP_PACKAGE], env: { STUDIABLES_TOKEN: token, STUDIABLES_URL: origin } } } },
    null,
    2,
  );
}

function CopyBlock({ label, text, testId }: { label: string; text: string; testId?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
    }
  };
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold">{label}</span>
        <Button variant="ghost" size="sm" onClick={copy} aria-label={`Copy: ${label}`}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre
        data-testid={testId}
        className="overflow-x-auto ink-island border border-white/10 rounded-lg bg-grey-900 px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre text-white"
      >
        {text}
      </pre>
    </div>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function ApiTokensSection({ initial, origin }: { initial: ApiTokenSummary[]; origin: string }) {
  const [tokens, setTokens] = useState(initial);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<{ token: string; name: string } | null>(null);
  const [revoking, setRevoking] = useState<ApiTokenSummary | null>(null);
  const [busy, startBusy] = useTransition();

  const make = (e: React.FormEvent) => {
    e.preventDefault();
    startBusy(async () => {
      const result = await makeApiToken(name);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setTokens(result.tokens);
      setFresh({ token: result.token!, name: name.trim() });
      setName("");
    });
  };

  const revoke = () => {
    const target = revoking;
    if (!target) return;
    startBusy(async () => {
      const result = await removeApiToken(target.id);
      setRevoking(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setTokens(result.tokens);
      if (fresh && result.tokens.length < tokens.length) setFresh(null);
      toast.success(`“${target.name}” revoked. Anything using it stops working now.`);
    });
  };

  return (
    <div className="grid gap-7">
      <p className="max-w-[44rem] leading-relaxed text-grey-500">
        Let AI assistant draw on your canvas: equations, graphs, notes, diagrams and to-do boards appear in your drawings as
        it writes them. Make a token, then add the{" "}
        <a href={MCP_PAGE} className="font-bold text-grey-900 underline underline-offset-2" target="_blank" rel="noreferrer">
          Studiables MCP server
        </a>{" "}
        to desktop assistants or coding assistants. A token can change any drawing you can edit, so keep it private.{" "}
        <Link href="/assistant" className="font-semibold text-green underline underline-offset-4 hover:text-grey-900">
          How to set it up
        </Link>
      </p>

      <form onSubmit={make} className="grid max-w-[36rem] gap-2">
        <Label htmlFor="api-token-name">Token name</Label>
        <div className="flex flex-col gap-2 @md:flex-row">
          <Input
            id="api-token-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="desktop assistants"
            maxLength={60}
            required
          />
          <Button type="submit" size="lg" loading={busy && !revoking} className="shrink-0">
            {busy && !revoking ? null : <KeyRound />} Make token
          </Button>
        </div>
      </form>

      {fresh ? (
        <div data-testid="new-api-token" className="grid gap-5 rounded-xl bg-beige-100 p-5 ring-1 ring-grey-900/10 md:p-6">
          <div className="grid gap-1">
            <p className="font-bold">“{fresh.name}” is ready. Copy it now: it won&apos;t be shown again.</p>
            <p className="text-sm text-grey-500">Then paste one of the setups below.</p>
          </div>
          <CopyBlock label="Your token" text={fresh.token} testId="api-token-value" />
          <CopyBlock label="coding assistants: run this in a terminal" text={assistantCode(fresh.token, origin)} testId="api-token-assistant-code" />
          <CopyBlock
            label="desktop assistants: add this to mcp.json"
            text={assistantDesktop(fresh.token, origin)}
            testId="api-token-assistant-desktop"
          />
          <CopyBlock
            label="Or the assistant plugin: run these in coding assistants, then paste the token when it asks"
            text={"/plugin marketplace add alex931d/canvas\n/plugin install studiables@studiables"}
            testId="api-token-assistant-plugin"
          />
          <Button variant="secondary" className="justify-self-start" onClick={() => setFresh(null)}>
            Done, I&apos;ve copied it
          </Button>
        </div>
      ) : null}

      {tokens.length ? (
        <ul className="grid max-w-[44rem] divide-y divide-grey-900/10 rounded-xl ring-1 ring-grey-900/10" aria-label="Your API tokens">
          {tokens.map((t) => (
            <li key={t.id} data-api-token={t.prefix} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="grid gap-0.5">
                <span className="font-bold">{t.name}</span>
                <span className="text-sm text-grey-500">
                  <code className="font-mono">{t.prefix}…</code> · made {day(t.createdAt)} ·{" "}
                  {t.lastUsedAt ? `last used ${day(t.lastUsedAt)}` : "not used yet"}
                </span>
              </div>
              <Button variant="ghost" className="text-red hover:text-red" onClick={() => setRevoking(t)}>
                <Trash2 /> Revoke
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-grey-500">No tokens yet.</p>
      )}

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={`Revoke “${revoking?.name ?? ""}”?`}
        description="Anything using this token, like AI assistant, stops being able to draw on your canvas straight away. You can make a new one any time."
        confirmLabel="Revoke token"
        pending={busy && revoking !== null}
        onConfirm={revoke}
      />
    </div>
  );
}

/** For people without a membership: what the section is, and where to get it. */
export function ApiTokensForMembers() {
  return (
    <p className="max-w-[44rem] leading-relaxed text-grey-500">
      Let AI assistant draw on the drawings in your account with an API token and the Studiables MCP server. Drawings in your
      account, and so the API, come with the membership.{" "}
      <Link href="/pricing" className="font-bold text-grey-900 underline underline-offset-2">
        See the membership
      </Link>
    </p>
  );
}
