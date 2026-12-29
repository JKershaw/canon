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
- "Make it" on a proposal doesn't send the remembered worker, so without Claude Code it can't use the typed command.
  Seen in the code only, and left as it was.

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

## Lines that aren't true

- 73 (what goes out before a build): everything is shown except the words of the message. The offer in service.md holds
  no message; it exists only once the job has begun, and the window shows it there.

## Wrong, missing or hard in the pages

- Line 73 against service.md, as above.
- words.md says somebody comes to the words "by pressing a part or by flying closer until its words can be read", while
  picture.md lets the words be read in the picture. I open the words view as soon as they can be read, except in the
  light, in the tour and for a project of one page. So the picture's own sheets are seldom read in this window.
- `projects` gives only three waiting things per project, so "5 more" can list the rest only for the open project.
- `proposed` holds no date, so the sentence says where lines come from, but the day only if `from` names it.
- A job that only the log of another project knows can't be stopped from here; its card opens that project.
- The offer of `say` needs the text, so the cost appears on the button a moment after typing.

## What doesn't work well yet

- "What goes out" is a plain list, long where the whole shelf of packs goes along.
- "Is this about another project?" only goes by project names and the words on their cards.
- On the log, "5 more" changes its number in place, so something new that falls behind it isn't counted in "2 new".
- A new project doesn't appear under the log's text field until the log is opened again.
- A build that Work keeps out of use (lines with nothing beside them) has no button here to put it in use; the message
  names the command (`canon use PART NUMBER`). Seen with a pretend worker, and left as it was.
- Put the pages and software of one day back: pressed, but the result wasn't compared.
- Ticket lists are only shown, not taken; the pages give the window no way to do that.
