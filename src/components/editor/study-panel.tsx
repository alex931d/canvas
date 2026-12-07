"use client";

import {
  BookOpenText,
  Check,
  ChevronDown,
  Flag,
  Copy,
  Frame as FrameIcon,
  GalleryVerticalEnd,
  GraduationCap,
  GripVertical,
  LayoutGrid,
  Plus,
  RotateCcw,
  StickyNote,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Input, Label, SidePanel, Slider, ToggleGroup, ToggleGroupItem, toast } from "@/components/kit";
import type { FrameElement } from "@/lib/canvas/schema";
import {
  DEFAULT_SUMMARY_SETTINGS,
  summaryResultSchema,
  summarySettingsSchema,
  type StudyCardText,
  type SummaryResult,
  type SummarySettings,
} from "@/lib/study/ai-study";
import { cn } from "@/lib/utils";
import type { ChatCapture } from "./board";
import { CARDS_MIME } from "./board/flashcards";
import { ChatMarkdown } from "./chat-markdown";

/*
 * The study panel beside the board: a topic framed on the canvas,
 * summarised by the AI the way the student sets it up (what to make, how
 * long, how deep, what style, how many flashcards and of what kind), with
 * flashcards to drag onto the canvas, keep in the study deck, or be tested
 * on. Non-modal, so cards can be dragged straight onto the board. The latest
 * summary of each frame is kept (src/app/api/drawings/[id]/summaries).
 */

type Tab = "summary" | "cards" | "saved";
type DeckCard = StudyCardText & { id: string };

const SETTINGS_KEY = "studiables:summary-settings";

function rememberedSettings(): SummarySettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
    const parsed = summarySettingsSchema.safeParse({ ...DEFAULT_SUMMARY_SETTINGS, ...raw, focus: "" });
    return parsed.success ? parsed.data : DEFAULT_SUMMARY_SETTINGS;
  } catch {
    return DEFAULT_SUMMARY_SETTINGS;
  }
}

function remember(s: SummarySettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...s, focus: "" }));
  } catch {
    /* private browsing: fine */
  }
}

type Loaded = { result: SummaryResult | null; settings: SummarySettings | null } | { error: string };

async function fetchSummary(drawingId: string, frameId: string): Promise<Loaded> {
  try {
    const res = await fetch(`/api/drawings/${drawingId}/summaries?frame=${encodeURIComponent(frameId)}`);
    const json = await res.json().catch(() => null);
    if (!res.ok) return { error: json?.error ?? `Couldn't load the summary (${res.status}).` };
    const s = json?.summary;
    if (!s) return { result: null, settings: null };
    const result = summaryResultSchema.safeParse(s.result);
    const settings = summarySettingsSchema.safeParse(s.settings);
    return { result: result.success ? result.data : null, settings: settings.success ? settings.data : null };
  } catch {
    return { error: "Couldn't load the summary. Check your connection." };
  }
}

const THINKING = ["Reading your notes…", "Picking out the key ideas…", "Writing it up…", "Making flashcards…"];

function Thinking({ picture, make }: { picture: string; make: SummarySettings["make"] }) {
  const labels = make === "summary" ? THINKING.slice(0, 3) : make === "cards" ? [THINKING[0], THINKING[1], THINKING[3]] : THINKING;
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % labels.length), 2200);
    return () => clearInterval(t);
  }, [labels.length]);
  return (
    <div role="status" aria-live="polite" className="grid gap-4" data-testid="study-thinking">
      <span className="relative block overflow-hidden rounded-xl border border-black/10 bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- a data URL of the frame */}
        <img src={picture} alt="The framed topic being read" className="block max-h-44 w-full object-contain" />
        <span aria-hidden className="ai-scan absolute inset-0" />
      </span>
      <div className="flex items-center gap-3">
        <span className="ai-dots flex items-end gap-1" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        <span key={i} className="ai-thinking-label text-sm text-grey-500">
          {labels[i]}
        </span>
      </div>
      <div className="grid gap-2" aria-hidden>
        <div className="ai-skeleton h-4 w-2/3 rounded" />
        <div className="ai-skeleton h-3 w-full rounded" />
        <div className="ai-skeleton h-3 w-11/12 rounded" />
        <div className="ai-skeleton h-3 w-4/5 rounded" />
        {make !== "summary" ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="ai-skeleton h-16 rounded-lg" />
            <div className="ai-skeleton h-16 rounded-lg" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** One setting: a label over a row of choices. */
function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-bold text-grey-500">{label}</span>
      {children}
    </div>
  );
}

