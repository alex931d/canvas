import * as THREE from "three";

/*
 * The WebGL side of FlickerImage: one picture drawn on a finely divided
 * plane so it can bend.
 *
 * - Scrolling bends it like a sheet of paper: the middle lags behind the
 *   edges, more the faster you scroll.
 * - The cursor drags the part of the picture under it along a little.
 * - It flickers on the first time it's seen (the light stutters, bands of the
 *   picture jump sideways, a ghost of it shows through), now and then
 *   flickers briefly while you look at it, and flickers out when it's clicked.
 *
 * Loaded on demand (three.js is big), only where WebGL works and motion isn't
 * reduced; FlickerImage keeps the plain <img> underneath for everyone else.
 */

const VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform float uScroll;
uniform vec2 uMouse;
uniform vec2 uDrag;
uniform float uHover;
uniform float uExit;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 p = position;

  // Scrolling: the middle lags behind the edges, like paper in the air.
  float across = 1.0 - pow(uv.x * 2.0 - 1.0, 2.0);
  p.y -= uScroll * across * 1.4;

  // The cursor drags what's under it along.
  vec2 d = (uv - uMouse) * uSize;
  float reach = 0.35 * min(uSize.x, uSize.y);
  float pull = exp(-dot(d, d) / (2.0 * reach * reach)) * uHover;
  p.xy += uDrag * pull * 2.2;

  // Clicked: it leans in as it flickers out.
  p.xy *= 1.0 + uExit * 0.05;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uSize;
