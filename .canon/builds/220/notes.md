Start: index.html
Packs: clear-picture, plain-words, ships-log, phone, static-page

# Notes

`bench.js` is the bench, `index.html` shows the four examples. `examples.json` and `examples/` are copied unchanged. `fonts/` is from Ship’s log, with the licences.
To look at it, serve this folder (`npx serve` or `python3 -m http.server`) and open the address.

- The bench’s height is its element’s. Where `height:100%` doesn’t give that (a min-height, flexing), a height in px is set, and looked at again when the element or the screen changes size.

- While the opening show runs, a press holds it, and it ends when the press has reached what lies under it.

- After `update`, the first thing in view is held where it was for three seconds, because the words follow a moment later. A press ends that. The show at the beginning goes on over an `update`.

## Packs

- Named by the page: Clear picture, Plain words. Named by App: Ship’s log, Phone.
- Chosen by me: Static page, for `index.html`.
- Quiet tool is named no longer. Nothing of it was in the bench.

## What I decided

What was decided about dark windows and short elements is also in `decided.jsonl`.

- **One group, one picture.** Sheets with the same meaning are drawn with the same picture, for group 0 the original's. Otherwise four drawings of the same duck would look like four opinions. The cards show the picture and answer that one builder of the group really gave.
- **Where a sheet lies.** Each cut-out lies on the original's place, made smaller if it is much larger than that. It sways towards where the builder really had it, as far as the thing is loose. The largest group stays put.
- **Nothing to compare with** (`now` is `null`): the sheets are grey and not red, because red means "doesn't match".
- **Words** are compared word by word. If two answers have too little in common, they lie on each other whole. Of several answers with one meaning, the one closest to the others is shown.
- **Steps** count as the same if most of their words are, and their numbers and "not"s all are.
- **In the dark** the sheets are dark and the inks on them light, and together they are white. The original's pictures keep their own colours, at rest and on the cards. They are cut-outs from a light page, so what has come to rest has that light under it, block by block where the picture has something. When all of it has, the whole sheet is light, as the original is. A picture that is pale on nothing gets none.
- **A short element** (under 400 high, or under 300 from 720 wide) has only the wave, the sheets and the buttons under the page. The sentence, the colour key and the wave's two ends are left out. Under 170 high it is one row, and if it is also narrow, the single sheets, Shake and the page's name are left out too; a drag on the page still pulls. Many sheets move along sideways in their own place.
- **Pulling and shaking.** Dragging sideways moves what is loose, and further on the whole sheet comes off. The small sheets below do the same for one builder. There is a Shake button, and shaking a phone works where the browser tells the page about it.
- **`touched` for a line** has its number, and an empty list when the line is touched again or the words are closed. `show` doesn't call it.
- **Deciding** is only possible at today's round. Afterwards the thing goes on swaying and says that it was decided, until a new round has asked about it.
- **"Who is right?"** is asked only when all builders agree on something else than what is there.
- **The show at the beginning** runs until somebody touches a bench, and not again until the browser page is loaded anew. Nothing is stored.
- In `index.html` a chosen sentence becomes the last line of the example, until one leaves it.

## Wrong, missing or impossible in the pages

- Older rounds name today's lines, and nothing says which lines existed then. So the bench shows when a line began to hold something, and not when it was written.
- No example has a thing that is still and red today. I tried that with invented data.
- Static page wants a page that opens as a file. Browsers refuse modules there, and `bench.js` has to be one. `index.html` then says what to do.

## Lines that aren't quite true

- "Each builder's sheet in red": not where there is no original, see above.
- "A thing that no line holds says so": when more than three on the paper are like that, they have only a ring, and one sentence below explains it. Touching one says it in words.
- "What they have in common is there once and sharp": not when it is only a few words.
- "Understands in ten seconds": nobody who doesn't know Canon has tried it.

## Seen and left

- `b.show()` during the opening show leaves the knob of the wave where it was, though the page shows today.
- In a dark window, a loose sheet that drifts over the light under a neighbour at rest can't be seen there.

## Not tried

- Only Chromium was used, with simulated touch and simulated shaking. No real phone, no Safari or Firefox, no screen reader.
- The buzz while shaking was not felt by anybody.
- Tried in the window part with the keeper and picture parts and a stand-in for Work, with a round written from the examples. No AI was asked, so the reader and the builders are untried.
- Short elements and dark windows were tried in Chromium only, on the four examples and on invented data with ten builders. A dark original, with pale pictures on nothing, was not tried.
- The window keeps its own colours around the bench, so the bench is a white (or dark blue) field in a cream (or grey) window.
- Tried up to 60 things, 10 builders and 30 rounds: the slowest picture while sliding took 57 ms (before Ship’s log, not measured again).
