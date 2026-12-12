# The Disc

## Globe (default projection)

Project a sphere onto Canvas 2D with a fixed map and depth
ordering. The tilted Disc below is the alternative projection after a Query.
Both read the same API responses and share the active Opportunity.

- On entry to Explore at all widths, centre the Globe behind a dark mask. Keep
  the catalogue and its links turning slowly behind the Composer. The
  canvas is decorative, outside the tab order and hidden from assistive
  technology. Omit the Division legend, gesture hints and camera controls
  apart from pause and resume. With reduced motion, show a still Globe
  and omit the pause button.
- When browsing begins, remove the mask and stop automatic rotation at
  the current orientation. Centre the projection in the space above the
  Composer, shrinking the sphere to fit when needed. Preserve camera
  zoom and orientation as the dock changes height. Animate the available
  height, keeping the drawing buffer stable during the transition so the
  globe remains spherical. Enable
  the camera, labels, hover and Anchor selection without a Query.
  Reset returns to the masked homepage. Search and Edit have interactive
  Globes from 1024 px and keep their own reset behaviour.
- A dotted shell encloses the catalogue. Each Division occupies a longitude
  band. Distribute Talents throughout its volume at reproducible depths.
  Distribute Projects through the interior, offset towards their participants.
  Depth is a spatial aid and implies no ranking. Brands orbit as squares.
  Use diamonds for Projects. Talent portraits use Division-coloured rims and
  the Reach scale below, with dotted outlines for External Talents. Use local
  demo assets only. Show Talent markers once the portrait is ready. Use
  neutral initials only if the local image is missing or fails to load.
- Use perspective throughout. Zoom moves the focus from the near side
  through the centre and beyond the far edge. Zoom has no upper stop.
  Keep the viewing direction, Query and active Opportunity. Once the Globe
  leaves the view, keep the stage clear until the user zooms out or resets.
  Near points grow and move faster than distant ones. At the starting
  zoom, emphasize the dotted surface and rim while keeping Project links
  clearly visible without hover.
  As the camera moves in, fade the shell and Brand orbit while bringing
  the branching links at the focal depth into sharper focus. Reverse this balance
  at the same depths on the way out. Keep hover and Connection Paths clear
  throughout. Fade the foreground as the focus passes it.
  Reveal more names where they fit. Keep the Header, Composer and camera
  controls fixed.
- Keep the branching links from Projects to participating Talents and
  Brands in both views. Vary their intensity with depth. In browsing and search, hover lights up
  the relevant Projects and participants. Selecting a catalogue entity
  sets that Anchor.
- Whenever Explore gives way to search, return to 1× zoom with no pan,
  keeping the current orientation. Start this transition when the result
  list opens, regardless of how the Query started. Further changes within
  search preserve zoom and pan. Keep the same map throughout. Highlight each
  returned Talent once at its catalogue point, even on the far side.
  Keep rear highlights smaller with a visible rim, label and dashed link
  to the Query title above the Globe. Emphasize the active Opportunity.
  A Talent in several groups uses the active rank when applicable and
  otherwise the best rank. All groups remain selectable from the list.
  Where portraits would overlap, use a short leader to the exact point.
- Detail dims unrelated data and traces the active Connection Paths
  through Projects and any via Talent at their existing locations.
  The numbered rank selector below the sphere is a fixed control.
  Full names are in the detail panel.
- Hover, pin and open follow the list. The Anchor select and cards provide
  keyboard equivalents. Drag on two axes, wheel or pinch to zoom through
  the Globe, or use camera buttons and arrow keys. Smooth wheel and pinch
  motion and amplify the pinch distance change by about a third. While
  zoomed, hold Shift and drag or use Shift with the arrow keys to pan. Reset with the button, 0 or a
  double-click on empty space. Disable automatic rotation, inertia and
  transitions under reduced motion.
- Prioritize active labels, then ranks, then catalogue labels. Favour
  already visible catalogue markers. In Explore, centre each name directly
  below its marker at every zoom. Reserve space for visible portraits and
  their names before placing other markers. If the space underneath is blocked
  or off screen, fade the name out and bring it back in the same position
  when clear. In results, keep names on the same side while they fit and
  allow a short slide along that side to avoid a collision. Fade the old
  name completely before changing sides or making a large correction.
  Leave a small clearance before showing hidden items again.
  Fade catalogue markers over 160 ms
  and names over 240 ms, including when a portrait leaves the view.
  Hover highlights the portrait immediately and adds its type where it
  fits without moving the name or hiding unrelated labels. Only visible
  targets can be selected. Skip transitions under reduced motion.
  Full names remain available through the Anchor select and cards.

