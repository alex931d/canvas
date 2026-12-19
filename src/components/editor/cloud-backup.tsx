"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloudUpload, ExternalLink, LoaderCircle, Unplug } from "lucide-react";
import { Button, Dialog, DialogContent, Switch, toast } from "@/components/kit";

/**
 * Backing a board up to Google Drive or OneDrive (/api/drawings/[id]/cloud-backup):
 * connect a service, back up now, or keep it backed up by itself while the
 * board is open. Each backup is the board as a PDF (to read anywhere) and as
 * a .canvas.json (to load back from the Export menu), replacing the last.
 */

type Provider = { id: "google-drive" | "onedrive"; name: string; enabled: boolean; connected: boolean; account: string | null };
export type BackupStatus = {
  provider: Provider["id"];
  accountName: string;
  auto: boolean;
  backedUpAt: string | null;
  version: number | null;
  webUrl: string | null;
  error: string | null;
};

/** How often a board that backs up by itself is looked at, and the least time between its backups. */
const CHECK_MS = 60_000;
const AUTO_EVERY_MS = 5 * 60_000;

async function body<T>(res: Response): Promise<T> {
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j?.error ?? `Failed (${res.status})`), { reconnect: !!j?.reconnect });
  return j as T;
}

/**
 * The board's backups, and backing up: by hand, and by itself every few
 * minutes while the board is open and has changed (`version` moves on).
 */
export function useCloudBackup(
  drawingId: string,
  enabled: boolean,
  /** The board's saved version, or null while changes are still on their way to the server. */
  version: number | null,
  makeFiles: () => Promise<{ pdf: Blob | null; json: Blob }>,
) {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [backups, setBackups] = useState<BackupStatus[]>([]);
  const [busy, setBusy] = useState<Provider["id"] | null>(null);
  const files = useRef(makeFiles);
  const versionRef = useRef(version);
  useEffect(() => {
    files.current = makeFiles;
    versionRef.current = version;
  });
  const lastAuto = useRef(0);

  const load = useCallback(
    () =>
      Promise.all([
        fetch("/api/cloud").then((r) => body<{ providers: Provider[] }>(r)),
        fetch(`/api/drawings/${drawingId}/cloud-backup`).then((r) => body<{ backups: BackupStatus[] }>(r)),
      ]).catch(() => [null, null] as const),
    [drawingId],
  );
  const reload = useCallback(async () => {
    if (!enabled) return;
    const [p, b] = await load();
    if (p) setProviders(p.providers);
    if (b) setBackups(b.backups);
  }, [enabled, load]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void load().then(([p, b]) => {
      if (!live) return;
      if (p) setProviders(p.providers);
      if (b) setBackups(b.backups);
    });
    return () => {
      live = false;
    };
  }, [enabled, load]);

  const backUp = useCallback(
    async (provider: Provider["id"], quiet = false) => {
      setBusy(provider);
      try {
        const { pdf, json } = await files.current();
        const form = new FormData();
        form.set("provider", provider);
        if (pdf) form.set("pdf", new File([pdf], "board.pdf", { type: "application/pdf" }));
        form.set("json", new File([json], "board.canvas.json", { type: "application/json" }));
        const r = await body<{ backup: BackupStatus }>(
          await fetch(`/api/drawings/${drawingId}/cloud-backup`, { method: "POST", body: form }),
        );
        setBackups((bs) => [...bs.filter((b) => b.provider !== provider), r.backup]);
        if (!quiet) toast.success("Backed up.", { id: "cloud-backup" });
        return true;
      } catch (err) {
        // A quiet (automatic) backup that fails shows on the panel and in the menu, not as a pop-up each time.
        if (!quiet) toast.error((err as Error).message, { id: "cloud-backup" });
        void reload();
        return false;
      } finally {
        setBusy(null);
      }
    },
    [drawingId, reload],
  );

  const setAuto = useCallback(
    async (provider: Provider["id"], auto: boolean) => {
      try {
        const r = await body<{ backups: BackupStatus[] }>(
          await fetch(`/api/drawings/${drawingId}/cloud-backup`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ provider, auto }),
          }),
        );
        setBackups(r.backups);
      } catch (err) {
        toast.error((err as Error).message, { id: "cloud-backup" });
      }
    },
    [drawingId],
  );

  const disconnect = useCallback(
    async (provider: Provider["id"]) => {
      await fetch(`/api/cloud/${provider}`, { method: "DELETE" }).catch(() => null);
      await reload();
    },
    [reload],
  );

  // Backing up by itself: when it has changed since the last backup, at most every few minutes.
  const autoOn = backups.filter((b) => b.auto);
  useEffect(() => {
    if (!enabled || !autoOn.length) return;
    const tick = async () => {
      if (busy || versionRef.current === null || document.visibilityState === "hidden" || Date.now() - lastAuto.current < AUTO_EVERY_MS)
        return;
      const due = autoOn.filter((b) => b.version !== versionRef.current && !b.error?.includes("connect again"));
      if (!due.length) return;
      lastAuto.current = Date.now();
      for (const b of due) await backUp(b.provider, true);
    };
    const t = setInterval(() => void tick(), CHECK_MS);
    // And once soon after opening, in case it changed elsewhere.
    const first = setTimeout(() => void tick(), 5_000);
    return () => {
      clearInterval(t);
      clearTimeout(first);
    };
  }, [enabled, autoOn, busy, backUp]);

  return { providers, backups, busy, reload, backUp, setAuto, disconnect };
}

