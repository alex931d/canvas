import type { CanvasElement } from "./schema";

/*
 * Layers on a board. Every element is on one:
 *
 *   sketch   the default (no `layer`): everyone who can see the board sees it
 *   answers  a worksheet's answers: the owner can keep them from viewers
 *            (drawings.answers_hidden), then viewers, the published page
 *            and students' copies never get them
 *   notes    a teacher's notes: only the owner and editors ever get them
 *
 * Kept from someone means not sent to them at all: the server filters what
 * goes to viewers (page loads, live changes, history, the API, published
 * snapshots, copies). On top of that, each person can hide layers on their
 * own screen, and chooses which layer new work goes on.
 */

export type Layer = "sketch" | "answers" | "notes";
export const LAYER_ORDER: Layer[] = ["sketch", "answers", "notes"];
export const LAYER_NAMES: Record<Layer, string> = { sketch: "Sketch", answers: "Answers", notes: "Teacher notes" };

export const layerOf = (el: Pick<CanvasElement, "layer">): Layer => el.layer ?? "sketch";

/** On an element, as stored: the sketch layer is no field at all. */
export function withLayer<E extends CanvasElement>(el: E, layer: Layer): E {
  const { layer: _old, ...rest } = el;
  void _old;
  return (layer === "sketch" ? rest : { ...rest, layer }) as E;
}

export type Audience = { canEdit: boolean; answersHidden: boolean };

/** Whether someone may receive this element at all. */
export function mayReceive(el: Pick<CanvasElement, "layer">, who: Audience): boolean {
  if (who.canEdit) return true;
  const l = layerOf(el);
  return l === "sketch" || (l === "answers" && !who.answersHidden);
}

/** What someone may receive of a board. */
export function forAudience<E extends Pick<CanvasElement, "layer">>(elements: readonly E[], who: Audience): E[] {
  return who.canEdit ? [...elements] : elements.filter((e) => mayReceive(e, who));
}

/** The audience a board is published to, or copied for (a student): never an editor. */
export const viewer = (answersHidden: boolean): Audience => ({ canEdit: false, answersHidden });
