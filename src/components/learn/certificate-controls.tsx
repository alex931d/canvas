"use client";

import { Check, Copy, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Switch, toast } from "@/components/kit";

/**
 * The owner's view of their certificate: share it by link (or stop), copy
 * the link, change the name printed on it, and print it.
 */
export function CertificateControls({
  id,
  name,
  shared,
  link,
}: {
  id: string;
  name: string;
  shared: boolean;
  link: string;
}) {
  const router = useRouter();
  const [isShared, setShared] = useState(shared);
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const save = async (change: { shared?: boolean; name?: string }) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/learn/certificates/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error ?? "Couldn't save that.");
        return false;
      }
      setShared(json.shared);
      setDraft(json.name);
      router.refresh();
      return true;
    } catch {
      toast.error("Couldn't reach the server.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  return (
    <section
      aria-label="Your certificate"
      className="certificate-extra box mx-auto grid w-full max-w-[860px] gap-4 px-5 py-5"
      data-testid="certificate-controls"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Switch
          checked={isShared}
          disabled={busy}
          onCheckedChange={(on) => void save({ shared: on })}
          aria-label="Anyone with the link can see it"
          data-testid="certificate-share"
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold" data-testid="certificate-share-state">
            {isShared
              ? "Anyone with the link can see it"
              : "Only you can see this"}
          </p>
          <p className="text-sm text-grey-500">
            {isShared
              ? "Put it on your CV, LinkedIn or a class page. Turn this off to hide it again."
              : "Turn this on to share it by link. Your progress stays private either way."}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.print()}
          data-testid="certificate-print"
        >
          <Printer /> Print or save as PDF
        </Button>
      </div>

      {isShared ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            readOnly
            value={link}
            fieldSize="sm"
            className="min-w-0 flex-1 font-mono text-sm"
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link"
            data-testid="certificate-url"
          />
          <Button
            size="sm"
            onClick={() => void copy()}
            data-testid="certificate-copy"
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
      ) : null}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim() && draft.trim() !== name)
            void save({ name: draft }).then(
              (ok) => ok && toast.success("Name changed."),
            );
        }}
      >
        <label htmlFor="certificate-name" className="text-sm font-semibold">
          Name on it
        </label>
        <Input
          id="certificate-name"
          value={draft}
          maxLength={80}
          onChange={(e) => setDraft(e.target.value)}
          fieldSize="sm"
          className="min-w-0 flex-1"
          data-testid="certificate-name-input"
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={busy || !draft.trim() || draft.trim() === name}
          data-testid="certificate-name-save"
        >
          Save
        </Button>
      </form>
    </section>
  );
}