/** A card in the panel: drag it onto the canvas, click to see the answer, + to place it. */
function CardTile({
  card,
  index,
  canPlace,
  onPlace,
}: {
  card: StudyCardText;
  index: number;
  canPlace: boolean;
  onPlace: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  return (
    <li
      className="study-card group relative"
      draggable={canPlace}
      onDragStart={(e) => {
        e.dataTransfer.setData(CARDS_MIME, JSON.stringify([card]));
        e.dataTransfer.setData("text/plain", `${card.front}\n${card.back}`);
        e.dataTransfer.effectAllowed = "copy";
      }}
      data-testid="study-card"
      style={{ animationDelay: `${Math.min(index, 10) * 50}ms` }}
    >
      <button
        type="button"
        className={cn("study-card-inner block w-full text-left outline-none focus-visible:ring-[3px] focus-visible:ring-green/45", flipped && "is-flipped")}
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? `Answer: ${card.back}. Show the question` : `Question: ${card.front}. Show the answer`}
      >
        <span className="study-card-face bg-pastel-mint">
          <span className="mb-1 block text-[11px] font-bold text-grey-500">Q</span>
          <span className="block text-sm">
            <ChatMarkdown text={card.front} />
          </span>
        </span>
        <span className="study-card-face study-card-back bg-white">
          <span className="mb-1 block text-[11px] font-bold text-green">A</span>
          <span className="block text-sm">
            <ChatMarkdown text={card.back} />
          </span>
        </span>
      </button>
      {canPlace ? (
        <>
          <GripVertical aria-hidden className="pointer-events-none absolute top-2 right-9 size-4 text-grey-500/60 max-sm:hidden" />
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            className="absolute top-1 right-1 bg-white/70"
            aria-label="Put this card on the canvas"
            title="Put this card on the canvas"
            onClick={onPlace}
            data-testid="place-card"
          >
            <Plus />
          </Button>
        </>
      ) : null}
    </li>
  );
}

