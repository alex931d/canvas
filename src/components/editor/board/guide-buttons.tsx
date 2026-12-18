"use client";

import { Ruler } from "lucide-react";
import { Button, Tip } from "@/components/kit";
import { cn } from "@/lib/utils";
import type { GuideKind, Guides } from "./guides";

/** Take out or put away the ruler, protractor, set square and compass (next to the zoom controls). */
export function GuideButtons({
  guides,
  onToggle,
}: {
  guides: Guides;
  onToggle: (kind: GuideKind) => void;
}) {
  const on = "bg-green/10 text-green";
  return (
    <>
      <Tip
        content={
          guides.ruler
            ? "Put the ruler away"
            : "Ruler: drag to move, turn with two fingers or its knob, draw along its edge"
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Ruler"
          aria-pressed={!!guides.ruler}
          data-testid="ruler-button"
          className={cn(guides.ruler && on)}
          onClick={() => onToggle("ruler")}
        >
          <Ruler />
        </Button>
      </Tip>
      <Tip
        content={
          guides.protractor
            ? "Put the protractor away"
            : "Protractor: measure angles, draw arcs along its edge"
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Protractor"
          aria-pressed={!!guides.protractor}
          data-testid="protractor-button"
          className={cn(guides.protractor && on)}
          onClick={() => onToggle("protractor")}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M3 17a9 9 0 0 1 18 0Z" />
            <path d="M12 17 7.5 9.5M12 17v-4" />
          </svg>
        </Button>
      </Tip>
      <Tip content={guides.setSquare ? "Put the set square away" : "Set square: right angles and 45°, 30° or 60°; draw along any side"}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Set square"
          aria-pressed={!!guides.setSquare}
          data-testid="set-square-button"
          className={cn(guides.setSquare && on)}
          onClick={() => onToggle("setSquare")}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 20V4l16 16Z" />
            <path d="M8 16v-4.5l4.5 4.5Z" />
          </svg>
        </Button>
      </Tip>
      <Tip content={guides.compass ? "Put the compass away" : "Compass: drag its needle, set the radius with its pencil, draw arcs and circles"}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Compass"
          aria-pressed={!!guides.compass}
          data-testid="compass-button"
          className={cn(guides.compass && on)}
          onClick={() => onToggle("compass")}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="4.5" r="1.8" />
            <path d="m11 6.2-5 14M13 6.2l5 14M8.2 14.5h7.6" />
          </svg>
        </Button>
      </Tip>
    </>
  );
}
