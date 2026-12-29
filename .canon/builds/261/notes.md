Start: index.html
Packs: ships-log, clear-picture, plain-words, phone

# Notes on the picture

What is here: `picture.js` (the module), `index.html` (shows the example), `picture.json` (copied unchanged), `inter.woff2` and `jetbrains-mono-400.woff2` with their licences, `decided.jsonl`. The page has to come from a web server, for example `npx serve`. Opened as a file, it says so.


A neighbourhood is either closed or open (`opened` in `look`), and only the way from one to the other is drawn half. So nobody can come to rest where circles are drawn and have no names. At the edge of the view, words move aside within their circle (`intoView`), and roads and edges leave out every word. Where not all names fit, as many stand there as fit, with an arrow on each side that leads on. On a phone the names at the ends of roads stand in three columns where there are many, and the names come before the words. How much larger a part with much more to read is comes before how large the largest is. With seven parts and all their sentences on 390 by 740, one with 3.3 times as much gets 1.4 times the area.

- After twelve parts, `hueOf` makes more colours that are far enough from all before.

## Packs

- Named by the pages: Clear picture, Plain words, and for the whole app Ship's log and Phone. Node and Claude Code are named there too and say nothing about a picture in a browser.
- Static page was used for `index.html` when it was first made. The page still needs a server, so it does not do all that pack asks.
- Ship's log gives the ground, ink, teal and orange, the letters (16 and 14, 600, headings up to 24) and JetBrains Mono for code. The soft colours of the parts stay. Red is only in the light (`C.red`), and generated part colours stay away from it. Quiet tool is not followed any more; Inter now comes with Ship's log, the same file.
- `picture.js` loads nothing, so whoever uses it declares Inter and "JetBrains Mono", as `index.html` does. Without the second, code is in the computer's own monospace.

## How things stand

`p.stand({ pages, pale })` calls no layout, so no circle moves or changes size. It is kept over `update()` and a change of size. What it looks like in detail is in `decided.jsonl`.

## What the pages left open, and what I decided

- **Going to a page that has others inside** shows its circle with all of them. Pressing the middle opens its words. A page with none inside opens with its words. `closer()` goes circle, sheet in miniature, words. At the whole it goes to the first page.
- **With one page, its words are the whole.** It opens with them, the empty place is their beginning, and at the words `back()` leads nowhere, except to other words on the page that somebody came from. Making them smaller by hand springs back to the same words. The circle with the small sheet is only shown when `show` lights up lines that don't fit on the screen together, or when somebody goes to the place `id@sheet`. `index.html` has no button for going back while the only page is read. With no pages at all, there is still a circle.
- **While somebody reads, new information leaves the words where they are**, also when a second page comes or goes, and also with larger letters. On a phone the names of new roads then come in above the edge, and one moves up to see them.
- **Inside a longer page**, a single page lets the wheel go on at its ends, and a finger too if all of it is in view.
- **Places** that `moved` can give besides an `id` and `id:7`: `id@words`, `id@sheet`, `id@open` (its open question), `id@4.250000` (how far somebody has read), `id@-0.140000` (the same above the first line, where the number is how much of the room there is in view) and `id@x,y,size` (moved by hand). An unknown place is the whole.
- **How loose a circle is**: as the loosest page inside it, and as red as the reddest, so that the way can be followed. An average would hide one loose page among twenty.
- **`colour(page)`** gives the colour of the part as it is drawn at the moment, light or dark, as `#rrggbb`. A page deep inside a part gets the colour of the part and not its own stronger tone, and holding the picture to the light changes nothing in it. An `id` that isn't there gets sand. When the computer changes between light and dark, one has to ask again.
- **Sizes** are compared among the pages that lie in the same circle, not across the whole project. If a circle is made larger so that its sentence fits, the ones with more to read grow too.
- **What needs somebody**: a cross in ink, an orange ring for an open question, an orange dot for what is new, each on a patch of ground. New lines have an orange stripe beside them too. Lines that are lit up are pale grey-blue with an ink edge.
- **Firm lines** have a bead with corners. Can't tell is a ring, not tried a pale disc.
- **The signs of one circle** that needs somebody lead to the place itself. They stand again at the top of the sheet.
- **While reading**, the wheel and one finger move the sheet. The wheel upwards at its beginning leads back out. Two fingers make it larger.
- After a movement by hand, the picture goes on to the nearest view that can be read, if one is near.
- Dark follows the computer, or `color-scheme` of the element.
- Decided questions stand at the end of the sheet, without a sign from afar.
- With letters twice as large, the words of a page are twice as large and the names in the picture one and a half times.

- **Changed afterwards, by somebody else**: code that is set in by four spaces is shown as code, because it counts so on What it knows. While a page is read, the signs of the circles around and behind it aren't drawn, because they lay on its words. They stand at the top of the sheet. A line that somebody has pressed is where they are: `moved` gives `id:7`, or `id:7@4.250000` when they have read on, until they press it again, press beside it, or leave it behind. At a line that isn't true, or that nobody could tell, no note comes up, because what was seen stands below it already. It is in view together with the line, also when the picture gets smaller. Tried in Chromium at 1440 by 900, 1200 by 860 and 390 by 844, light and dark, in the window.

## Many pages in one circle (December 2026)

With 100 pages in the whole the picture took about 25 s to open. The parts were placed by a way that is made for a few (many beginnings, all in one ring), and roads and names grow steeply in cost with the number of pages. Above `MANY` (24): `pack` begins once, in rings around the middle; `layRoads` looks only at places near each other; `namesIn` goes twice round. For any number, with the same result: a heap in `layRoads`, less to compare in `namesIn`, only what is in view is drawn of roads and of what they leave out, and `inCircle` says at once when a word is too wide. The example and invented projects of 10 and 24 pages gave the same pixels as before.

