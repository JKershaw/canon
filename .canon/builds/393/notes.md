Start: node canon.js help
Packs: node, plain-words, phone, ships-log, claude-code

The command `canon` and `pack.js`, which makes the package. By itself this folder can only show its help, its version and its mistakes. Everything else needs the other six parts beside it, as `pack.js` puts them.

## Packs

The pages name them all or lead to them; I chose none. Node for the whole, Plain words for everything that it says, Phone and Ship's log for the page that `--page` writes. Claude Code only where the settings speak of it: this part starts no AI itself.

## What is where

- `canon.js` begins, `args.js` reads the command and holds the help, `terminal.js` prints and asks, `reach.js` finds or starts the app.
- The commands are in `stands.js`, `review.js`, `wants.js`, `work.js`, `built.js` and `others.js`, in the groups of the help, and `verify` is in `tests.js`.
- `order.js` is `canon order` (Work and its relay run inside it), and `handover.js` what it commits and pushes.
- `page.html` is the page that `review` and `compare` write.
- `bring.js` keeps the app's own files from standing in the way of `canon bring`.

What the pages left open is in `decided.jsonl`.

## How it was tried

- After the list of things that weren't as the pages say: again with test projects, git repositories on this disk, a pretend worker, `remove` with `--yes` and in a pretend terminal. No real AI, no network, no browser window.
- With small test projects and the finished parts, through the package installed into a test folder. All work was done by a **pretend worker**, a small program that answers in the right form. No real AI, neither Claude Code nor another, has worked through this command yet.
- Harbour: with my own stand-in on this computer, and with jobs that I put into a test spool by hand. The real Harbour was never called.
- Repositories were on this disk. An https address was sent there by git's settings, so nothing was fetched from a network.
- `open` was a stand-in that wrote the address down. The window and the two pages were looked at in a real Chromium. `xdg-open`, Linux and Windows weren't tried.

