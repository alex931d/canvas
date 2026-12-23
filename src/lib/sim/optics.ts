import type { OpticsModel } from "./model";

/*
 * Light through a thin lens or off a curved mirror, with the "real is
 * positive" sign rule: 1/f = 1/u + 1/v, where u is the object's distance
 * and v the image's. A converging device (convex lens, concave mirror) has
 * a positive focal length; a diverging one (concave lens, convex mirror) a
 * negative one. A positive v is a real image (the far side of a lens, in
 * front of a mirror); negative is virtual. Magnification is −v/u, so a
 * negative one is upside down. Pure, for the unit tests.
 */

export type OpticsResult =
  | {
      ok: true;
      /** Signed focal length used (cm). */
      f: number;
      /** Image distance (cm): + real, − virtual. */
      v: number;
      /** Magnification: − upside down. */
      m: number;
      /** Image height (cm): − below the axis. */
      height: number;
      real: boolean;
      upright: boolean;
      bigger: boolean;
    }
  /** The object is at the focal point: the rays come out parallel and there's no image. */
  | { ok: false; reason: "at-focus" };

export const isMirror = (m: Pick<OpticsModel, "device">) => m.device.endsWith("mirror");
export const converges = (m: Pick<OpticsModel, "device">) => m.device === "convex lens" || m.device === "concave mirror";

export function solveOptics(model: OpticsModel): OpticsResult {
  const f = converges(model) ? model.focal : -model.focal;
  const u = model.distance;
  const inv = 1 / f - 1 / u;
  if (Math.abs(inv) < 1e-9) return { ok: false, reason: "at-focus" };
  const v = 1 / inv;
  const m = -v / u;
  return { ok: true, f, v, m, height: m * model.height, real: v > 0, upright: m > 0, bigger: Math.abs(m) > 1 + 1e-9 };
}

/** A short description: "real, upside down and bigger". */
export function imageWords(r: OpticsResult): string {
  if (!r.ok) return "no image: the rays come out parallel";
  const size = Math.abs(Math.abs(r.m) - 1) < 1e-6 ? "the same size" : r.bigger ? "bigger" : "smaller";
  return `${r.real ? "real" : "virtual"}, ${r.upright ? "upright" : "upside down"} and ${size}`;
}
