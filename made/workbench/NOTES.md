Start: node open.mjs
Packs: clear-picture, plain-words, phone, node

## Packs
The page names Clear picture and Plain words. I chose Phone, because it is made for a finger first, and Node, for `open.mjs`, which only serves this folder: a browser doesn't load a module or `examples.json` from a file. The window needs only `bench.js`.

## What the rest is built on
- Everything is in one shadow root inside the element. So no style gets in or out, and only the letters are taken from outside.
- A picture is printed in one ink on a canvas without reading its points back, and the sheets are blended by the browser. It works with pictures from any address.
- The movement is one CSS animation for each loose sheet. Its reach is the looseness of the thing and nothing else.

## What I decided
What somebody would notice is in `decided.jsonl`. The most important: sheets of builders who mean the same are printed as one and the same picture, and what each really made is on the cards.

- What texts have in common is found by comparing words, and steps by their main words. It can miss a likeness, and then the versions stand there whole.
- A half-written sentence is kept in the browser's session storage, and that it has shown itself once in local storage. Nothing is saved in `DATA_DIR`.

## Wrong, missing or impossible in the pages
- "The loosest first" and "where it is on the screen" can't both hold for what one sees. The place wins.
- `chosen({ thing, mend: true })` has no group. For a thing that no line holds, the finished window then puts the sentence of group 0 on the page, which is how it is now and not what the builders agreed on. For such a thing it is better to choose the builders' card.
- The phone's Back can't close the hand inside the window, because the bench may change nothing outside its element. In `index.html` it does.

## Which lines aren't true, or couldn't be tried
- Line 10 is about the part picture. Lines 31 to 35 are about how the sheets are made, which another part does. They have a reason in `open`.
- Nobody who hasn't heard of Canon has looked at it, so the ten seconds of line 2 are open.
- It was tried in Chromium only, with a pretended phone. Not in Safari or Firefox, not on a real phone, and not with a screen reader.
- It was tried in a stand-in with the window's own style sheet, not in the running app.

## What doesn't work well yet
- If builders only said what they would make of something with a place on the screen, and gave long and different answers, their words lie on each other and can't be read there. The cards show them.
- If almost everything on a page is still and red, "Who is right?" stands there many times.
