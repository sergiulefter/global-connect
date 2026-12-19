# Globe

The Globe is the only spatial view. Project the catalogue onto Canvas 2D
with a fixed map and depth ordering. Ask and Edit use the same positions.
The Globe follows the active Opportunity on Ask.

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
- Behind the full-screen conversation the Globe is decorative: masked,
  centred at 65 % of the width, at 1× zoom, turning slowly, without title,
  controls or clicks. Switching layouts keeps its orientation and never
  interrupts its rotation. On return, frame the current answer again, then
  ease the rotation to rest where results need a still Globe.
- A dotted shell encloses the catalogue. Each Division occupies a longitude
  band. Distribute Talents throughout its volume at reproducible depths.
  Distribute Projects through the interior, offset towards their participants.
  Depth is a spatial aid and implies no ranking. Brands orbit as squares.
  Use diamonds for Projects. Talent portraits use Division-coloured rims and
  a fixed logarithmic Reach scale (0.8 at 10,000 or unknown, 1.3 at
  10,000,000, clamped). External Talents have dotted outlines.
- Reserve a circular Skeleton for each visible portrait. It has no name or
  click target until ready. Load the Talent Anchor and ranked Talents first,
  then the visible catalogue. Use the local 96 px crop for browsing and
  upgrade to 256 px for highlights and zoom. Keep the smaller crop visible
  during upgrades. Use neutral initials only when no crop is available.
- Target 60 FPS during rotation and interaction. Adapt the dotted shell
  density to the viewport and frame budget. Preserve catalogue positions,
  labels, links, hit targets and camera speed at every density.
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
- Hover follows the list. A click on a ranked portrait toggles pinning
  and a double-click opens detail. With detail open, a single click
  switches to the selected Opportunity. A single activation of a ranked
  card pins and opens it. The Anchor select and cards provide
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
follows the answer and all selections remain available from the list or Anchor select.

For Projects the rank and active state belong to Project markers.
Keep the Talent Anchor and the actual Connection Paths in detail.
