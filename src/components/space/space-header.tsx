"use client";

import { ImagePlus, Pencil } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { saveSpace } from "@/app/space-actions";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  Input,
  Label,
  toast,
} from "@/components/kit";
import { ThemePicker } from "@/components/theme-picker";
import { COVERS, coverUrl, ICONS, type Space } from "@/lib/space/shared";
import { cn } from "@/lib/utils";
import { CoverBanner, PageTitle } from "./page-header";

/*
 * The dashboard's top: the cover, emoji, title and line, with a way to
 * change them (built-in covers or your own picture, shrunk to 1600 px wide
 * in the browser before it's uploaded).
 */

/** A picture shrunk to cover 1600×400 at most, as WebP. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bitmap.width);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b ? resolve(b) : reject(new Error("Couldn't read that picture.")),
      "image/webp",
      0.86,
    ),
  );
}

function EditSpace({
  space,
  version,
  onClose,
}: {
  space: Space;
  version: number;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(space);
  const [ownVersion, setOwnVersion] = useState(
    space.cover === "upload" ? version : 0,
  );
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const blob = await shrink(file);
      const form = new FormData();
      form.set("file", new File([blob], "cover.webp", { type: "image/webp" }));
      const res = await fetch("/api/space/cover", {
        method: "POST",
        body: form,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok)
        throw new Error(json?.error ?? "Couldn't upload that picture.");
      setOwnVersion(json.version);
      setDraft((d) => ({ ...d, cover: "upload" }));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Couldn't upload that picture.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveSpace(draft);
          if (!r.ok) return void toast.error(r.error);
          toast.success("Saved.");
          onClose();
        });
      }}
    >
      <div className="grid gap-2">
        <span className="text-xs font-bold text-grey-500">Cover</span>
        <div
          className="grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Cover"
        >
          {COVERS.map((c) => (
            <button
              key={c.name}
              type="button"
              role="radio"
              aria-checked={draft.cover === c.name}
              aria-label={c.label}
              title={c.label}
              onClick={() => setDraft((d) => ({ ...d, cover: c.name }))}
              className={cn(
                "overflow-hidden rounded-lg outline-none ring-offset-2 ring-offset-white focus-visible:ring-2 focus-visible:ring-ring",
                draft.cover === c.name
                  ? "ring-2 ring-grey-900"
                  : "opacity-80 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny cover previews */}
              <img
                src={coverUrl(c.name, true)}
                alt=""
                className="pixelated block h-12 w-full object-cover"
              />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
            data-testid="cover-file"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus /> {uploading ? "Uploading…" : "Use my own picture"}
          </Button>
          {draft.cover === "upload" && ownVersion ? (
            // eslint-disable-next-line @next/next/no-img-element -- their own cover
            <img
              src={coverUrl("upload", false, ownVersion)}
              alt="Your picture"
              className="h-9 w-24 rounded-md object-cover ring-2 ring-grey-900"
            />
          ) : null}
        </div>
      </div>

      <div className="grid gap-2">
        <span className="text-xs font-bold text-grey-500">Icon</span>
        <div
          className="flex flex-wrap gap-1"
          role="radiogroup"
          aria-label="Icon"
        >
          {ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              role="radio"
              aria-checked={draft.icon === icon}
              aria-label={icon}
              onClick={() => setDraft((d) => ({ ...d, icon }))}
              className={cn(
                "grid size-9 place-items-center rounded-lg text-xl outline-none hover:bg-beige-100 focus-visible:ring-2 focus-visible:ring-ring",
                draft.icon === icon && "bg-beige-100 ring-2 ring-grey-900",
              )}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="space-title">Name</Label>
        <Input
          id="space-title"
          maxLength={80}
          value={draft.title}
          onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="space-quote">A line under it</Label>
        <Input
          id="space-quote"
          maxLength={160}
          value={draft.quote}
          onChange={(e) => setDraft((d) => ({ ...d, quote: e.target.value }))}
          placeholder="Something to keep you going"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={pending || uploading}
          data-testid="space-save"
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SpaceHeader({
  space,
  version,
  actions,
}: {
  space: Space;
  version: number;
  actions?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header>
      <CoverBanner src={coverUrl(space.cover, false, version)}>
        <div className="absolute top-3 right-3 flex items-center gap-2 sm:top-4 sm:right-4">
          <ThemePicker className="bg-white/80 backdrop-blur" size="sm" />
          <Button
            size="sm"
            variant="secondary"
            className="bg-white/85 backdrop-blur opacity-100 transition-opacity sm:opacity-0 sm:group-hover/cover:opacity-100 sm:focus-visible:opacity-100"
            onClick={() => setOpen(true)}
            data-testid="edit-space"
          >
            <Pencil /> Change cover
          </Button>
        </div>
      </CoverBanner>
      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-10">
        <PageTitle
          icon={space.icon}
          title={
            <button
              type="button"
              className="text-left outline-none hover:opacity-80 focus-visible:underline"
              onClick={() => setOpen(true)}
              title="Change name"
            >
              {space.title}
            </button>
          }
          titleTestId="space-title"
          quote={space.quote || null}
          actions={actions}
        />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="Your study space"
          description="Pick a cover, an icon, a name and a line to keep you going."
          size="lg"
        >
          {open ? (
            <EditSpace
              space={space}
              version={version}
              onClose={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </header>
  );
}
