import { clamp, initialCamera, projection, shell, tau } from "./globe-map";

// Keep the same perspective and tilt as the catalogue with fewer dots
// so the individual rows are still legible inside the send button.
const dots = shell({ rows: 8, columns: 16, waveHeight: 0 });

export function animateComposerGlobe(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const camera = initialCamera();
  const size = canvas.width;
  ctx.fillStyle = getComputedStyle(canvas).color;
  let frame = 0;
  let last = performance.now();

  function paint(now: number) {
    camera.yaw += tau * clamp(now - last, 0, 50) / 7200;
    last = now;
    const view = projection(size, size, camera, false);
    const scale = size * 0.43 / view.radius;
    ctx.clearRect(0, 0, size, size);
    for (const dot of dots) {
      const { x, y, z } = view.project(dot);
      const depth = clamp(z + 0.3, 0, 1);
      ctx.globalAlpha = 0.2 + 0.8 * depth;
      ctx.beginPath();
      ctx.arc(size / 2 + (x - view.cx) * scale, size / 2 + (y - view.cy) * scale,
        size * (0.023 + 0.022 * depth), 0, tau);
      ctx.fill();
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    last = performance.now();
    paint(last);
  }
  syncMotion();
  reduced.addEventListener("change", syncMotion);
  return () => {
    cancelAnimationFrame(frame);
    reduced.removeEventListener("change", syncMotion);
  };
}
