Start: node canon.js help
Packs: node, plain-words, phone, ships-log, claude-code

The command `canon` and `pack.js`, which makes the package. By itself this folder can only show its help, its version and its mistakes. Everything else needs the other five parts beside it, as `pack.js` puts them.

## Packs

The pages name them all or lead to them; I chose none. Node for the whole, Plain words for everything that it says, Phone and Ship's log for the page that `--page` writes. Claude Code only where the settings speak of it: this part starts no AI itself.

## What is where

- `canon.js` begins, `args.js` reads the command and holds the help, `terminal.js` prints and asks, `reach.js` finds or starts the app.
- The commands are in `stands.js`, `review.js`, `wants.js`, `work.js`, `built.js` and `others.js`, in the groups of the help.
- `page.html` is the page that `review` and `compare` write.

What the pages left open is in `decided.jsonl`.

## How it was tried

- With small test projects and the finished parts, through the package installed into a test folder. All work was done by a **pretend worker**, a small program that answers in the right form. No real AI, neither Claude Code nor another, has worked through this command yet.
- Harbour: with my own stand-in on this computer, and with jobs that I put into a test spool by hand. The real Harbour was never called.
- Repositories were on this disk. An https address was sent there by git's settings, so nothing was fetched from a network.
- `open` was a stand-in that wrote the address down. The window and the two pages were looked at in a real Chromium. `xdg-open`, Linux and Windows weren't tried.

- After the owner's list of 28 December 2026: the same kind of test projects and pretend worker, `remove` in a real terminal, and `xdg-open` only as a stand-in with the platform set to linux.

## What isn't right yet

- `make` under a budget starts without saying whether each part is changed or made anew: Work gives those sentences only with a refusal for the cost, and there is none then.
- An AI's answer after an earlier one given in a terminal stands as two answers that disagree: the Keeper records only checks as seen.
- `--first` with `review` or `compare` in a folder also makes the Keeper write `.canon/.gitignore` and `.canon/history/` (line 79).

- Who set `matters --care` isn't recorded, because the Keeper has no place for it. So an AI's choice there looks like anybody's (line 63).
- Canon's own package with `docs/demo` couldn't be made, because `docs/demo` isn't here. A small test folder went in unchanged (line 97).

## Seen in the finished parts, which I left as they are

- Work's `make` puts the lines onto the pages before it finds that the budget is too small. The command says so, and how to go on.
- After `make --back`, Work writes "on undefined" for a line that a proposal took out. The command leaves these two words out.
- The Keeper can say that a repository "has nothing in it" if it is asked while it still fetches. The command now refuses work in such a project before the app is started, so it wasn't seen again there. In the window it may still happen.