Done means the catalogue works without a Query, all links have a source,
highlights follow catalogue points at every depth, zoom reveals interior
links and continues past the Globe without turning the camera, the title
follows the answer, and switching projections
preserves the Query and active card. The following rules and checks describe
the tilted projection.

## Tilted Disc

The view on the Ask screen that places the answer in space, beside the
result list. It shows the same answer as the cards (`design-system.md`,
rule 5). Shown from 1024 px wide. Data: the Opportunities, `hidden` and
`anchor` from `POST /api/opportunities`, and `talents` (with their Reach)
and `divisions` from `/api/meta`. No other request.

## What a position means

The Disc is read at a glance, like a map with fixed directions.

- **Sector = Division.** One sector per Division in `/api/meta` order,
  spread evenly around the Disc, leaving a gap for the ring names between
  the last sector and the first. Each sector has a thin arc on the rim in its Division colour and
  its name outside the rim.
- **Ring = place in the list.** Three rings: places 1–3 near the centre,
  4–6 in the middle, 7–10 on the outside. Ring names are written in that
  gap.
- **Centre = the Anchor,** or the question when there is no Anchor. A low
  round socle stands exactly on the centre of the Disc, the same for every
  kind of Anchor. On its top face a monochrome icon for the kind is
  engraved (Talent, Project, Brand, Genre, Audience Segment, the question);
  the Talent icon is a generic head-and-shoulders mark, never a likeness.
  The socle carries no name and no colour: the Anchor's kind and name are
  written in the scene legend (below). So only Talents appear as spheres. Before the first answer the socle is empty.
- **Background = the rest of the catalogue.** Every Talent that is not in
  the answer and is not the Anchor is a small, dim sphere standing low in
  its Division's sector, spread evenly but at random over the whole sector
  (from just outside the socle to the rim): each takes, among a few random
  candidates, the one farthest from the spheres already placed (the
  answer first), so they never clump and never touch. The random draw has
  a fixed seed per Division, so the same answer always gives the same
  picture. **Size = Reach** on the same fixed log scale, at .55 of the
  size of an answer sphere; .32 opacity (.15 while the card detail is
  open). No label at zoom 1; on hover the sphere lights up and
  "{name} · {type}" shows above everything. So the whole catalogue is
  always on the Disc, in the background, and the answer stands out.
- A one-line key above the Disc says this in words (sector, ring, size,
  background).

Each Talent appears once, even when it is in several groups: in its own
Division's sector, on the ring of its best place. Inside a sector and ring,
the best place sits nearest the sector's centre line.

## Spheres

- Each Talent in the answer is a sphere, not a flat circle: a radial
  gradient of its Division colour, lit from top left, with a small
  highlight. Nothing is written inside it; the name is the label beside it.
- A thin stem in the Division colour drops from the bottom of the sphere to
  the plane and ends in a small dot, so the eye reads where the sphere
  stands on the Disc. No shadow blobs.
- **Size = Reach**, on a fixed log scale: 10,000 → 0.8, 10,000,000 → 1.3
  times the base size (base radius 18 px). Unknown Reach = 0.8. The scale
  is fixed, not relative to the answer, so a Talent has the same size in
  every answer. The range is kept small so size never competes with the
  ring.
- An External Talent has a dotted ring outside its sphere.
- The name label sits next to the sphere.
- Not active: spheres at .8 opacity, well above the background. Active: full opacity, lifted, with a light pool under it.
  While the card detail is open (focus mode): spheres outside the active
  Opportunity and its Connection Paths dim to .24 opacity and hide their
  labels, so the active path and its Project pills stay unobstructed.

## Connection Paths

For the active Opportunity, each of its Connection Paths is drawn as an arc
that lifts off the Disc between the two Talents:
- distance 1: a solid arc with a pill naming the Project;
- distance 2: two arcs through the via Talent (its name beside it;
  `{name} · {type}` appears only on hover); a via Talent has a thin diamond
  outline around its sphere;
- none: a dotted line that fades in.

