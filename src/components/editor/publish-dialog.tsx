"use client";

import { Check, Copy, ExternalLink, Globe, LoaderCircle } from "lucide-react";
import { EmbedButton } from "@/components/boards/embed-button";
import { useEffect, useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Input,
  Select,
  Switch,
  Textarea,
  toast,
  ToggleGroup,
  ToggleGroupItem,
} from "@/components/kit";
import { snapshotOf, type PublishKind } from "@/lib/boards/snapshot";
import { renderRegion, type RenderEnv } from "@/lib/canvas/render";
import type { CanvasElement } from "@/lib/canvas/schema";

type Published = {
  id: string;
  kind: PublishKind;
  elementId: string | null;
  title: string;
  description: string;
  subject: string;
  listed: boolean;
  showAuthor: boolean;
  views: number;
  hidden: string | null;
  updatedAt: string;
};

const SUBJECTS = [
  "Maths",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer science",
  "History",
  "Geography",
  "English",
  "Languages",
  "Economics",
  "Art",
  "Music",
];

/** A mind map's title: the name of its centre idea. */
const mapTitle = (source: string) =>
  /\bmap\s+"((?:[^"\\]|\\.)*)"/.exec(source)?.[1] ?? "Mind map";

/** A small picture for the gallery and link previews: WebP about 640 px across, under ~250 KB. */
function thumbnailOf(
  elements: readonly CanvasElement[],
  background: string,
  view: { x: number; y: number; w: number; h: number },
  env: RenderEnv,
) {
  try {
    const scale = Math.min(640 / view.w, 400 / view.h, 2);
    const c = renderRegion({ elements, background, region: view, scale, env });
    for (const q of [0.82, 0.6, 0.4]) {
      const url = c.toDataURL("image/webp", q);
      if (url.startsWith("data:image/webp") && url.length < 330_000) return url;
    }
    const png = c.toDataURL("image/png");
    return png.length < 390_000 ? png : null;
  } catch {
    return null;
  }
}

/**
 * Publish a board (or one mind map or frame of it) to a public page:
 * listed in the study guides, or for people with the link only. Publishing
 * again updates the page with the board as it is now.
 */
