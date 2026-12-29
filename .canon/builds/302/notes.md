Start: index.html
Packs: ships-log, phone, plain-words, static-page

# The window

A folder of plain files without a framework and without a build step. It needs what serves it: the app (`/ask`, `/do`, `/news`, the word behind `#`), and beside it `picture/` and `workbench/`. Beside a `project.json` it is a copy to show.

## Packs

Named by the pages: Ship's log. Chosen, because they fit: Phone, Plain words and Static page. The two fonts and their licences lie in `fonts/`.

## What the pages left open, and what I decided

- `log.md` says both that the log never opens a project by itself "unless … `canon` was started in its folder" and that `canon` opens the log with that project first. The second is followed: `#WORD` alone always opens the log. A folder that isn't a project opens Starting.
- A changed line is saved at once, and the three choices stand below it afterwards. Without a choice the software follows.
- A picture that a page shows is told in words ("A picture: …"), because `service.md` has no call that gives the file.
- In **Wrong** the parts with something that matters most have ★ beside the number and a teal edge.
- Flying closer until the words can be read opens the words, but not while lines are lit, at the bench, or in a project of one page.
- Messages have a row of their own. So they can't lie over anything.
- A next step that would only build is offered as "Until it's right", as `window.md` asks.
- "Your own Snake stays as it is …" is remembered by this browser, because no answer of the app says that software was there first. Another browser doesn't know it, unless the app's own sentences say it.

`decided.jsonl` has those that somebody would notice.

## What was wrong, missing or impossible

- `standing` with `pages` beside an array can't be written in JSON that way. Several shapes are accepted.
- There is no call for changing a proposal's new line. It is proposed anew with the changed words, and the old one is taken out. `same` for a line of a proposal isn't described either: it goes out for the page's own line.
- `parts/keeper` and `parts/work` are older than the pages: they lack `standing`, `matters`, `stocks`, `ideas`, `answer` and more. The finished server also uses a header `X-Canon-Version` that no page names. So the window was tried against a stand-in of mine that refuses what `service.md` doesn't have, **and never together with the real app**.
- In `lines.json`, `open` is filled for what isn't decided here: the order of the next steps (the window shows the app's `next`), the headers of the server, and what `canon share` writes. No line is known to be untrue on the window's side.

## What doesn't work yet, or wasn't tried

- Tried only in Chromium, at 320 to 1280 wide, light and dark, and at double letter size. Not in Safari or Firefox, not on a real phone, not with a real screen reader, not in Harbour OS itself (only its addresses).
- No real build, check or cost was ever started.
- At double letter size on a phone a table moves sideways by itself.
- A white square can be seen at the edge of the page about the whole while one is inside a part. It is probably drawn by `picture.js`, which was left as it is; I didn't look into it.

## One thing about how it was made

Early on, a search command of mine went outside the work folder: `find /` and a listing of `/Applications`, `~/Library/Caches` and `~/node_modules`. It only read names, and nothing of it was used or changed. The task forbade it. The browser that the tries ran in also lies outside the folder, in the Playwright cache.
