import * as THREE from "three";

/*
 * The WebGL side of FlickerImage: one picture drawn on a finely divided
 * plane, so its edges can move.
 *
 * - Near the cursor the picture's edge flutters, a few pixels at most, more
 *   while the cursor moves and settling when it stops; the inside barely
 *   moves, so the picture stays readable.
 * - Scrolling bows it a little, the middle lagging behind the edges.
 *
 * Loaded on demand (three.js is big), only where WebGL works and motion isn't
 * reduced; FlickerImage keeps the plain <img> underneath for everyone else.
 */

const VERTEX = /* glsl */ `
uniform vec2 uSize;
uniform float uTime;
uniform float uScroll;
uniform vec2 uMouse;
uniform float uHover;
uniform float uStir;
varying vec2 vUv;
varying float vNear;

void main() {
  vUv = uv;
  vec3 p = position;

  // Scrolling: a gentle bow, the middle lagging behind the edges.
  float across = 1.0 - pow(uv.x * 2.0 - 1.0, 2.0);
  p.y -= uScroll * across * 0.35;

  // Near the cursor the edge flutters; the inside hardly moves.
  vec2 d = (uv - uMouse) * uSize;
  float reach = 0.24 * min(uSize.x, uSize.y);
  float near = exp(-dot(d, d) / (2.0 * reach * reach)) * uHover;
  vec2 fromEdge = min(uv, 1.0 - uv) * uSize;
  float edge = mix(0.12, 1.0, 1.0 - smoothstep(0.0, 70.0, min(fromEdge.x, fromEdge.y)));
  float amount = near * edge * (1.5 + uStir * 4.5);
  p.x += sin(uTime * 6.0 + uv.y * 22.0) * amount;
  p.y += sin(uTime * 5.2 + uv.x * 19.0 + 1.3) * amount;
  vNear = near;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uSize;
uniform float uRadius;
uniform float uTime;
uniform float uStir;
varying vec2 vUv;
varying float vNear;

float hash(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec3 col = texture2D(uMap, vUv).rgb;

  // The faintest flicker in the light, only near the cursor.
  float frame = floor(uTime * 20.0);
  col *= 1.0 + (hash(frame) - 0.5) * 0.035 * vNear * (0.4 + uStir);

  // Rounded corners, and a hairline edge like the page's other cards.
  vec2 p = (vUv - 0.5) * uSize;
  float dist = roundedBox(p, uSize * 0.5, uRadius);
  float alpha = 1.0 - smoothstep(-0.75, 0.75, dist);
  float edgeLine = 1.0 - smoothstep(0.0, 1.5, abs(dist + 0.75));
  col = mix(col, col * 0.86, edgeLine * 0.7);
  gl_FragColor = vec4(col, alpha);
}
`;

export type FlickerScene = {
  /** Size of the picture's box in CSS px; the canvas is that plus `margin` all round. */
  resize(width: number, height: number): void;
  /** The picture changed (a bigger or smaller version loaded). */
  refresh(): void;
  /** Pointer position over the picture (0–1, y up) and how far it moved, in px. */
  pointer(u: number, v: number, moved: number): void;
  hover(on: boolean): void;
  /** Run the animation only while the picture is on screen. */
  running(on: boolean): void;
  dispose(): void;
};

/**
 * `margin` is the room around the picture for it to move into (CSS px); the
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

  // The picture is copied into a 2D canvas first: uploading an <img> straight
  // to the GPU fails on some browsers (the texture comes out black). A
  // texture's size is fixed once it's on the GPU, so each version of the
  // picture the page loads (a bigger one after a resize) gets a new one.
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
    uHover: { value: 0 },
    uStir: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true });
  let geometry = new THREE.PlaneGeometry(1, 1, 64, 40);
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);

  const now = () => performance.now() / 1000;
  let frameId = 0;
  let on = false;
  let lastScroll = window.scrollY;
  let scroll = 0;
  let hoverTarget = 0;
  let stirTarget = 0;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  let still = false;
  const tick = () => {
    frameId = requestAnimationFrame(tick);
    uniforms.uTime.value = now();
    const y = window.scrollY;
    scroll += (clamp(y - lastScroll, -40, 40) - scroll) * 0.12;
    lastScroll = y;
    uniforms.uScroll.value = scroll;
    uniforms.uHover.value += (hoverTarget - uniforms.uHover.value) * 0.08;
    // Moving the cursor stirs it up; it settles once the cursor stops.
    uniforms.uStir.value += (stirTarget - uniforms.uStir.value) * 0.1;
    stirTarget *= 0.9;
    // Nothing moving (no cursor near it, no scrolling): draw the flat picture
    // once and then nothing, to spare phones' batteries.
    const quiet = uniforms.uHover.value < 0.002 && Math.abs(scroll) < 0.05;
    if (quiet && still) return;
    if (quiet) {
      uniforms.uHover.value = 0;
      uniforms.uScroll.value = 0;
      scroll = 0;
    }
    still = quiet;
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
      geometry = new THREE.PlaneGeometry(width, height, 64, 40);
      mesh.geometry = geometry;
      uniforms.uSize.value.set(width, height);
      still = false; // resizing clears the canvas: draw it again
      if (!on) renderer.render(scene, camera);
    },
    refresh() {
      const size = `${image.naturalWidth}x${image.naturalHeight}`;
      if (!image.naturalWidth || size === textureSize) return;
      textureSize = size;
      texture.dispose();
      texture = makeTexture();
      uniforms.uMap.value = texture;
      still = false;
      if (!on) renderer.render(scene, camera);
    },
    pointer(u, v, moved) {
      uniforms.uMouse.value.set(u, v);
      stirTarget = clamp(stirTarget + moved / 60, 0, 1);
    },
    hover(onPicture) {
      hoverTarget = onPicture ? 1 : 0;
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
