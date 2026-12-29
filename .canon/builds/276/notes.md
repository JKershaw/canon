Start: node open.mjs
Packs: ships-log, phone, plain-words

# The window

This folder is the part `window/`: plain files, served by the part Work. Put it as `window/` beside `keeper/`, `work/`,
`picture/` and `workbench/`, then run the line above in it and open the
address that it prints (with the secret word after `#`). The line opens a new, empty project; for one of your own, name
its folder, as `node open.mjs ~/bike-hire`. `open.mjs` only starts Work. The window has no server of its own, and opened
as a file it can't work. The check that Canon makes after a build names this folder `made/`, not `window/`, so there it
shows only that the line starts, not that the window is served.

## Packs

All three are named by the pages (app.md, window.md); I chose none. App also names Node and Claude Code, which concern
the other parts: this part is browser code only.

## Decisions everything rests on

- No framework and no build step: ES modules, one stylesheet, relative addresses, so it can be served anywhere.
- Where somebody is stands after `#` as `#/view/thing?…`, so the browser's Back works. The secret word is taken out first.
- The project is only known through `ask`, `do` and `news`. After news, what is on screen is asked for again and redrawn.
  Typed text, open lines and scroll positions are kept apart from the screen. A copy to show is the same code, answering
  from `project.json`.
- Page text is turned into elements, never into HTML.
- One picture object lives as long as the window, so it is where it was when somebody comes back.

## How it was tried

In Chromium (1280x800, 390x780, 640x480, 320x568, 844x390) against the finished Keeper, Work, Picture and Workbench,
with made-up projects and small scripts standing in for an AI. **No real AI was used**, no Harbour, no real phone, no
screen reader, no project in git, no repository fetched by address, no WebContainers or Harbour OS. Harbour states and
the cost of a running job were seen with faked answers. `lines.json` says for each line what was done and seen; some
were seen on one example only.

## Changed since it was built

Lines 42, 53, 56, 59, 87, 96-100 and 129 were made true again, with the newer Keeper and Work. The one fact behind most
of it: the window asked only "is this a copy?", so a project that is only for looking was treated as one's own. It now
asks `ctx.looking` (a copy, or `looking`). `unpropose` already sent `page`, as service.md now says.

Tried with a stand-in worker and made-up projects. Faked in the browser: the refusal for a missing Claude Code, and
`stays: false` for WebContainers. A project opened by address was a local repository behind a stand-in `ssh`.

- With WebContainers, a link into another project that isn't open yet (the log's cards, existing software, "Go on in")
  only says that it opens in another window; the place in it isn't carried there.

Lines 32, 53, 56, 83 and 96 were made true (decided.jsonl says what that took):
- Picture is first in the project's menu, and the project's name stays in view at the top.
- Opening another project, also one's own copy, shows its picture and not the log.
- Enter works in the one-row fields, and a typed folder name survives a redraw.
- The names above a page lead to words.
- The log is patched in place while somebody looks (`inPlace` in log.js), with room kept for "2 new".

