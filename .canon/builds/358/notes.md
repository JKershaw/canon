Start: index.html
Packs: static-page, ships-log, plain-words, phone, calm-page, fairground-poster, till-receipt

# Notes

## Packs

All of them are named by the pages: Static page, Ship's log and Plain words by `website.md`, Phone by Static page, and the three styles by `website/example.md`. I chose none myself. The two fonts are those of Ship's log, with their licences.

## What everything rests on

- Plain files without a build step: `index.html`, two stylesheets, five scripts and `fonts/`. It works when the file is opened, and loads nothing from elsewhere.
- `markdown.js` reads the pages, `explorer.js` makes the tree, the pages and the shelf from them, `bakery.js` draws the bakery from the lines that it has, `example.js` runs the example, and `page.js` does the history, the message and the copying.
- The line with `id="pages"` is in `index.html` exactly once. Whoever publishes has to write `<` in the pages as `<`, because one of the pages contains `</script>`, which would otherwise end the data too early.

## Decided, because the pages left it open

- The website has a window of its own with a height that fits the screen. It moves to what changed, and so does the description. That is how both stay on screen together.
- In a low window the two stand beside each other from 480 wide. Where one screen is too little for the example, as with very large letters, `example.js` gives it the class `tight`: it takes the height that it needs, and in one column the website comes above its own buttons.
- A phone held sideways has height for one bar only (Phone: a fifth). There, where the reader is stands in the bottom bar beside the five parts, while the description is on the screen. `page.js` decides when, in one place, with the class `onebar`.
- A link that climbs above the top folder is never taken for one of the pages. Its address is written as the page says, and the browser takes the steps up.
- "+ more" beside a line adds the next line under it, for visitors who want to choose. "Add the next line" goes from top to bottom.
- "Start again" goes back to the first line. The page doesn't name it, but without it there is no way back.
- The curve of the shot shows how many of the 14 lines are there.
- "Build it again" changes every guess at each press: names, prices, words, drawings, colours and order. The sign is the same drawing every time.
- The bakery keeps its own light colours in the dark, because it stands for a printed or separate website.
- On a phone the ways to the five parts are at the bottom. On a computer they are at the top.
- In the explorer the page comes first, then the whole tree, then the shelf. "All pages" stays in view and leads to the tree.
- What a visitor added or typed is kept until the tab is closed.
- Only "Add the next line" is a filled button, because Ship's log allows one in view.

## Wrong, missing or impossible in the pages

- `website/explorer.md` says that the pages use nothing but a list of forms, but `app/window/log.md` and `app/window/words.md` contain pictures. They are shown as links to the picture on GitHub, because the website loads nothing from elsewhere.
- Ship's log and Phone want 44 for everything that is pressed, and `website/explorer.md` wants the tree at a glance. With 73 pages both are possible on a computer, but not on a phone.

## Not true, or not quite

- On a phone the whole tree is about two and a half screens high at 390 by 844, and four at 320 by 568. Nothing in it is cut off or has a scroll of its own.
- With letters twice as large, the new line and what changed are together taller than the screen at 320 by 480 (3 lines) and 568 by 300 (9 lines). At least 79% of each shows.
- With letters twice as large, the two bars on a phone take more than a fifth of its height when it is held sideways and narrower than about 800.

## Not tried

- `demo/` and `bakery/` aren't here. I tried their links and pictures with stand-ins.
- The command that installs the app was copied but not run, and the links to Canon's repository were not opened on GitHub.
- Only Chromium was used, pretending to be a phone. No real phone, no Safari and no Firefox.
- Whether a stranger can say what Canon is after the first screen was judged by me, who had read the pages.
