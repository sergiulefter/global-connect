import { shell, tau, type Catalogue, type Point, type Projection } from "./globe-map";

// Only adjust the dotted shell. A slow interval after a still frame does
// not count, and a single delayed frame never changes the density.
export function createShell() {
  const levels: Point[][] = [];
  let slow = 0, penalty = 0;
  return (width: number, elapsed: number) => {
    slow = elapsed > 20 && elapsed < 100 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 8) {
      penalty = Math.min(2, penalty + 1);
      slow = 0;
    }
    const level = Math.min(2, (width < 768 ? 1 : 0) + penalty);
    return levels[level] ??= shell({ rows: 100 - 22 * level, columns: 196 - 44 * level });
  };
}

export function surface(ctx: CanvasRenderingContext2D, view: Projection, map: Catalogue, dots: Point[], opacity: number, batch = false) {
  const { cx, cy, radius: r, project, width, height, zoom } = view;
  const { white } = map;
  opacity *= 1 - view.interior;
  if (!opacity) return;
  ctx.globalAlpha = opacity;
  // The projected silhouette expands slightly faster than the equator.
  const rim = r / Math.sqrt(1 - view.lens ** 2);
  const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, rim * 1.08);
  shade.addColorStop(0, white + "03");
  shade.addColorStop(0.72, white + "06");
  shade.addColorStop(0.87, white + "12");
  shade.addColorStop(0.92, white + "32");
  shade.addColorStop(0.93, white + "10");
  shade.addColorStop(1, white + "00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = white;
  const dotScale = Math.sqrt(zoom);
  // Group the landing page's thousands of same-colour dots by opacity.
  // Keep the full projection and subpixel positions as the Globe turns.
  const paths = batch ? new Map<number, Path2D>() : null;
  const point = { x: 0, y: 0, z: 0 };
  for (const dot of dots) {
    if (!view.projectInto(dot, point, true)) continue;
    const { x, y, z } = point;
    if (x < 0 || x > width || y < 0 || y > height) continue;
    const light = (cx - x + cy - y) / r;
    const size = (1.48 + z * 0.48) * dotScale;
    const alpha = opacity * (0.62 - 0.29 * z + 0.18 * light);
    if (paths) {
      const bucket = Math.round(alpha * 64);
      let path = paths.get(bucket);
      if (!path) {
        path = new Path2D();
        paths.set(bucket, path);
      }
      path.rect(x - size / 2, y - size / 2, size, size);
    } else {
      ctx.globalAlpha = alpha;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  if (paths) {
    for (const [bucket, path] of paths) {
      ctx.globalAlpha = bucket / 64;
      ctx.fill(path);
    }
  }
  ctx.strokeStyle = white;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = opacity * 0.58;
  ctx.beginPath();
  ctx.arc(cx, cy, rim, 0, tau);
  ctx.stroke();
  // The orbit and its offset graduations use the same camera as the Brand markers.
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = opacity * 0.32;
  const orbit = map.orbitPoints.map(project);
  for (const scale of [1, 1.035]) {
    if (scale > 1) ctx.setLineDash([1, 6]);
    ctx.beginPath();
    for (const p of orbit) {
      ctx.lineTo(cx + (p.x - cx) * scale, cy + (p.y - cy) * scale);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}

export function arc(ctx: CanvasRenderingContext2D, a: Point, b: Point, color: string, alpha: number, weight: number) {
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = weight;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo((a.x + b.x) / 2 + (b.y - a.y) * 0.13, (a.y + b.y) / 2 - (b.x - a.x) * 0.13, b.x, b.y);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
