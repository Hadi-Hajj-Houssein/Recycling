# EcoCollect design system

The rules every page follows. A file in `pages/` may override them for one page.

**Where this came from.** Built with the `frontend-design` and `ui-ux-pro-max` skills. `ui-ux-pro-max` has no entry for recycling: its two automatic palettes (purple, then blue) and its fonts (Inter, Outfit) did not fit, so colour and type were chosen for this product instead. Its scroll-story structure, layered depth style, GSAP patterns and accessibility rules are used below.

## Idea

One bottle, from the street at night to the morning after. Time of day is the system: grey and dark before collection, green and light after it. Colour is earned, so grey means "not collected yet" and green glass means "collected".

## Colour

| Name | Hex | Use |
|---|---|---|
| Asphalt | `#0D1113` | Night scenes, text on light |
| Concrete | `#9AA5A6` | Uncollected things, quiet text on dark |
| Bottle | `#0D3B2A` | Headlines and text on light |
| Glass | `#1F7A4D` | Collected, success, links on light |
| Morning | `#E3EDE3` | Page background, day scenes |
| Beacon | `#FFB02E` | The one main action. Always with Asphalt text |

Beacon is the amber light on a collection lorry. It appears once per view, on the main action only. Material colours for charts stay as they are, because they were checked for colour blindness.

Text contrast is 4.5:1 or more. Text is never placed on a busy picture without a shade behind it.

## Type

- **Display:** Mozilla Headline at 75% width, weight 550. Headlines and page titles only. Numbers use Instrument Sans.
- **Text:** Instrument Sans 400, 500 and 650. Body 1rem / 1.5, up to 65 characters a line.
- Scale: .875, 1, 1.25, 1.6, 2.2, 3.4rem, then fluid sizes for scenes. The root size grows with the screen, so 4K stays readable.
- Sentence case. No small capitals above headings, no single coloured word in a headline.

## Space and shape

- Steps: .25, .5, .75, 1, 1.5, 2, 3, 4.5, 7rem.
- Buttons are full pills, 3.4rem high on scenes and 2.75rem in the app. Nothing else is a pill.
- Fields have .5rem corners. Panels have 1rem corners and no shadow; they stand out by colour. Only dialogs and the example ticket float, with a soft green shadow.
- Lists are lists with dividers. Cards are used only for things a person can open or choose, never as a grid of equal boxes.

## Parts

- **Main button:** Beacon with Asphalt text. Hover grows to 1.03, press shrinks to .97.
- **Second button:** outline in the text colour. **Danger:** red text and outline, filled only in the confirm step.
- **Fields:** label above, help below, error below in words with a red edge. Never a placeholder as the only label.
- **Status:** a word and a shape, never colour alone.
- **Loading:** grey shapes in the final layout. **Empty:** one sentence and the next action.
- **Focus:** 3px outline with a gap, always visible.

## Motion

- Scenes: GSAP ScrollTrigger tied to the scroll, each homepage scene stays on screen while its part of the story plays.
- One entrance per scene. No fade-up on every section.
- App: 150 to 300 ms, only in answer to an action. Booking success is the one big moment.
- Ease out: `cubic-bezier(.16, 1, .3, 1)`.
- Phones get fewer layers and no pointer effects. With reduced motion, every scene shows its finished state.
- Animate only transform and opacity.

## Pictures

Scenes are rendered from our own 3D models, not stock photos: 3840 px wide for large screens, 1920 px for laptops, and a separate tall picture for phones. WebP or AVIF.

## Not allowed

Purple gradients, emoji icons, equal card grids, invented numbers, reviews or partner logos, and any name other than EcoCollect.