A Talent of an active path that is in the background (not in the answer)
rises from its low place to the height of the answer, at full size and
opacity; when the
path is no longer active it sinks back, in the same .24 s as the other
spheres.

Arcs are drawn with a gradient from one Division colour to the other. The
path draws in when the Opportunity becomes active (`design-system.md`,
"Effects").

## Depth (2.5D, no 3D library)

- The Disc plane is a CSS 3D layer: perspective 1200 px,
  `rotateX(tilt) rotateZ(yaw)`. Spheres and labels stay upright and are
  placed by projecting with the same formula in code:
  `y3 = v·cos T − h·sin T`, `z3 = v·sin T + h·cos T`, scale `P / (P − z3)`.
- **Tilt adapts to the stage:** 54° when the stage is wide (height / width
  ≤ 0.6), 38° when it is narrow (≥ 1), linear between. The width counted is
  the stage width less the room of the sector names on both sides. A narrow stage is
  seen more from above, so the Disc uses the height.
- **The radius** is the largest for which the rim, the sector names and a
  lifted sphere at the back all fit inside the stage (binary search). The
  room kept for a sector name is its measured width. When writing the
  names on two lines gives a radius at least 10 % larger (a narrow stage),
  they are written on two lines. The top of the free area is just under the
  scene legend, whose height depends only on the stage width (its lines do
  not wrap with the content), so the Disc never resizes on hover.
- **Camera turn:** the map never changes; the viewpoint does. When a new
  answer arrives and when an Opportunity is pinned or opened, the camera
  turns (yaw) until the middle of the sector of the active Opportunity's
  first member faces the front, by the shortest way, critically damped
  (about 1.2 s). Hover does not turn it. Under "reduce motion" the turn is
  immediate.
- **Parallax:** the camera follows the pointer by at most 7° yaw and 4°
  tilt, critically damped; the animation loop stops when it has arrived.

## Nothing overlaps (`design-system.md`, rule 6)

- **Background spheres** are not obstacles for labels at zoom 1 (a label
  may pass over the dim background); from the semantic zoom on they are.
- **Spheres:** inside a sector the angle between neighbours grows in steps
  of 2° until projected spheres are at least two radii plus 10 px apart
  (perspective squeezes distances at the back).
- **Labels:** priority the active Opportunity and every Talent on its
  Connection Paths (these must show, also while the card detail is open),
  then the rest. Each label tries fixed candidate positions in order and
  takes the first free one. A label that must show takes the
  least-overlapping one; an optional label is hidden. Spheres, pills,
  sector names and the socle are obstacles.
- **Pills on paths:** tried above the arc's top, beside it, then at two
  other points of the arc, at 10, 34 and 58 px.

## Interaction

| Event | Result |
|-------|--------|
| Hover a sphere or a list row | Preview: that Opportunity is active (light, path, lifted spheres); the row and the sphere highlight together |
| Click a sphere or a row | Pin it: it stays active until released or another is pinned. While the card detail is open, clicking another sphere opens that Opportunity's detail directly |
| Double-click a sphere or a row | Opens the card detail panel |
| "Open detail" next to the pinned Opportunity | Opens the card detail panel |
| Hover a catalogue sphere | It lifts slightly, lights up with an outer ring and shows "{name} · {type}" above everything (inactive before the first answer) |
| Click a catalogue sphere | Sets that Talent as the Anchor ("Start from"), updating the Query as when chosen in the Anchor select (inactive before the first answer) |
| New answer | Every sphere glides from where it was to its new place (about .6 s): a Talent chosen from the background rises and moves to its ring, one that leaves the answer sinks back into the background; a sphere that was not on the Disc flies in from the centre; the path draws after .18 s |
| Drag on the Disc (from 4 px of movement; not a click) | Turns the camera (yaw) with the pointer; on release it keeps turning and slows down (inertia, about .6 s). Under "reduce motion": no inertia |
| Mouse wheel (or pinch) over the stage | Zoom from 1 to 3 times, about 28 % per wheel step, towards the pointer: the point under the pointer stays under it |
| "Reset view" button, the 0 key (outside a text field) or a double-click on an empty spot | Zoom 1, no pan, the camera turns back to the active sector |

When the active Opportunity changes, nothing jumps: each sphere eases its
height, opacity and light pool, and the lit sector its light, in about
.24 s (motion "base"); the new path draws in over .35 s. Under "reduce
motion" the change is immediate.