- A second pass over that list, after the first was cut off: test projects with one and two parts, nested new pages, a local git remote, a pretend worker and a pretend terminal. Tests that start work from inside a worker's folder need `--worker "node FILE"`, with FILE in that folder.
- After the owner's list of 28 December 2026: the same kind of test projects and pretend worker, `remove` in a real terminal, and `xdg-open` only as a stand-in with the platform set to linux.
- After the list about cents, proposals, `make` under a budget and `adopt`: test projects with one and two parts, a pretend worker, and a pretend terminal for the question about folders. No real AI, network or browser.
- After the list of 30 December 2026: test projects, a pretend worker, a git setting that sends an https address to a folder here, a terminal of set height, the package installed with `npm install -g` into a test folder, and Playwright's Chromium for the compare page. No real AI, no network, no window opened in a browser.
- After the change of name and addresses (29 December 2026): `pack.js`, then `npm pack`, `npm install -g` and `npm uninstall -g` with a prefix inside a test folder, and `new`, `round`, `check`, `status`, `review`, `projects`, `stop` and `remove` with the installed command and a pretend worker. The package isn't in npm's registry, so getting the newest one from there wasn't tried. No browser.
- After the line about `verify` asking once (30 December 2026): the package put together from the finished parts, a small web app for notes, a pack of my own with two steps and two sights (and one kind and promise, because the Verify in `parts/` doesn't know stories yet, so no story was tried), a worker that writes a fixed answer, a pretend terminal, and the window and compare page in Chromium at 1280 and 390 pixels. The test folder lay inside a worker's folder, so the test copy of Work was told to overlook that. No real AI, pack for screens or Harbour.

## Where this part makes up for a finished one

- `build` and `round` without a name: Work would build the only part although nothing has changed, and names only the parts that stand as perhaps to be built again. A part with untried lines doesn't stand so, also when the first page changed. So `work.js` looks first and names what is left out.
- `make` under too little money: Work writes the pages before it finds that out, so `wants.js` asks it for an offer of the same round first. For a page that isn't there yet, `wants.js` reads in `.canon/proposals.json` which page will lead to it. Under a budget that another job uses up in between, the old message still comes.
- Too little money: Work names the least of one piece, which can be far less than what it must be given. `work.js` (`enoughFor`) asks for offers until it knows the least that is taken. Under a budget, and for `--inputs` when the money isn't enough, `reach.js` (`unbudgeted`) asks a Work of its own on a copy of the project that has no budget, tickets or rounds.
- What a check usually costs, and cost the last time: the figures of Work and Keeper add up checks made one after another, so `work.js` (`rightCheck`) makes them from the jobs. The rule stands twice until the Keeper is mended.
- `bring`: Keeper refuses over any file that isn't committed. `bring.js` hides the app's own for that long, with git's `skip-worktree`, `info/exclude` and a `.canon/.gitignore` that says `*`, and puts all back. If the command is killed outright in that moment (`kill -9`), they stay hidden.

- `make` under a budget: Work says whether each part is changed or made anew only when it asks for the cost. So `wants.js` counts the lines itself, by the rule in `keeper/due.md`, from what `offer` and `status` say. A change of that rule in Work has to be made here too.
- `adopt`: Keeper suggests parts only from folders in `made/`. For folders elsewhere that are called like the pages under the first one, `built.js` suggests them.

- After the tests from the pages (30 December 2026): `verify`, `verified` and the offer of kind `sentences` were a pretend that answers as `app/service.md` says, put into a copy of `reach.js`. Never tried with the real new Keeper and Work. The package was installed into a test folder, its `verify/` and pack for screens tried two small apps, and its window was opened in Chromium at 1280 and 390 pixels.
- `verify` without names: Work has no way to say which parts it would try without starting them, so `tests.js` (`toTurn`) takes those that are built or were there already, by what `status` says, and asks for their `sentences` offer. A change of that rule in Work has to be made here too.

## Forms that seemed to be missing between the parts

- The kind of the jobs that `verify` and the turning answer with. The command takes `verify` and `sentences`: a `verify` job is shown without a cost, and `again` leaves it out.
- Whether `line` in a `no` and in `untold` of `verified` is a number or words. The command takes either.
- What `verify` would have to run can only be heard from the refusal of `do verify`, which starts the thing when there is nothing left to agree to. So `verify` asks for the money first, and lists once before it turns lines. The `sentences` offer names only the pack and one's own worker, in a `command` that `app/service.md` doesn't give an offer.
- How `verify` says that no pack can try anything here. The command prints `says` if there is one, and otherwise its own sentence.

## What isn't right yet

- Where the earlier package `canon-app` is still installed, `npm install -g @jkershaw/canon` stops with `EEXIST`, because both bring the command `canon`. `npm uninstall -g canon-app` first, and it installs.
- In the window, and in the next step of `status`, what a check usually costs still adds up checks made one after another (Keeper, `price.js`, `whole`).
- `canon open` can't start software of one's own outside `made/`, because Work starts only what lies there. It says so.
- While the description has one line, `adopt` finds software only in `made/`, because the Keeper looks no further (`own.js`, `softwareOf`). It says so.
- The copy to show is large because Work's `share.js` copies the workbench with its examples and the whole picture. The package takes it in unchanged, as its line says.
- `adopt` has no `copy`, because the line about it says that it doesn't copy or move.
- `bring` still refuses if the newest changes a file of `.canon/` that was changed here too, because bringing it would lose what is here.
- `make --try` and `--take` of a proposal that adds a page to which nothing leads ends in Work with "Cannot read properties of undefined", and it then isn't clear which page is the first.
- An AI's answer after an earlier one given in a terminal stands as two answers that disagree: the Keeper records only checks as seen.
- `--first` with `review` or `compare` in a folder also makes the Keeper write `.canon/.gitignore` and `.canon/history/` (line 79).

- Who set `matters --care` isn't recorded, because the Keeper has no place for it. So an AI's choice there looks like anybody's (line 63).
- Canon's own package with `docs/demo` couldn't be made, because `docs/demo` isn't here. A small test folder went in unchanged (line 97).

## Seen in the finished parts, which I left as they are

- The Keeper calls itself `canon-app` to GitHub (`remote.js`, `User-Agent`). The addresses are the new ones.
- Work's `make` puts the lines onto the pages before it finds that the budget is too small. The command says so, and how to go on.
- After `make --back`, Work writes "on undefined" for a line that a proposal took out. The command leaves these two words out.
- The Keeper can say that a repository "has nothing in it" if it is asked while it still fetches. The command now refuses work in such a project before the app is started, so it wasn't seen again there. In the window it may still happen.

## The faults of 30 December 2026 that were for the command

- `explain` with one's own command in a project only for looking: done.
- `open` of software of one's own outside `made/`: it no longer says that it isn't built. Opening it is Work's.
- What `status` says while a build goes on: done, the part says that it is being built.
- The copy to show and the package are large: not done. It is Work's `share.js`, and the package takes the copy unchanged.
- The old address: the command had the new one already. What is left is the Keeper's name to GitHub.


## `canon order` (30 December 2026)

Tried from the clone to the push with a `git init --bare` repository here, a pretended Harbour client on a socket and a small program for the jobs, with the finished Work, Keeper and relay: right; a line that isn't true; SIGTERM and SIGKILL during the build, then started again; a branch that moved; too little money; `yes: false`; three faults in the order; the default branch; words and tickets; a question answered later; two parts. The test copy of Work was told to overlook that the test folder is a worker's. The window of one result was opened in Chromium at 1280 and 390 pixels. No real Harbour, AI, https repository or network. The new Work and Verify of this build were not there.

Calls that are missing, so the order does without:
- Push of one part to a named branch (`send` makes a branch of its own): `handover.js` uses git itself, and takes `secretsIn` from the Keeper's `sending.js`, so that the rule about keys stands once.
- Asking Harbour's client whether it may send: only whether it answers is seen beforehand, through `relay --pending` on a made-up job.
- Making two proposals into one: the lines of the second are given to `propose` with the number of the first.
- What has to be built: `work.js` (`dueParts`) has the rule for `build`, `round` and `order`.

Not tried then: a merge conflict at the push, the time running out, a usual cost above `most`, a client that hangs while it is asked to stop.
`CANON_ORDER_WAIT_MINUTES` shortens the ten minutes, for tests.

## The first real order (31 December 2026)

Mended in `order.js` (and `handover.js`):
- `workspace` takes `target`, `harness` and `room`. Without `target` and `room`, jobs go with `cli` and `clean`.
- `trust` also covers commands that a build brings along: the Keeper that `order.js` hands to Work answers `agreed` with yes. Without `trust` it is now asked also where there is no command yet.
- With `yes`, a question that only asks whether the software has to do what a line says isn't asked. What is wrong and wasn't mended yet gets one more round at most. Each line that is still wrong stands once in `waits`.
- `cost` counts a job without a known cost as the round's record does (Work's `usedBy`, so the rule stands once), and `end` says so.
- `minutes_left` comes from the offer, and where that has no time, from what jobs here took. In a project without any history it is `null` until the first job has ended.
- It looks at Harbour, the branch name and the rest also when the repository can't be fetched. A later start that finds something missing no longer forgets what was begun.
- While the tests run, the step is `trying`.