export type CloudBackupApi = ReturnType<typeof useCloudBackup>;

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function CloudBackupDialog({
  open,
  onOpenChange,
  drawingId,
  api,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  drawingId: string;
  api: CloudBackupApi;
}) {
  useEffect(() => {
    if (open) void api.reload();
  }, [open, api.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (api.providers ?? []).filter((p) => p.enabled || p.connected);
  const back = `/drawings/${drawingId}?backup=1`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Back up to the cloud"
        description="A PDF to read anywhere and a backup file to restore from, kept up to date in your own Google Drive or OneDrive."
      >
        <div className="grid gap-4" data-testid="cloud-dialog">
          {api.providers === null ? <p className="text-sm text-grey-500">Loading…</p> : null}
          {api.providers && !shown.length ? (
            <p className="text-sm text-grey-500" data-testid="cloud-none">
              Cloud backup isn&apos;t set up on this server yet. Download a backup from the Export menu instead.
            </p>
          ) : null}
          {shown.map((p) => {
            const b = api.backups.find((x) => x.provider === p.id);
            return (
              <section key={p.id} className="grid gap-3 rounded-xl border p-4" data-testid={`cloud-${p.id}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto font-semibold">
                    {p.name}
                    {p.connected && p.account ? <span className="ml-2 font-normal text-grey-500">{p.account}</span> : null}
                  </p>
                  {p.connected ? (
                    <Button size="sm" variant="ghost" onClick={() => void api.disconnect(p.id)} data-testid={`cloud-disconnect-${p.id}`}>
                      <Unplug /> Disconnect
                    </Button>
                  ) : (
                    <Button size="sm" asChild data-testid={`cloud-connect-${p.id}`}>
                      <a href={`/api/cloud/${p.id}/connect?back=${encodeURIComponent(back)}`}>Connect</a>
                    </Button>
                  )}
                </div>
                {p.connected ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" onClick={() => void api.backUp(p.id)} disabled={!!api.busy} data-testid={`cloud-backup-${p.id}`}>
                        {api.busy === p.id ? <LoaderCircle className="animate-spin" /> : <CloudUpload />} Back up now
                      </Button>
                      {b?.webUrl ? (
                        <Button size="sm" variant="secondary" asChild>
                          <a href={b.webUrl} target="_blank" rel="noreferrer" data-testid={`cloud-open-${p.id}`}>
                            <ExternalLink /> Open the PDF
                          </a>
                        </Button>
                      ) : null}
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={!!b?.auto} onCheckedChange={(on) => void api.setAuto(p.id, on)} data-testid={`cloud-auto-${p.id}`} />
                      Back up by itself while this board is open (every few minutes, when it changes)
                    </label>
                    <p className={b?.error ? "text-sm text-red" : "text-sm text-grey-500"} data-testid={`cloud-status-${p.id}`}>
                      {b?.error ? b.error : b?.backedUpAt ? `Last backed up ${when(b.backedUpAt)}.` : "Not backed up yet."}
                    </p>
                  </>
                ) : null}
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
