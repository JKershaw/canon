Start: node serve.mjs
Packs: clear-picture, plain-words, phone, node

It listens on `PORT`, or on 4173, and saves nothing. A server is needed only because browsers don't load a module from a file.

## Packs

The page names Clear picture and Plain words. I chose Phone, because it is used with a finger first, and Node for the small server.

## What everything rests on

- Every page is a circle in one plane, and a camera moves over it. The outermost circles are laid out in points for this screen, by a search that is the same every time.
- Shapes are drawn on a canvas. Names are buttons that keep their size and are as large as their letters; where the sheet's title has taken a name's place, the button lies on the title. A page's words are one `<article>`, small from afar and the same one when it is read. The browser scrolls it then.
- A place is `id`, `id@words` for the words of a page with others in it, `id@sheet`, `id@rROW,POINTS` for a page that is scrolled, `id@X,Y,ZOOM` for a place reached by hand, with `:LINE` at the end, and `:0` with six digits for which names stand beside it.

## Left open, and decided

What somebody would notice is in `decided.jsonl`. Besides:

- `p.show()` goes back to where the picture was. `moved` is called for both ways, as for every other.
- A sheet lies inside its circle. It grows into a long column only for the page that somebody has come close enough to read, when nothing else is to be seen.
- The whole is one sand shape, stretched around the parts and the middle. The first seven parts have chosen colours, and further ones are made from the colour wheel, without orange and red.
- More than seven parts stand nearer and further out in turn, and still go round once.
- The first look is searched a second, longer time when the quick search leaves a part without its sentence, or under 54% colour.
- A mark of `p.stand` comes under the name where it stands, and the sentence gives way.
- A circle in the light is as loose, and as red, as the loosest and the reddest page inside it.
- `ring` has no colour in the page, so it is teal, as in the drawing of the window.

## Wrong or in conflict in the pages

- "Each page has its name, without exception" and a phone: 20 packs don't fit into 390 points with readable names. All have theirs, and the circle is wider than the screen and can be moved.
- One of the pictures has an orange part. Orange is only for what is proposed, so none has it here.
- The pages for the picture say nothing about dark. It follows the computer, as the window does.

## Not quite true, or not known

- Two clicks to mark a word on a sheet count as one press, so `opened` is called. Marking by dragging or with a held finger doesn't.
- A key doesn't press the sheet. Whoever uses the picture gives a button for that, as the window does.
- With the keyboard, when the name that has the focus goes away, the keys stop reaching the picture: at `app.md` on a phone, `+` and then Escape stays put.
- A mark isn't shown once the sheet's title has taken the name's place.
- `serve.mjs` takes `PORT=0` as 4173.
- One part alone can't fill half the picture beside the middle (26%, or 29% with the sand), and two don't always (40 to 51%).
- In a very low picture (1200 by 200) the parts have less than half of it for up to about six parts.
- Of eight changes to the pages, at four sizes, the largest move of a part was 52 points, after 2000 letters more on one page.
- Above about ten parts, those further in and further out are harder to read round than one plain ring.
- With 100 parts on a phone only a third of the names are there at the first look; the others come closer up.
- With letters twice as large on a phone, the names at the sides of a full circle begin outside the screen, and one has to move it.
- Tried in Chromium only, with pretended touch, without a graphics card. Not in Safari or Firefox, and not on a real phone.
- This time the finished window and workbench were run around this picture as a copy to look at, without an app. Earlier, with the Keeper and a stand-in for Work, on a phone the names move from "Wrong" to "Could be", because the window's lower part gets shorter and the picture larger.
