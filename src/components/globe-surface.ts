import { tau, type Catalogue, type Point, type Projection } from "./globe-map";

export function surface(ctx: CanvasRenderingContext2D, view: Projection, map: Catalogue, dots: Point[], opacity: number) {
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
  for (const dot of dots) {
    const { x, y, z } = project(dot);
    if (x < 0 || x > width || y < 0 || y > height || z < view.lens) continue;
    const light = (cx - x + cy - y) / r;
    const size = (1.48 + z * 0.48) * dotScale;
    ctx.globalAlpha = opacity * (0.62 - 0.29 * z + 0.18 * light);
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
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
  for (const scale of [1, 1.035]) {
    if (scale > 1) ctx.setLineDash([1, 6]);
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const p = project(map.orbit(i * tau / 240));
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

export function sphere(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, white: string, external?: boolean) {
  const pool = ctx.createRadialGradient(x, y, 0, x, y, r * 3.8);
  pool.addColorStop(0, color + "9a");
  pool.addColorStop(1, color + "00");
  ctx.fillStyle = pool;
  ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  const fill = ctx.createRadialGradient(x - r * 0.3, y - r * 0.36, 0, x, y, r);
  fill.addColorStop(0, white);
  fill.addColorStop(0.6, color);
  fill.addColorStop(1, color + "99");
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (external) {
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, tau);
    ctx.setLineDash([2, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