export function StudyPanel({
  open,
  onOpenChange,
  drawingId,
  frame,
  frames,
  onChooseFrame,
  onShowFrame,
  capture,
  canAddToCanvas,
  onPlaceCards,
  onAddSummary,
  onTest,
  onResponse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drawingId: string;
  /** The framed topic being studied, if one is chosen. */
  frame: FrameElement | null;
  /** Every frame on the canvas, to pick from. */
  frames: FrameElement[];
  onChooseFrame: (id: string) => void;
  onShowFrame: (id: string) => void;
  /** A picture of the frame and the words in it. */
  capture: (frameId: string) => ChatCapture | null;
  canAddToCanvas: boolean;
  onPlaceCards: (cards: StudyCardText[]) => void;
  onAddSummary: (title: string, summary: string, keyTerms: SummaryResult["keyTerms"]) => void;
  /** Start a test on this frame (with the summary's cards, if there are any). */
  onTest: (frameId: string, cards: StudyCardText[]) => void;
  onResponse: (res: Response) => void;
}) {
  const frameId = frame?.id ?? null;
  const [settings, setSettings] = useState<SummarySettings>(DEFAULT_SUMMARY_SETTINGS);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [running, setRunning] = useState<{ picture: string; make: SummarySettings["make"] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [deck, setDeck] = useState<DeckCard[] | null>(null);
  const [deckError, setDeckError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [makingGoal, setMakingGoal] = useState(false);
  const router = useRouter();
  const runToken = useRef(0);

  // The settings this person used last time (in this browser), once.
  useEffect(() => {
    const t = setTimeout(() => setSettings((s) => (s === DEFAULT_SUMMARY_SETTINGS ? rememberedSettings() : s)), 0);
    return () => clearTimeout(t);
  }, []);

  // The frame's last summary, when it's opened.
  useEffect(() => {
    if (!open || !frameId || loadedFor === frameId) return;
    let alive = true;
    void fetchSummary(drawingId, frameId).then((r) => {
      if (!alive) return;
      setLoadedFor(frameId);
      setError(null);
      if ("error" in r) {
        setLoadError(r.error);
        setResult(null);
        return;
      }
      setLoadError(null);
      setResult(r.result);
      if (r.settings) setSettings(r.settings);
      setSettingsOpen(!r.result);
      setTab(r.result && !r.result.summary ? "cards" : "summary");
    });
    return () => {
      alive = false;
    };
  }, [open, frameId, loadedFor, drawingId]);

  const cards = result?.cards ?? [];
  // A tab with nothing in it shows the next one that has something.
  const shownTab: Tab =
    tab === "summary" && !result?.summary ? (cards.length ? "cards" : "saved") : tab === "cards" && !cards.length ? "saved" : tab;

  // The study deck's cards from this drawing, when that tab opens.
  useEffect(() => {
    if (!open || !frameId || loadedFor !== frameId || shownTab !== "saved" || deck !== null) return;
    let alive = true;
    void fetch(`/api/flashcards?drawingId=${drawingId}`)
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok) setDeckError(json?.error ?? "Couldn't load your cards.");
        else setDeck(json.cards as DeckCard[]);
      })
      .catch(() => alive && setDeckError("Couldn't load your cards. Check your connection."));
    return () => {
      alive = false;
    };
  }, [open, frameId, loadedFor, shownTab, deck, drawingId]);

  const set = <K extends keyof SummarySettings>(key: K, value: SummarySettings[K]) => setSettings((s) => ({ ...s, [key]: value }));

  const summarise = async () => {
    if (!frameId) return;
    const picture = capture(frameId);
    if (!picture) {
      setError("That frame isn't on the canvas any more.");
      return;
    }
    const token = ++runToken.current;
    remember(settings);
    setError(null);
    setRunning({ picture: picture.dataUrl, make: settings.make });
    try {
      const res = await fetch(`/api/drawings/${drawingId}/summaries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frameId, image: picture.dataUrl, text: picture.text, settings }),
      });
      onResponse(res);
      const json = await res.json().catch(() => null);
      if (token !== runToken.current) return;
      if (!res.ok) throw new Error(json?.error ?? `The summary failed (${res.status}).`);
      const parsed = summaryResultSchema.safeParse(json?.summary?.result);
      if (!parsed.success) throw new Error("The summary came back empty. Try again.");
      setResult(parsed.data);
      setSettingsOpen(false);
      setTab(parsed.data.summary ? "summary" : "cards");
    } catch (err) {
      if (token === runToken.current) setError(err instanceof Error ? err.message : "The summary failed. Try again.");
    } finally {
      if (token === runToken.current) setRunning(null);
    }
  };

  const saveToDeck = async (cards: StudyCardText[]) => {
    setSaving(true);
    let saved = 0;
    try {
      for (const card of cards) {
        const form = new FormData();
        form.set("front", card.front);
        form.set("back", card.back);
        form.set("drawingId", drawingId);
        const res = await fetch("/api/flashcards", { method: "POST", body: form });
        if (!res.ok) {
          const json = await res.json().catch(() => null);
          throw new Error(json?.error ?? "Couldn't save the cards.");
        }
        saved++;
      }
      toast.success(`${saved} ${saved === 1 ? "card" : "cards"} saved to your study deck.`, { id: "study-save" });
      setDeck(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save the cards.", { id: "study-save" });
    } finally {
      setSaving(false);
    }
  };

  /** A goal planned by the tutor from what's in the frame (homework, notes), then its page. */
  const makeGoal = async () => {
    if (!frameId || !frame) return;
    const picture = capture(frameId);
    if (!picture) return void toast.error("That frame isn't on the canvas any more.");
    setMakingGoal(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: result?.title ?? frame.title,
          source: { kind: "homework", image: picture.dataUrl, text: picture.text, drawingId },
        }),
      });
      onResponse(res);
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error ?? "Couldn't plan a goal from this.");
      router.push(`/goals/${json.id}`);
    } catch (err) {
      setMakingGoal(false);
      toast.error(err instanceof Error ? err.message : "Couldn't plan a goal from this.");
    }
  };

  const copySummary = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`${result.title}\n\n${result.summary}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy.");
    }
  };

  const busy = running !== null;

  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="Study this topic"
      description={
        frame ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-beige-100 px-2.5 py-0.5 font-bold text-grey-900">
              <FrameIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate" data-testid="study-frame-title">
                {frame.title}
              </span>
            </span>
            <button type="button" className="font-bold text-green underline-offset-2 hover:underline" onClick={() => onShowFrame(frame.id)}>
              Show it
            </button>
          </span>
        ) : (
          "Summaries, flashcards and tests from a topic you frame on the canvas."
        )
      }
      className="sm:max-w-[420px]"
      onInteractOutside={(e) => e.preventDefault()}
      onOpenAutoFocus={(e) => e.preventDefault()}
      data-testid="study-panel"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pb-5">
        {!frame ? (
          <div className="grid gap-4" data-testid="study-no-frame">
            <p className="text-sm leading-relaxed text-grey-500">
              Draw a frame around a topic with the frame tool (<kbd className="font-bold">F</kbd>), select it, and choose{" "}
              <span className="font-bold text-grey-900">Summarise</span>.
            </p>
            {frames.length ? (
              <div className="grid gap-2">
                <span className="text-xs font-bold text-grey-500">Or pick a frame</span>
                <ul className="grid gap-1.5">
                  {frames.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => onChooseFrame(f.id)}
                        className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-bold hover:bg-beige-100"
                      >
                        <FrameIcon className="size-4 text-grey-500" aria-hidden /> {f.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <section aria-labelledby="study-settings-title" className="grid gap-4 rounded-xl border p-4">
              <button
                type="button"
                id="study-settings-title"
                className="flex items-center justify-between text-left text-sm font-bold"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((o) => !o)}
                data-testid="study-settings-toggle"
              >
                How you want it
                <ChevronDown className={cn("size-4 transition-transform", settingsOpen && "rotate-180")} aria-hidden />
              </button>
              {settingsOpen ? (
                <div className="grid gap-4" data-testid="study-settings">
                  <Setting label="Make">
                    <ToggleGroup value={settings.make} onValueChange={(v) => set("make", v as SummarySettings["make"])} className="w-full [&>*]:flex-1">
                      <ToggleGroupItem value="both">Both</ToggleGroupItem>
                      <ToggleGroupItem value="summary">Summary</ToggleGroupItem>
                      <ToggleGroupItem value="cards">Flashcards</ToggleGroupItem>
                    </ToggleGroup>
                  </Setting>
                  {settings.make !== "cards" ? (
                    <>
                      <Setting label="Length">
                        <ToggleGroup value={settings.length} onValueChange={(v) => set("length", v as SummarySettings["length"])} className="w-full [&>*]:flex-1">
                          <ToggleGroupItem value="short">Short</ToggleGroupItem>
                          <ToggleGroupItem value="medium">Medium</ToggleGroupItem>
                          <ToggleGroupItem value="long">Detailed</ToggleGroupItem>
                        </ToggleGroup>
                      </Setting>
                      <Setting label="Style">
                        <ToggleGroup value={settings.style} onValueChange={(v) => set("style", v as SummarySettings["style"])} className="w-full [&>*]:flex-1">
                          <ToggleGroupItem value="bullets">Bullet points</ToggleGroupItem>
                          <ToggleGroupItem value="paragraph">Paragraphs</ToggleGroupItem>
                          <ToggleGroupItem value="terms">Key terms</ToggleGroupItem>
                        </ToggleGroup>
                      </Setting>
                    </>
                  ) : null}
                  <Setting label="Level">
                    <ToggleGroup value={settings.level} onValueChange={(v) => set("level", v as SummarySettings["level"])} className="w-full [&>*]:flex-1">
                      <ToggleGroupItem value="simpler">Simpler</ToggleGroupItem>
                      <ToggleGroupItem value="same">Like my notes</ToggleGroupItem>
                      <ToggleGroupItem value="deeper">Go deeper</ToggleGroupItem>
                    </ToggleGroup>
                  </Setting>
                  {settings.make !== "summary" ? (
                    <>
                      <Setting label={`Flashcards: ${settings.cards}`}>
                        <Slider
                          min={3}
                          max={20}
                          value={settings.cards}
                          onValueChange={(v) => set("cards", v)}
                          aria-label="How many flashcards"
                          data-testid="study-card-count"
                        />
                      </Setting>
                      <Setting label="Card type">
                        <ToggleGroup value={settings.cardStyle} onValueChange={(v) => set("cardStyle", v as SummarySettings["cardStyle"])} className="w-full [&>*]:flex-1">
                          <ToggleGroupItem value="qa">Question</ToggleGroupItem>
                          <ToggleGroupItem value="term">Term</ToggleGroupItem>
                          <ToggleGroupItem value="cloze">Fill the gap</ToggleGroupItem>
                        </ToggleGroup>
                      </Setting>
                    </>
                  ) : null}
                  <div className="grid gap-1.5">
                    <Label htmlFor="study-focus">Focus on (optional)</Label>
                    <Input
                      id="study-focus"
                      fieldSize="sm"
                      maxLength={200}
                      value={settings.focus}
                      onChange={(e) => set("focus", e.target.value)}
                      placeholder="e.g. only the formulas"
                    />
                  </div>
                </div>
              ) : null}
              <Button onClick={() => void summarise()} disabled={busy} data-testid="study-run">
                <BookOpenText />
                {busy ? "Summarising…" : result ? "Summarise again" : "Summarise"}
              </Button>
              <p className="-mt-2 text-center text-xs text-grey-500">Uses one AI use from your month.</p>
            </section>

            {error ? (
              <div role="alert" className="flex items-start gap-3 rounded-xl border-l-4 border-red bg-red/5 px-4 py-3 text-sm" data-testid="study-error">
                <p className="flex-1">{error}</p>
                <Button size="sm" variant="ghost" onClick={() => void summarise()}>
                  <RotateCcw /> Try again
                </Button>
              </div>
            ) : null}
            {loadError ? <p className="text-sm text-red">{loadError}</p> : null}

            {running ? <Thinking picture={running.picture} make={running.make} /> : null}

            {!busy && loadedFor === frameId ? (
              <section className="grid gap-4" aria-label="Results">
                <div role="tablist" aria-label="Results" className="flex gap-1 rounded-lg bg-beige-100/70 p-0.5">
                  {(
                    [
                      ["summary", "Summary", !!result?.summary],
                      ["cards", `Flashcards${cards.length ? ` (${cards.length})` : ""}`, cards.length > 0],
                      ["saved", "My cards", true],
                    ] as const
                  )
                    .filter(([, , show]) => show)
                    .map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={shownTab === value}
                        onClick={() => setTab(value)}
                        className={cn(
                          "h-8 flex-1 rounded-md text-xs font-bold transition-colors",
                          shownTab === value ? "bg-grey-900 text-white" : "text-grey-900 hover:bg-beige-100",
                        )}
                        data-testid={`study-tab-${value}`}
                      >
                        {label}
                      </button>
                    ))}
                </div>

                {shownTab === "summary" && result?.summary ? (
                  <div className="ai-answer grid gap-4" role="tabpanel" data-testid="study-summary">
                    <h3 className="text-lg leading-tight font-bold">{result.title}</h3>
                    <div className="text-[15px]">
                      <ChatMarkdown text={result.summary} />
                    </div>
                    {result.keyTerms.length ? (
                      <dl className="grid gap-2 rounded-xl bg-beige-100/60 p-3 text-sm">
                        {result.keyTerms.map((t) => (
                          <div key={t.term} className="grid gap-0.5">
                            <dt className="font-bold">{t.term}</dt>
                            <dd className="text-grey-500">
                              <ChatMarkdown text={t.meaning} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      {canAddToCanvas ? (
                        <Button size="sm" variant="secondary" onClick={() => onAddSummary(result.title, result.summary, result.keyTerms)} data-testid="study-add-summary">
                          <StickyNote /> Put on the canvas
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" onClick={() => void copySummary()}>
                        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {shownTab === "cards" && cards.length ? (
                  <div className="grid gap-3" role="tabpanel">
                    <p className="text-xs text-grey-500">
                      {canAddToCanvas ? (
                        <>
                          <span className="max-sm:hidden">Drag a card onto the canvas, or click one to see its answer.</span>
                          <span className="sm:hidden">Tap a card to see its answer, or + to put it on the canvas.</span>
                        </>
                      ) : (
                        "Tap a card to see its answer."
                      )}
                    </p>
                    <ul className="grid grid-cols-2 gap-2" data-testid="study-cards">
                      {cards.map((c, i) => (
                        <CardTile key={`${i}:${c.front}`} card={c} index={i} canPlace={canAddToCanvas} onPlace={() => onPlaceCards([c])} />
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2">
                      {canAddToCanvas ? (
                        <Button size="sm" variant="secondary" onClick={() => onPlaceCards(cards)} data-testid="study-place-all">
                          <LayoutGrid /> Put all on the canvas
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" disabled={saving} onClick={() => void saveToDeck(cards)} data-testid="study-save-all">
                        <GalleryVerticalEnd /> {saving ? "Saving…" : "Save to my deck"}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {shownTab === "saved" ? (
                  <div className="grid gap-3" role="tabpanel" data-testid="study-saved">
                    {deckError ? <p className="text-sm text-red">{deckError}</p> : null}
                    {deck === null && !deckError ? (
                      <div className="grid grid-cols-2 gap-2" aria-hidden>
                        <div className="ai-skeleton h-20 rounded-lg" />
                        <div className="ai-skeleton h-20 rounded-lg" />
                      </div>
                    ) : null}
                    {deck && deck.length === 0 ? (
                      <p className="text-sm text-grey-500">
                        No saved cards from this drawing yet. Save the AI&apos;s cards, or select something on the canvas and choose Flashcard.
                      </p>
                    ) : null}
                    {deck && deck.length ? (
                      <>
                        <ul className="grid grid-cols-2 gap-2">
                          {deck.map((c, i) => (
                            <CardTile key={c.id} card={c} index={i} canPlace={canAddToCanvas} onPlace={() => onPlaceCards([c])} />
                          ))}
                        </ul>
                        {canAddToCanvas ? (
                          <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => onPlaceCards(deck)}>
                            <LayoutGrid /> Put all on the canvas
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </section>
            ) : null}

            {!busy && loadedFor === frameId ? (
              <section className="ink-island mt-auto grid gap-2 rounded-xl bg-grey-900 p-4 text-white">
                <p className="font-bold">Ready to see what stuck?</p>
                <p className="text-sm text-white/70">The AI asks you questions on this topic, one at a time, and helps when you get stuck.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="light" onClick={() => onTest(frame.id, cards)} data-testid="study-test">
                    <GraduationCap /> Test me
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-white hover:bg-white/10"
                    disabled={makingGoal}
                    onClick={() => void makeGoal()}
                    title="The AI tutor reads this frame (homework, say) and plans a goal from it"
                    data-testid="study-goal"
                  >
                    <Flag /> {makingGoal ? "Planning…" : "Make it a goal"}
                  </Button>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </SidePanel>
  );
}