uniform float uRadius;
uniform float uTime;
uniform float uScroll;
uniform float uHover;
uniform float uReveal;
uniform float uExit;
uniform float uGlitch;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 uv = vUv;
  // How unsettled the picture is: flickering on, flickering out, the odd idle flicker.
  float unrest = max(max(1.0 - uReveal, uExit), uGlitch);
  float frame = floor(uTime * 24.0);

  // Bands of the picture jump sideways while it flickers.
  float band = floor(uv.y * 18.0);
  float jumps = step(0.62, hash(vec2(frame, band * 1.7)));
  uv.x += (hash(vec2(band, frame)) - 0.5) * jumps * 0.07 * unrest;

  // Colour splits apart with speed, the cursor and the flicker.
  float split = abs(uScroll) * 0.00012 + uHover * 0.0012 + unrest * 0.012;
  vec3 col = vec3(
    texture2D(uMap, uv + vec2(split, 0.0)).r,
    texture2D(uMap, uv).g,
    texture2D(uMap, uv - vec2(split, 0.0)).b
  );

  // A ghost of the picture, a little offset: a double exposure.
  vec3 ghost = texture2D(uMap, uv + vec2(0.035, 0.0)).rgb;
  col = mix(col, max(col, ghost * 0.92), 0.4 * unrest);

  // The light stutters: on some frames it's out.
  float lit = min(mix(0.12, 1.0, uReveal), 1.0 - uExit * 0.85) * (1.0 - uGlitch * 0.55);
  float on = step(hash(vec2(frame, 3.1)), lit);
  col *= mix(0.07, 1.0, on) * (1.0 + (hash(vec2(frame, 9.3)) - 0.5) * 0.3 * unrest);

  // Scanlines while it settles.
  col *= 1.0 - unrest * 0.2 * step(0.5, fract(vUv.y * uSize.y * 0.5));

  // Rounded corners, and a hairline edge like the page's other cards.
  vec2 p = (vUv - 0.5) * uSize;
  float dist = roundedBox(p, uSize * 0.5, uRadius);
  float alpha = 1.0 - smoothstep(-0.75, 0.75, dist);
  float edge = 1.0 - smoothstep(0.0, 1.5, abs(dist + 0.75));
  col = mix(col, col * 0.84, edge * 0.7);

  // Fade in over the very start of the first flicker.
  alpha *= smoothstep(0.0, 0.06, uReveal);
  gl_FragColor = vec4(col, alpha);
}
`;

export type FlickerScene = {
  /** Size of the picture's box in CSS px; the canvas is that plus `margin` all round. */
  resize(width: number, height: number): void;
  /** The picture changed (a new size was loaded). */
  refresh(): void;
  /** Pointer position over the picture (0–1, y up) and how far it moved, in px. */
  pointer(u: number, v: number, dx: number, dy: number): void;
  hover(on: boolean): void;
  /** Start the flicker-on, if it hasn't run. */
  reveal(): void;
  /** Flicker out; resolves when it's done. */
  exit(): Promise<void>;
  /** Run the animation only while the picture is on screen. */
  running(on: boolean): void;
  dispose(): void;
};

const REVEAL_S = 1.15;
const EXIT_S = 0.6;
const GLITCH_S = 0.16;

/**
 * `margin` is the room around the picture for it to bend into (CSS px); the
 * canvas covers the picture's box plus that much on every side.
 */
export function createFlickerScene(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  radius: number,
  margin: { x: number; y: number },
): FlickerScene {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  // A texture's size is fixed once it's on the GPU, so each version of the
  // picture the page loads (a bigger one after a resize) gets a new one.
  // The picture is copied into a 2D canvas first: uploading an <img> straight
  // to the GPU fails on some browsers (the texture comes out black).
  const makeTexture = () => {
    const copy = document.createElement("canvas");
    copy.width = image.naturalWidth;
    copy.height = image.naturalHeight;
    copy.getContext("2d")?.drawImage(image, 0, 0);
    const t = new THREE.CanvasTexture(copy);
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  };
  let texture = makeTexture();
  let textureSize = `${image.naturalWidth}x${image.naturalHeight}`;

  const uniforms = {
    uMap: { value: texture },
    uSize: { value: new THREE.Vector2(1, 1) },
    uRadius: { value: radius },
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uDrag: { value: new THREE.Vector2(0, 0) },
    uHover: { value: 0 },
    uReveal: { value: 0 },
    uExit: { value: 0 },
    uGlitch: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true });
  let geometry = new THREE.PlaneGeometry(1, 1, 48, 36);
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  const now = () => performance.now() / 1000;
  let frameId = 0;
  let on = false;
  let lastScroll = window.scrollY;
  let scroll = 0;
  const drag = new THREE.Vector2();
  const pendingDrag = new THREE.Vector2();
  let hoverTarget = 0;
  let revealAt: number | null = null;
  let exitAt: number | null = null;
  let exitDone: (() => void) | null = null;
  let nextGlitch = Infinity;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  const tick = () => {
    frameId = requestAnimationFrame(tick);
    const t = now();
    uniforms.uTime.value = t;

    const y = window.scrollY;
    scroll += (clamp(y - lastScroll, -40, 40) - scroll) * 0.12;
    lastScroll = y;
    uniforms.uScroll.value = scroll;

    drag.lerp(pendingDrag, 0.15);
    pendingDrag.multiplyScalar(0.55);
    uniforms.uDrag.value.copy(drag);
    uniforms.uHover.value += (hoverTarget - uniforms.uHover.value) * 0.08;

    if (revealAt !== null) {
      const r = clamp((t - revealAt) / REVEAL_S, 0, 1);
      uniforms.uReveal.value = r;
      if (r >= 1 && nextGlitch === Infinity) nextGlitch = t + 5 + Math.random() * 6;
    }
    // Now and then, a brief flicker, like a light that isn't quite right.
    if (t >= nextGlitch) {
      uniforms.uGlitch.value = 1;
      if (t >= nextGlitch + GLITCH_S) {
        uniforms.uGlitch.value = 0;
        nextGlitch = t + 6 + Math.random() * 8;
      }
    }
    if (exitAt !== null) {
      const e = clamp((t - exitAt) / EXIT_S, 0, 1);
      uniforms.uExit.value = e;
      if (e >= 1 && exitDone) {
        exitDone();
        exitDone = null;
      }
    }
    renderer.render(scene, camera);
  };

  return {
    resize(width, height) {
      const cw = width + margin.x * 2;
      const ch = height + margin.y * 2;
      renderer.setSize(cw, ch, false);
      camera.left = -cw / 2;
      camera.right = cw / 2;
      camera.top = ch / 2;
      camera.bottom = -ch / 2;
      camera.updateProjectionMatrix();
      geometry.dispose();
      geometry = new THREE.PlaneGeometry(width, height, 48, 36);
      mesh.geometry = geometry;
      uniforms.uSize.value.set(width, height);
      if (!on) renderer.render(scene, camera);
    },
    refresh() {
      const size = `${image.naturalWidth}x${image.naturalHeight}`;
      if (!image.naturalWidth || size === textureSize) return;
      textureSize = size;
      texture.dispose();
      texture = makeTexture();
      uniforms.uMap.value = texture;
      if (!on) renderer.render(scene, camera);
    },
    pointer(u, v, dx, dy) {
      uniforms.uMouse.value.set(u, v);
      pendingDrag.x = clamp(pendingDrag.x + dx, -30, 30);
      pendingDrag.y = clamp(pendingDrag.y - dy, -30, 30);
    },
    hover(onPicture) {
      hoverTarget = onPicture ? 1 : 0;
    },
    reveal() {
      if (revealAt === null) revealAt = now();
    },
    exit() {
      return new Promise<void>((resolve) => {
        if (!on) return resolve();
        exitAt = now();
        exitDone = resolve;
      });
    },
    running(next) {
      if (next === on) return;
      on = next;
      if (on) {
        lastScroll = window.scrollY;
        frameId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(frameId);
      }
    },
    dispose() {
      cancelAnimationFrame(frameId);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
    },
  };
}