With 25, 40 and 100 pages, one page that gets a tenth longer moved the others by 2 to 10 points in the middle case, and one of 100 by 131 (before, at 25 and 40, nothing moved). One page more moved them by 27 to 119.

## What was wrong, missing or impossible in the pages

- "Never smaller, and much larger" and "the sentence as soon as there is room for all of them" pull against each other. I let sizes win: small circles grow for their sentence only while one with five times as much to read still has about half as much area again.
- The drawings show edges and roads across words, and much empty paper. The words on the page won.
- The page doesn't say what `go` with an `id` shows for a page with others inside, or how a link that leads nowhere should tell the window. Such a link is underlined in grey and can't be pressed.
- The example has no answers and nothing new, so I tried those with invented ones.

## Lines that aren't quite true

- **"All but the smallest have their sentence, on a phone too"** holds at 390 by 780 and larger. At 375 by 667 and 320 by 568, Website and Mechanics are without it as well as Readme. At 360 by 740 and 844 by 390 only Readme is.
- **Sentences in a neighbourhood** come at once on a wide screen for most, but not for App (11 pages) and Packs (17), and on a phone only after coming closer.
- **"With the words that lead there"**: on a phone, eight roads leave one short line for each. With nine to about twelve only the names are there, and with more they move sideways, so not all are in sight at once.
- **44 by 44 for whatever can be pressed**: beads on the rim lie closer together. The nearest one is taken, and arrows lead to the next. In very short lines a bead's place is less high.
- Names can lie on the edge of their own circle where it is small. The edge is left out behind them.

## What I tried

In Chromium only: 320 by 568 to 1920 by 1080, light and dark, touch, mouse and keyboard, less movement, letters twice as large, inside a longer page, one page, two pages, none, and 339 pages. Every bead of the 57 pages stands at its line. No names lie on each other in any circle of the example at 14 sizes. The parts cover 50 to 58 % of the whole picture, and 43 % on a phone held sideways. Of 19 small changes, none moved anything by more than 5 points. About 300 random presses, movements, updates and changes of size caused no error.

After the change for one page, in Chromium at 1280 by 800 and 390 by 844: opening, `go('')`, `back()`, wheel, fingers, Escape, turning the phone, lines and signs, and updates from none, one and two pages to each other, at the beginning, in the middle, with larger letters and during a movement. The words stayed in the same place to a tenth of a point. 60 random steps on one page never ended at the circle. A font that arrives while words are open stopped the picture, which now would have been at its opening. It doesn't any more, in 64 openings, also when the picture was hidden while the font arrived, and a change of size while the words are moving keeps the place. In the example, 30 steps at both sizes gave the same places as before the change.

For `p.stand` and Ship's log (December 2026), in Chromium only, with touch pretended: the example and an invented project with every kind of answer, question, new page and light, at 320 by 568 to 1920 by 1080, light and dark. `lines.json` says for each line of the page what was seen. The older figures above about 339 pages, speed, 14 sizes and random presses were not measured again.

## The marks and red (December 2026)

Checked in Chromium, at 1280 by 800 light and 390 by 844 dark, with invented answers, in a copy of the finished window and workbench as they are now (`window/project.json` beside it, as for a copy to look at). The window and the workbench were not changed. No errors, and the circles of the example stood where they stood before.

`p.stand` can't know which side it shows. Where it draws an edge around some part and makes others pale, as the window does at Could be, every mark steps back. Without an edge, as at Wrong, marks stay in full on the parts it names.

## First look and notes (27 December 2026)

- A note that came with a place was put where its line was while the sheet was still opening. `placeNote` now uses where it comes to rest.
- On low or narrow pictures a part was large enough to count as open at the first look. A part now opens only when somebody is 8 % closer than that, and going to it (`goneTo`) comes 8.5 % closer.
- `pack` could give a small part a circle of no size (Readme at 1000 by 300). Such arrangements are passed over.
- At the whole, a name placed beside its circle now counts other circles and the middle, and has more places to try.
- The finished window and workbench of this day work with it: a copy with invented answers at 1280 by 800, 390 by 844 and 1280 by 330, into App, a line by its address, the light, without errors.

## What doesn't work yet
- On some very small pictures (320 by 200, 320 by 320, and more at 200 px wide or 150 px high) a small part's name touches a neighbour.

- The three marks that stand together are one button. Pressing any of them goes to what the first is about, so a ring or a dot beside a cross leads to the line that isn't true.

- With letters twice as large on 320 by 568, the bar under `index.html` has to be moved up to read its sentence, as before.
- The window has been tried only as a copy to look at, not with the app behind it.
- Nobody has tried it on a real phone, in Safari or Firefox, or with a screen reader.
- With 28 pages with long names in one circle, names overlap on a phone. With 100 they lie all over each other there, and inside a part also on a wide screen, where the circles are tiny in one thin ring.
- Coming closer among 100 pages is not as smooth as among ten: a few pictures take 50 to 150 ms (headless, no graphics chip). Names are worked out anew at each step of size, and drawing 100 circles costs.
- On a computer slowed down four times and without a graphics chip, movements stutter (7 to 15 pictures a second). My own part of that is about 8 ms for each picture.
- A single page that is longer than its place, inside a longer page: a finger on it moves only the sheet, so one has to take the page around it beside the picture.
- Pictures inside a page are shown as their description. Markdown that is rarer than lists, tables, quotations and code isn't understood.
- While words change their lines in flight, they pass over each other for a moment.
