"use client";

import { useEffect, useRef, useState } from "react";

/**
 * One of the pricing page's feature videos (public/features, made by
 * scripts/record-features.mjs): muted, looping, and playing only while it's
 * on screen. With reduced motion it waits on its poster with the player's own
 * controls, so it plays only when asked.
 */
export function FeatureVideo({ name, label }: { name: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [calm, setCalm] = useState(false);
  // The poster waits until the video is nearly on screen: these sit far
  // down the page, and shouldn't hold up what's at the top.
  const [near, setNear] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const soon = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          soon.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    soon.observe(video);
    return () => soon.disconnect();
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setCalm(query.matches);
    if (query.matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.35 },
    );
    seen.observe(video);
    return () => seen.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      data-feature-video={name}
      aria-label={label}
      poster={near ? `/features/${name}.webp` : undefined}
      width={1280}
      height={800}
      muted
      loop
      playsInline
      preload="none"
      controls={calm}
      className="block h-auto w-full bg-white"
    >
      <source src={`/features/${name}.mp4`} type="video/mp4" />
    </video>
  );
}