The finished Keeper, Work and Picture are newer. Build, check, open, accept, rename, say and a budget were gone through
with them, with a pretend worker (`--worker FILE`), and the picture and workbench files were used as they are. How
`dollars` is now divided (service.md) needed no change: the dialog shows each job's amount and what Work says is left out.
"Is it clear?" was only opened for the whole (the picture's own light), so the workbench itself wasn't run.
A copy to show was written and its menu used.

## Made true after the description changed (lines 13, 32, 74, 78, 80, 92)

Tried in Chromium (1280x800, 390x780) with the newer Keeper, Work, Picture and Workbench, a pretend worker
(`--worker FILE`), made-up projects, and a local repository behind a pretend `ssh`. No real AI, Harbour, phone or
internet. The workbench was opened with its own example in place of a real round of the light.

- A check of the same build that finds a line false leaves no `before` in `status`, so the picture asks `review` when
  something is wrong and nobody has chosen a side (`lost` in scene.js).
- Work's `visit` fails with "running for this project already" when two open one project at once. The window asks again.
- Work's `visit` without a branch gives whichever app of the repository is running. So there is no button "back to the
  first branch", and the window says so if it is given its own app back.
- Which branch a window shows is passed to it as `?on=` once, and kept in the browser for that address.
- `proposed` has no `after`, so where a new line stands is worked out from its number, which can be one line too far
  when a line above it is changed or several are new. What was added or changed here is remembered (words.js).
- `make` now gets `dollars`. `take`'s new `dollars` doesn't matter, because the window never calls `take`.

## Made true after it was tried (lines 5-137 as listed in `lines.json`, and the changed 53 and 82)

Tried in Chromium (1280x800, 1280x600, 390x780, 390x700) with the newer Picture and Work, the Keeper and Workbench
beside them, a pretend worker and made-up projects, and once from an empty folder with `node open.mjs`. No real AI,
Harbour, phone, screen reader or internet.

- Much of it is one fact: what is agreed to and not made was only looked for among open proposals. `agreedLines`
  (scene.js) takes the lines of proposals that are `made` and not in a build, and the lines that the status calls
  `changed`. The picture, the tree and the words all use it. A line changed by hand is counted in the picture, but keeps
  the sign for "changed" on its page. A new line of the whole counts until somebody has tried it.
- `make` takes one proposal. "Make them" first takes the lines of the others into the first one (`propose`, then
  `unpropose` with that as the reason), and then makes it. That also happens for "Try it first".
- A press in the picture goes into a part that has pages in it. On a page without any, or a part's own sheet, it opens
  the words, as flying closer by hand does (`make` in scene.js).
- The keyboard's place is found again after a redraw (`focused`, app.js). The same press twice isn't sent twice.

## Changed with the newer Picture and Work

Lines 5, 8, 12, 14, 15, 81, 91, 93, 102, 103, 112, 130 and 134 were made true; 78 and 79 only as far as the Keeper
tells enough (`lines.json`). New: `hand.js`. The Keeper marks an added and a changed line alike, so the window compares
the page with the version that was built (`versions` and the build's `made_from`). Tried with a made-up shop and bakery
and a stand-in worker, at 1280x800 and 390x780, with a copy served by a small server. No real AI, no real phone, no
project in git, and the workbench was only opened.

## Lines that aren't true

- 78: of another project the window is told no parts, pages or lines. It is offered for its name, words of its waiting
  things and of what came true, and parts that its work or three waiting things name.
- 79: of another project a card has no part, a remark that became a proposal still has two cards, and only three of its
  things can be listed. A card that leads to the list of questions has no amount.
- 137: in Work (`work/share.js`), not here. A `canon share` that is stopped while writing leaves files that the next run
  takes for somebody else's.

## Wrong, missing or hard in the pages

- `proposed` gives no `after` and `projects` no part, as above; `visit` can't name the first branch.
- words.md says somebody comes to the words "by pressing a part or by flying closer until its words can be read", while
  picture.md lets the words be read in the picture. I open the words view as soon as they can be read, except in the
  light, in the tour and for a project of one page. So the picture's own sheets are seldom read in this window.
- `projects` gives only three waiting things per project, so "5 more" can list the rest only for the open project.
- `proposed` holds no date, so the sentence says where lines come from, but the day only if `from` names it.
- A job that only the log of another project knows can't be stopped from here; its card opens that project.
- The offer of `say` needs the text, so the cost appears on the button a moment after typing.

## What doesn't work well yet

- A line added by hand to a part that was never built isn't counted as "agreed to and not made yet".
- "Next change" goes through proposed lines only, not through those that were changed by hand.

- A wrong branch name still opens an app for it, which only says that there is no such branch.
- "What goes out" is a plain list, long where the whole shelf of packs goes along.
- "Is this about another project?" only goes by project names and the words on their cards.
- On the log, "5 more" changes its number in place, so something new that falls behind it isn't counted in "2 new".
- A new project doesn't appear under the log's text field until the log is opened again.
- A build that Work keeps out of use (lines with nothing beside them) has no button here to put it in use; the message
  names the command (`canon use PART NUMBER`). Seen with a pretend worker, and left as it was.
- Put the pages and software of one day back: pressed, but the result wasn't compared.
- Where the worker is Harbour, the "asked" after Stop and "Not this dispatch" weren't tried again.
- A copy to show of a project with rounds on the workbench wasn't made.
- Ticket lists are only shown, not taken; the pages give the window no way to do that.