Not reproduced: a part in use after 16 minutes and pushed after 60. In every run here it was pushed within a second of being in use. Work puts the parts of a round in use when the round ends, not before. The only change: while a question is waited for, what is in use is handed over too.

Forms that are missing between the parts:
- Asking and doing can't say "every command, also later ones, is agreed to" (hence the Keeper's `agreed` above).
- It can't say which wrong lines a round has mended already. `order.js` goes by the `anew` of the question "This still isn't so".
- `make` gives no offer, so its time is taken from an offer of kind `round` for the parts of the proposal.

Tried with a pretended Harbour over HTTP on this computer and a pretended worker, with repositories on this disk and the parts that lay in `parts/` (not the Work that was being made at the same time). A test run of the tests from the pages got past `trust` and stopped because Playwright wasn't in the test project. No real Harbour, AI or https repository.


## A round that stops, and questions beyond the five (31 December 2026)

Causes, all in `order.js`:
- It read only `list` of `decide`, both for what was asked and for where the order's own questions begin. It reads `waits` as well.
- A round with the state `asking` wasn't looked at. `stoppedRounds` does now: one with questions waits for them (also for one that the list hides because its line isn't failing), and one without stopped for a proposal. A part of a held round isn't ordered in another round, which read and paid again.
- With `yes`, only what `tickets` and `words` proposed is made by the order. Started again, it would have made a reader's proposal too.
- `end` could come with an empty `waits` and nothing built. `explain` says why.
- Also: the ten minutes for questions are counted once, not once for each step, and a second start after a cut no longer says that the whole, which was ordered, is no part.

