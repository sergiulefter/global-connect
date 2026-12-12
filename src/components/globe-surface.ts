import { tau, type Catalogue, type Point, type Projection } from "./globe-map";

export function surface(ctx: CanvasRenderingContext2D, view: Projection, map: Catalogue, dots: Point[], opacity: number) {
  const { cx, cy, radius: r, project, width, height, zoom } = view;
  const { white } = map;
  opacity *= Math.max(0, 1 - (zoom - 1) * 1.24);
  if (!opacity) return;
  ctx.globalAlpha = opacity;
  const shade = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.2);
  shade.addColorStop(0, white + "05");
  shade.addColorStop(0.57, white + "00");
  shade.addColorStop(0.78, white + "00");
  shade.addColorStop(0.825, white + "23");
  shade.addColorStop(0.835, white + "0c");
  shade.addColorStop(1, white + "00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = white;
  for (const dot of dots) {
    const { x, y, z } = project(dot);
    if (x < 0 || x > width || y < 0 || y > height || z < view.lens) continue;
    const light = (cx - x + cy - y) / r;
    const size = (1.25 + z * 0.52) * Math.sqrt(zoom);
    ctx.globalAlpha = opacity * Math.max(0.04, 0.48 - 0.24 * z + 0.17 * light);
    ctx.fillRect(x, y, size, size);
  }
  ctx.strokeStyle = white;
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = opacity * 0.32;
  ctx.beginPath();
  ctx.arc(cx, cy, r / Math.sqrt(1 - view.lens ** 2), 0, tau);
  ctx.stroke();
  // The orbit and its offset graduations use the same camera as the Brand markers.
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