export function PublishDialog({
  open,
  onClose,
  drawingId,
  title,
  elements,
  background,
  selected,
  env,
}: {
  open: boolean;
  onClose: () => void;
  drawingId: string;
  title: string;
  elements: readonly CanvasElement[];
  background: string;
  selected: readonly string[];
  env: RenderEnv;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        size="lg"
        title="Publish to the web"
        description="A public page of your board that anyone can look around and copy. It shows the board as it is when you publish; publish again to update it."
      >
        {open ? (
          <Form
            drawingId={drawingId}
            title={title}
            elements={elements}
            background={background}
            selected={selected}
            env={env}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  drawingId,
  title,
  elements,
  background,
  selected,
  env,
  onClose,
}: {
  drawingId: string;
  title: string;
  elements: readonly CanvasElement[];
  background: string;
  selected: readonly string[];
  env: RenderEnv;
  onClose: () => void;
}) {
  const maps = useMemo(
    () => elements.filter((e) => e.type === "mindmap"),
    [elements],
  );
  const frames = useMemo(
    () =>
      elements
        .filter((e) => e.type === "frame")
        .sort((a, b) =>
          a.type === "frame" && b.type === "frame" ? a.order - b.order : 0,
        ),
    [elements],
  );
  const picked = elements.find(
    (e) => selected.length === 1 && e.id === selected[0],
  );
  const [current, setCurrent] = useState<Published | null | undefined>(
    undefined,
  );
  const [kind, setKind] = useState<PublishKind>(
    picked?.type === "mindmap"
      ? "mindmap"
      : picked?.type === "frame"
        ? "frame"
        : "board",
  );
  const [mapId, setMapId] = useState(
    picked?.type === "mindmap" ? picked.id : (maps[0]?.id ?? ""),
  );
  const [frameId, setFrameId] = useState(
    picked?.type === "frame" ? picked.id : (frames[0]?.id ?? ""),
  );
  const nameOf = (k: PublishKind, id: string) => {
    const el = elements.find((e) => e.id === id);
    return k === "mindmap" && el?.type === "mindmap"
      ? mapTitle(el.source)
      : k === "frame" && el?.type === "frame"
        ? el.title
        : title;
  };
  const [name, setName] = useState(() =>
    nameOf(kind, kind === "mindmap" ? mapId : frameId),
  );
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [listed, setListed] = useState(true);
  const [showAuthor, setShowAuthor] = useState(true);
  const [busy, setBusy] = useState<"publish" | "remove" | null>(null);
  const [copied, setCopied] = useState(false);
  /** Taking it down breaks the link for good: the button asks twice. */
  const [sure, setSure] = useState(false);

  // What's published already fills the form.
  useEffect(() => {
    let alive = true;
    fetch(`/api/drawings/${drawingId}/publish`)
      .then((r) => (r.ok ? r.json() : { published: null }))
      .then((j: { published: Published | null }) => {
        if (!alive) return;
        setCurrent(j.published);
        const p = j.published;
        if (p) {
          setKind(p.kind);
          if (p.kind === "mindmap" && p.elementId) setMapId(p.elementId);
          if (p.kind === "frame" && p.elementId) setFrameId(p.elementId);
          setName(p.title);
          setDescription(p.description);
          setSubject(p.subject);
          setListed(p.listed);
          setShowAuthor(p.showAuthor);
        }
      })
      .catch(() => alive && setCurrent(null));
    return () => {
      alive = false;
    };
  }, [drawingId]);

  const elementId =
    kind === "mindmap" ? mapId : kind === "frame" ? frameId : null;
  const snapshot = useMemo(
    () =>
      snapshotOf(
        { version: 2, background, elements: [...elements] },
        kind,
        elementId,
      ),
    [background, elements, kind, elementId],
  );
  const preview = useMemo(
    () =>
      snapshot
        ? thumbnailOf(
            snapshot.elements,
            snapshot.background,
            snapshot.view,
            env,
          )
        : null,
    [snapshot, env],
  );
  const url = current ? `${location.origin}/boards/${current.id}` : null;

  const choose = (k: PublishKind, id = k === "mindmap" ? mapId : frameId) => {
    setKind(k);
    // A new choice brings its own name, unless one was typed.
    if (
      !current &&
      (name === nameOf(kind, kind === "mindmap" ? mapId : frameId) ||
        !name.trim())
    )
      setName(nameOf(k, id));
  };

  const publish = async () => {
    setBusy("publish");
    try {
      const res = await fetch(`/api/drawings/${drawingId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          elementId,
          title: name,
          description,
          subject,
          listed,
          showAuthor,
          thumbnail: preview,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error ?? "Couldn't publish it.");
        return;
      }
      setCurrent(json.published);
      toast.success(
        current
          ? "Updated. The public page shows the board as it is now."
          : "Published.",
      );
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async () => {
    setBusy("remove");
    try {
      const res = await fetch(`/api/drawings/${drawingId}/publish`, {
        method: "DELETE",
      });
      if (res.ok) {
        setCurrent(null);
        setSure(false);
        toast.success("Taken down. The public page is gone.");
      }
    } finally {
      setBusy(null);
    }
  };

  if (current === undefined)
    return (
      <div className="flex justify-center py-8">
        <LoaderCircle
          className="size-5 animate-spin text-muted-foreground"
          aria-label="Loading"
        />
      </div>
    );

  const row = "grid gap-1.5 text-sm";
  return (
    <div className="grid gap-4" data-testid="publish-dialog">
      {current ? (
        <div
          className="grid gap-2 rounded-xl border border-green bg-muted p-3 text-sm"
          data-testid="publish-live"
        >
          <p className="flex items-center gap-2 font-semibold">
            <Globe className="size-4 text-green" aria-hidden />
            {current.hidden
              ? `Hidden: ${current.hidden}`
              : `Published, ${current.listed ? "in the study guides" : "link-only"}`}
            <span className="ml-auto font-normal text-muted-foreground tabular-nums">
              {current.views} views
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              readOnly
              value={url ?? ""}
              fieldSize="sm"
              className="min-w-0 flex-1 font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Link"
              data-testid="publish-url"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(url!).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
            </Button>
            <Button size="sm" variant="secondary" asChild>
              <a href={url!} target="_blank" rel="noreferrer">
                <ExternalLink /> Open
              </a>
            </Button>
            <EmbedButton id={current!.id} title={current!.title} size="sm" />
          </div>
        </div>
      ) : null}

      <div className={row}>
        <span className="font-semibold">What</span>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            value={kind}
            onValueChange={(v) => v && choose(v as PublishKind)}
            aria-label="What to publish"
          >
            <ToggleGroupItem value="board" data-testid="publish-what-board">
              The whole board
            </ToggleGroupItem>
            {maps.length ? (
              <ToggleGroupItem
                value="mindmap"
                data-testid="publish-what-mindmap"
              >
                A mind map
              </ToggleGroupItem>
            ) : null}
            {frames.length ? (
              <ToggleGroupItem value="frame" data-testid="publish-what-frame">
                A frame
              </ToggleGroupItem>
            ) : null}
          </ToggleGroup>
          {kind === "mindmap" && maps.length > 1 ? (
            <Select
              fieldSize="sm"
              className="w-auto"
              value={mapId}
              onChange={(e) => (
                setMapId(e.target.value),
                choose("mindmap", e.target.value)
              )}
              aria-label="Mind map"
            >
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.type === "mindmap" ? mapTitle(m.source) : ""}
                </option>
              ))}
            </Select>
          ) : null}
          {kind === "frame" && frames.length > 1 ? (
            <Select
              fieldSize="sm"
              className="w-auto"
              value={frameId}
              onChange={(e) => (
                setFrameId(e.target.value),
                choose("frame", e.target.value)
              )}
              aria-label="Frame"
            >
              {frames.map((f, i) => (
                <option key={f.id} value={f.id}>
                  {i + 1}. {f.type === "frame" ? f.title : ""}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
        <div className="grid content-start gap-3">
          <label className={row}>
            <span className="font-semibold">Title</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              fieldSize="sm"
              data-testid="publish-title"
            />
          </label>
          <label className={row}>
            <span className="font-semibold">Subject</span>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={40}
              list="publish-subjects"
              placeholder="Biology"
              fieldSize="sm"
              data-testid="publish-subject"
            />
            <datalist id="publish-subjects">
              {SUBJECTS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
        </div>
        <div
          className="grid h-36 place-items-center self-end overflow-hidden rounded-lg border"
          style={{ background }}
        >
          {preview ? (
            // A data URL drawn here; next/image can't optimise these.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="What will be published"
              className="max-h-full max-w-full"
              data-testid="publish-preview"
            />
          ) : (
            <span className="p-3 text-center text-xs text-muted-foreground">
              Nothing to publish here yet.
            </span>
          )}
        </div>
      </div>
      <label className={row}>
        <span className="font-semibold">About it (optional)</span>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={400}
          placeholder="What it covers and who it's for. Shown in search results."
          className="min-h-16"
          data-testid="publish-description"
        />
      </label>

      <label className="flex items-center gap-3 text-sm">
        <Switch
          checked={listed}
          onCheckedChange={setListed}
          data-testid="publish-listed"
        />
        <span>
          <span className="block font-semibold">
            List it in the study guides
          </span>
          <span className="text-muted-foreground">
            {listed
              ? "Anyone can find it, here and through search engines."
              : "Only people you give the link to can see it."}
          </span>
        </span>
      </label>
      <label className="flex items-center gap-3 text-sm">
        <Switch
          checked={showAuthor}
          onCheckedChange={setShowAuthor}
          data-testid="publish-author"
        />
        <span>
          <span className="block font-semibold">Show my name on it</span>
          <span className="text-muted-foreground">
            {showAuthor
              ? "“By” and your name, under the title."
              : "No name: it's shown without one."}
          </span>
        </span>
      </label>
      <p className="text-xs text-muted-foreground">
        Only publish what&apos;s yours to share: no one else&apos;s work, and
        nothing private. Anyone can report a page that breaks this.
      </p>

      <DialogFooter>
        {current ? (
          <Button
            variant="light"
            onClick={() => (sure ? void unpublish() : setSure(true))}
            disabled={!!busy}
            data-testid="publish-remove"
            className="mr-auto"
          >
            {busy === "remove" ? (
              <LoaderCircle className="animate-spin" />
            ) : null}
            {sure ? "Take it down: the link will stop working" : "Take it down"}
          </Button>
        ) : null}
        <Button variant="light" onClick={onClose}>
          Close
        </Button>
        <Button
          onClick={() => void publish()}
          disabled={!!busy || !snapshot || !name.trim()}
          data-testid="publish-go"
        >
          {busy === "publish" ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <Globe />
          )}{" "}
          {current ? "Update the page" : "Publish"}
        </Button>
      </DialogFooter>
    </div>
  );
}