Forms that are missing between the parts:
- Nothing says which proposal a round stopped for. `order.js` takes the reader's proposal that waits when it first sees the round, in a project without parts, with no question of that round open.
- `proposed` has no `parts`. The order takes them from its rounds.

Seen in the finished parts: Work asks a reader's question of the kind `not_true` or `cannot_tell` about a line, and Keeper leaves it off the list while that line isn't failing. The order asks it all the same; the window doesn't show it.

A cut whose part wasn't built is pushed with a `canon.json` that names it, without its page, because pages go with their part. Read from the code, not tried.

Tried with a pretended Harbour on a socket, pretended workers, repositories on this disk and the parts in `parts/` (the test copy of Work was told to overlook the worker's folder): a cut with yes, without (no, silence, then yes) and from `words`; a question number 1427 answered, unanswered and answered at a second start; refusal; SIGTERM. The window of two results in Chromium at 1280 and 390 pixels. Not tried: the new Work of this build, a real Harbour or AI, parts outside a held round, a cut that costs more than is left.

## `dock`, `docked`, `share FILE.html` and the owner's words (31 December 2026)

New in `docked.js`: `canon dock [PART]` asks both through Work's `dock` (`--trust` agrees to the project's command; without a terminal it is refused and says so), and says how many answers were the same, what has changed since the last time and what nobody has explained, with the names of the things beside the words. It gives 1 when something unexplained is left, or when Work refuses it, and 0 otherwise. `canon docked [PART]` shows the Keeper's `docked` as text (`--proof`, `--history`, `--json`), and `--answer QUESTION CHOICE` (also with `--words`, in place of CHOICE) calls `settle`, after `ownerOnly`, like `accept` and `decide`. `share` takes `FILE.html` with `--part`. In `reach.js` `dock` is Work's and is one of those that need hands (refused in a project that is only for looking).

- Same cause elsewhere: a command that is Work's has to be in `WORK.do` of `reach.js`, and one that starts something in `HANDS`. Both lists were looked at for every command; only `dock` was missing.
- Misuse that needs no app (`--words` without `--answer`, `--answer` with `--proof`, `--part` with a folder, `--compare` with a file) is found in `args.js`, so it is exit 2 before anything starts.
- Tried only with a **stand-in** for `docked`, `dock`, `settle` and `share FILE.html` put into a test copy of `reach.js`, because the finished Keeper, Work and window here don't have them (the Keeper says "nothing called docked"; Work's `share` writes no file). A pretend terminal (`script`) for the answer without `--owner`. Not tried: the real Keeper and Work, a project only for looking, `dock` while another is running (`busy`), `dock` for 30 minutes, a browser opening the file.
- `settle` now takes `by` (1 January: see below), so the command sends `by: 'ai'` without a terminal.
- The test copy lies in `_t/` beside `made/` (test project, stand-in, test home). It isn't part of the package, and can be deleted.

## After the two changed lines of `command.md` (31 December 2026)

- `dock`, first time: Work's `dock` answers `changed: []` also when nothing was asked before (it takes `runs[0].changed ?? []`), so the command said "Nothing has changed since the last time". `docked.js` now looks at `seen` before asking, and says "nothing to compare with yet" for the first time, in `--json` as `changed: null`. The Keeper's own `seen.json` already had `null` there.
- `docked --answer`: the command never sent `by`, so an answer passed on by an AI stood as the owner's. It sends `by: 'ai'` without a terminal now (as `matter` and `answer` did already; `accept` and `decide` were looked at and have their own way of saying it).
- Tried: the finished Keeper and Work from `parts/` with a test project, `dock` three times (first, same, changed), `--json`, `docked --answer` without a terminal, with `--owner`, and in a pretend terminal (`script`). The test copy lies in `_t/` and isn't part of the package. Not tried: a corrupt `seen.json`, the window.