Top left of the stage, the scene legend, once an answer is shown: the
centre line (the Anchor's kind and name, with a dot in its Division colour
when it is a Talent; or "The question"), the key, and the active
Opportunity (place, names, score, "Release", "Open detail").

## Exploring

Drag and zoom change only the viewpoint, never the map; positions keep
their meaning. Zoom and pan are applied to the projected positions, so
spheres and arcs grow with the zoom while text keeps its size. The view
never pans so far that the centre of the Disc leaves the stage. Zoomed
in, the drawing fades out under the scene legend instead of running
beneath its text. The "Reset view" button appears at the top right of the
stage only when the view differs from the default (zoomed, panned or
turned by hand). A new answer, a pin or an opened detail turns the camera
to the active sector as before; they do not reset the zoom.

**Semantic zoom.** From zoom 1.2 to 1.5 the names of the catalogue spheres
fade in, in `text-subtle`, where they do not overlap anything (they are
the last labels placed). The answer, its labels and its paths keep
priority at every zoom.

## Starting values (not fixed)

What the prototype ended with after tuning at 1440×900 and 1024×768. They
save trial and error; they are not requirements. Change any of them when
the result is better, as long as "Done means" below still holds. Sizes are
in px at scale 1.

| What | Value |
|------|-------|
| Stage margins kept free | top: 16 under the scene legend (92 before the first answer), bottom 150 (Composer dock), sides 24 |
| Room for labels outside the rim | 16 |
| Rim beyond the outer ring | 26; sector names 36 outside the outer ring |
| Rings, as a fraction of the radius | .36 (places 1–3), .60 (4–6), .82 (7–10) |
| Background spheres | radius .55 of an answer sphere; height 8; opacity .32 (.15 while the card detail is open), full on hover or on a path; placed between .24 and .95 of the radius, 3° inside the sector edges; best of 24 random candidates; kept 1.6 × the two radii + 8 from answer spheres (the tilt squeezes depth) |
| Socle | radius .13 of the radius (22 to 34), height 9; top face `raised` to `panel`, edge `line-strong`; icon `text-muted`, engraved with a `stage` line .8 px under it |
| Spread inside a sector | 108° in all, at most 40° between two spheres, then grown until they do not touch |
| Sphere radius | base 18 (× .8 to × 1.3 by Reach, log10 of Reach from 4 to 7) |
| Narrow stage | below a radius of 300, sphere radius and height above the Disc are multiplied by radius / 300, at least .6, so spheres never touch the socle or each other |
| Height above the Disc | 42; active 54 |
| Labels and pills | gap 6, label height 18, pill height 24, pill side padding 9 |
| Sphere shading | radial gradient, focus at 34 % / 28 %; stops 0 %, 24 %, 72 %, 100 % = Division colour mixed 60 % with `text`, 48 % with `raised`, 30 % and 14 % with `stage`; highlight ellipse `text` at .7 fading to 0; 1 px outline in the Division colour |
| Stem | 1 px, Division colour at .45 (.9 when active); foot dot radius 2 |
| Arcs | rise = min(110, .45 × distance); 2.25 px line with a 7 px blurred glow under it; dotted "none" line 1.5 px, dash 4 6; travelling pulse a 3.2 px dot |
| Light pool | Division colour at .42, soft radial |
| Camera | perspective 1200; tilt 54° (wide) to 38° (narrow); parallax 7° yaw, 4° tilt; follow speed 7 per second |
| Inactive spheres of the answer | .8 opacity |

## Done means

1. Each Division of the Dataset has its own sector and colour; no
   Division name or colour is written in the code of the Disc.
2. At 1440×900 and 1024×768: no label, pill or sphere covers another, in
   `people`, in `groups` with 3 members and with the detail panel open.
3. A Talent of the answer has the same sphere size in two different
   answers.
4. Everything the Disc shows about an Opportunity is also in its card or
   detail panel.
5. With "reduce motion" on, spheres and paths appear without movement and
   there is no parallax.
6. Drag turns the Disc, the wheel zooms towards the pointer, and Reset
   (button, 0, double-click on an empty spot) returns to the default view;
   at zoom 2 the catalogue names show where they fit and no name overlaps
   another.
7. Clicking a catalogue sphere sets that Talent as the Anchor and updates
   the results; answer spheres keep pin on click and detail on double-click.
