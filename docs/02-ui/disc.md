# The Disc

The view on the Ask screen that places the answer in space, beside the
result list. It shows the same answer as the cards (`design-system.md`,
rule 5). Shown from 1024 px wide. Data: the Opportunities, `hidden` and
`anchor` from `POST /api/opportunities`, and `talents` and `divisions` from
`/api/meta`. No other request.

## What a position means

The Disc is read at a glance, like a map with fixed directions.

- **Sector = Division.** One sector per Division in `/api/meta` order,
  spread evenly around the Disc, leaving a gap at the front for the ring
  names. Each sector has a thin arc on the rim in its Division colour and
  its name outside the rim.
- **Ring = place in the list.** Three rings: places 1–3 near the centre,
  4–6 in the middle, 7–10 on the outside. Ring names are written in the
  front gap.
- **Centre = the Anchor,** or the question when there is no Anchor.
- **Rim = the rest of the catalogue.** Every Talent that is not in the
  answer and is not the Anchor sits as a small dim sphere on the outer band
  of its Division's sector. No label. On hover it grows and shows "{name} ·
  {type}". It shows what the Engine chose from.
- A one-line key above the Disc says this in words (sector, ring, size,
  rim).

Each Talent appears once, even when it is in several groups: in its own
Division's sector, on the ring of its best place. Inside a sector and ring,
the best place sits nearest the sector's centre line.

## Spheres

- Each Talent in the answer is a sphere, not a flat circle: a radial
  gradient of its Division colour, lit from top left, with a small
  highlight and a soft shadow on the Disc. Inside: the initials, `text`
  with a thin dark outline, readable on every Division colour.
- **Size = Reach**, on a fixed log scale: 10,000 → 0.8, 10,000,000 → 1.3
  times the base size (base radius 18 px). Unknown Reach = 0.8. The scale
  is fixed, not relative to the answer, so a Talent has the same size in
  every answer. The range is kept small so size never competes with the
  ring.
- An External Talent has a dotted ring outside its sphere.
- The name label sits next to the sphere.
- Not active: spheres at .55 opacity (solid enough that the Disc does not
  show through). Active: full opacity, lifted, with a light pool under it.

## Connection Paths

For the active Opportunity, each of its Connection Paths is drawn as an arc
that lifts off the Disc between the two Talents:
- distance 1: a solid arc with a pill naming the Project;
- distance 2: two arcs through the via Talent (a small diamond and a pill
  with the via name when that Talent is not on the Disc);
- none: a dotted line that fades in.

Arcs are drawn with a gradient from one Division colour to the other. The
path draws in when the Opportunity becomes active (`design-system.md`,
"Effects").

## Depth (2.5D, no 3D library)

- The Disc plane is a CSS 3D layer: perspective 1200 px,
  `rotateX(tilt) rotateZ(yaw)`. Spheres and labels stay upright and are
  placed by projecting with the same formula in code:
  `y3 = v·cos T − h·sin T`, `z3 = v·sin T + h·cos T`, scale `P / (P − z3)`.
- **Tilt adapts to the stage:** 54° when the stage is wide (height / width
  ≤ 0.6), 38° when it is narrow (≥ 1), linear between. A narrow stage is
  seen more from above, so the Disc uses the height.
- **The radius** is the largest for which the rim, the sector names and a
  lifted sphere at the back all fit inside the stage (binary search).
- **Parallax:** the camera follows the pointer by at most 7° yaw and 4°
  tilt, critically damped; the animation loop stops when it has arrived.

## Nothing overlaps (`design-system.md`, rule 6)

- **Spheres:** inside a sector the angle between neighbours grows in steps
  of 2° until projected spheres are at least two radii plus 10 px apart
  (perspective squeezes distances at the back).
- **Labels:** priority Anchor, then the active Opportunity, then the rest.
  Each label tries fixed candidate positions in order and takes the first
  free one. A label that must show takes the least-overlapping one; an
  optional label is hidden. Spheres, pills and catalogue spheres are
  obstacles.
- **Pills on paths:** tried above the arc's top, beside it, then at two
  other points of the arc, at 10, 34 and 58 px.

## Interaction

| Event | Result |
|-------|--------|
| Hover a sphere or a list row | Preview: that Opportunity is active (light, path, lifted spheres); the row and the sphere highlight together |
| Click a sphere or a row | Pin it: it stays active until released or another is pinned |
| "Open detail" next to the pinned Opportunity | Opens the card detail panel |
| Hover a catalogue sphere | It grows and shows "{name} · {type}" above everything |
| New answer | New spheres fly in from the centre; the path draws after .18 s |

Top left of the stage: the key, and the active Opportunity (place, names,
score, "Release", "Open detail").

## Done means

1. Each Division of the Dataset has its own sector and colour; no
   Division name or colour is written in the code of the Disc.
2. At 1440×900 and 1024×768: no label, pill or sphere covers another, in
   `people`, in `groups` with 3 members and with the detail panel open.
3. A Talent has the same sphere size in two different answers.
4. Everything the Disc shows about an Opportunity is also in its card or
   detail panel.
5. With "reduce motion" on, spheres and paths appear without movement and
   there is no parallax.
