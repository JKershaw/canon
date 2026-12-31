Start: CANON_HOME="${DATA_DIR:-.}/.canon-app" node app.js "${DATA_DIR:-.}"
Packs: node, claude-code, storage, background-jobs

This starts it with an empty project in `DATA_DIR`, and keeps there what else belongs to a person, so that a try leaves nothing in `~/.canon-app/`. For a project of one's own it is `node app.js PLACE`: `PLACE` is its folder, and a branch can stand after it. It needs the Keeper beside it, in `../keeper/`. It prints its address and goes on until nobody needs it. It finds its neighbours beside it: `../keeper/`, and `../window/`, `../picture/`, `../workbench/` and `../canon/` if they are there. From a program: `import { service, find } from './work.js'`. The owner's relay is `node relay.js ARGUMENTS`. There are no packages to install, and Node 22 or newer is enough by what it uses; it was only run with 25.9.

The pages name Node and Claude Code. Storage and Background jobs I chose myself.

## How it was tried

- With a pretend worker, a pretend `claude` and a pretend Harbour on this computer. **No real AI has done any work through it, and no real Harbour has taken a job from it.** A worker may start no other AI, and has no credentials. So whatever depends on what a real AI answers is only tried as far as that the message asks for it and the answer in the right form is taken.
- With the finished Keeper and window as they are. The picture and the workbench weren't here, so two small stand-ins stood in for them in the browser. A round, an answer to a question, a remark, "This isn't so" and a copy to show were done in Chromium with Playwright 1.63.0.
- What `canon …` prints belongs to Command, which wasn't here. The calls behind it were tried.
- The `Start:` line was run the way the app checks a build, beside the finished Keeper: it took `PORT`, served the window, answered with the word, and ended with 0. It needs a shell like `sh`, so it won't run so on Windows.
- Only on a Mac. `notify-send` on Linux was not tried, and `osascript` only with a stand-in.
- To run rounds from inside this worker's folder, the question whether this is a worker's folder was left out in a copy for tests. It was tried by itself in the real code.
- One slip: a test took over `HARBOUR_LOCAL_SOCKET` from the environment it ran in, and so one `GET` for tickets went to the owner's real Harbour client. It answered 403, and nothing was read or sent. The tests clear these names since.

## What the pages leave open, and what I decided

The larger ones are in `decided.jsonl`. Besides:

- What Work has to remember for itself (process IDs, folders of jobs, how far a round has come) lies in `work/` beside `places.json`, only for this person. It is no part of a project.
- The yes to try a proposal first counts as the yes to start it, because its address opens by itself.
- Tests can make the waiting times shorter with `CANON_IDLE_MINUTES`, `CANON_RETRY_MINUTES`, `CANON_PATIENCE_MINUTES` and `CANON_OFFER_MINUTES`. `CANON_DEBUG` prints errors.

## What was missing or wrong in the pages

- The Keeper has no call for writing `parts` into `canon.json`, so Work does that itself when a proposal that cuts a thing into parts is agreed to.
- The Keeper has no call to throw a small program away, so Work removes the file from `.canon/again/` itself.
- The Keeper refuses a second check of lines that are being tried. So several builds of one part are tried one after the other.
- The Keeper gives a worker the pages as they are now. For a round, Work writes the pages as they were when it began into the worker's folder, and records answers under the words that were tried.
- The Keeper gives more than its pages promise, and Work uses some of it: `k.place`, `k.since`, `k.file`, `k.data`, `k.agreed`, and `beside` for `k.sorted`. A new Keeper that is made from the pages alone may lack them.
- The Keeper's notes for the sorter are only those of what is in use. In a round Work adds those of what was just built.
- `share` can't refuse with "read it first", because there is no code for that. It says it in `says`.
- Two answers from two tries of the same build that disagree are "conflicting" for the Keeper. So the sentences about what has happened don't say that such a line isn't true any more.

## Lines that aren't true

- "Work writes nothing into a project itself": except for `parts`, as above, and for throwing away a small program. The Keeper's `adopt` writes `parts` only for what is built already.

## The lines that were mended afterwards

An earlier job said here that `lines.json` told what was seen for each of them. The `lines.json` of the next job was empty, so go by the one of the build that it belongs to.

## Mended on 28 December 2026

All with a pretend worker and a pretend Harbour, through `service()`, `relay()`, and once through the `Start:` line.

- A ticket that Harbour won't close: it was only kept as `untold` and sent as a message of the computer, which nobody gets while a window is open. It now stands among the sentences about what has happened, until somebody has looked.
- Too little money: a part that waits is no longer listed with $0. Going on with a round no longer halves what is left, and refuses if it is enough for none. Trying again what tickets say isn't so no longer asks for the least of all parts together.
- A check gave each go the whole amount as its limit. The goes of one part and one way of looking now share that part's limit (`group` and `cap` in `money.share` and `purse`).
- A round was `done` although a checker answered no line, and said that the money was used up. It is now `failed`, as long as nobody else has answered those lines. What is built is put in use as before.
- Harbour: two quiet minutes before a `DONE.json` counts, messages over 200,000 bytes, refusals that would come again, cost that comes later (`result/cost.json`, kept by the app for a week), one use counted once, the worker's own cost beside the receipt, and no path of the spool in the project.

## The job after that, on 28 December 2026

Seven things that others had seen, and two new lines. All with a pretend worker and a pretend Harbour. What was found at each:

- Too little money for a proposal: the pages were written before anybody shared out the money. Now it is shared out before anything is asked or written, and if nothing can be begun after all (for one that waited, say), the pages are put back.
- Take it, with a page that nothing leads to: a new page could take the place of the first page, so that no page or another one counted as the whole. The first page is now written into `canon.json` when that would happen. In a project with parts, such a page counts to the part of the first page.
- A round that never ended after it was cut off: **this wasn't seen here**, in some fifty ends by force. Two faults on that way were found and mended: a part that had finished was given no share of the money again and could be left out, and a job that had ended at Harbour was taken for one that was still going.
- A failed build was called "cut off", to the person and to the next builder.
- A silent checker: those who try lines failed already. Only whoever comes with a wish could be silent and count as done.
- A second build got the numbers of the first. Now only the same request does, and only while the builds aren't finished.
- Stop before anything was sent stayed "asked" with `relay --no-send` or without a Harbour client. A Stop in the moment when the job's folder was put together was lost.
- `X-Harbour-Intent: write` goes with each request that starts or stops a job.
- What a builder has to say something about is noted before they begin, so a line that they take out is missed. In a part that was only changed, those are the new, changed and to mend.

## What wasn't tried

- Of the job after that: a real AI and a real Harbour, the window in a browser, Windows and Linux. A checker with a wish that gives back neither a result nor a word: the pretend one always says a word, so it was only read in the code.
- Of the last mends: a real Harbour and a real AI; the window itself in a browser; the day after which the relay stops asking for a cost, and the week of the app; trying again what tickets say isn't so; a trial beside what is in use with a checker that answers nothing; the relay through a socket.
- The six hours of trying again, the ten minutes until the app ends, and a night's round: only with shorter times or smaller work.
- That a round ends when the next mend doesn't fit into the money, and that a line that somebody only looked harder at doesn't count as worse: only read in the code or tried with samples.
- A proposal from a branch in git, and `CANON_SHELF`.
- A price from Canon's own project.
- Of the lines mended afterwards: going on after an answer with the pages as they are by then; the answers *Accept it* and *Change the line* to what was wrong twice (only *Make anew* was chosen); the same mend tried again outside of a round; a remark with a proposal; the relay through a socket (`HARBOUR_LOCAL_SOCKET`); the window with any of it.
- `Start:` words for a person are told from a command by their shape ("visit …", "… in your browser"). Other ways of saying it may still be run.

## Mended on 29 December 2026

From the findings that others had after trying it:
- `tickets` lines always have `answer`. A yes that costs nothing but tells somebody is asked for, and every ticket that will hear something is named beforehand.
- The sentence about subscriptions stands beside every offer, whatever the worker.
- A branch remembers its own port. While an older version is still at work, `offer` and doing are refused and `status` says why.
- What was said goes on being read while each go deals with something. What is left is counted in `status`.
- After a build that failed, trying again stays with the proposal. A proposal whose lines are all true by now is made.
- `proposed` says who asked and in which words, what is new or different, how many lines and parts, the most it costs, and suggests looking for contradictions above 20 lines.
- "The owner saw" only where the owner saw it. A round that mends tries every mended line, and a line mended twice gets the question with both.
- Every question has a kind, a recommendation and says what happens without an answer.
- `relay` sends nothing from a worker's folder. `check` offers name what goes along, also `.canon-worker`.
- A worker that can't be started is said in plain words with what to do. A process that leaves its group is ended too.
- Large `lines.json` from Harbour is left out. Small offers list nobody with less than the least. The lines and new messages of a check after a ticket carry what the ticket says.

From the list "For work": mended are the second proposal from one place; "the same cost before"; the estimate for a small build (a guess from the number of lines, not tried against real costs); the builder's untried lines reaching the owner; `again` after a sort that goes wrong (the sort no longer takes the build with it); parts built side by side; the money left over at a check; the sentence for a ticket Harbour won't close (in `status` and `decide`); `build --no-wait` waits until the job lies in the spool (not tried, see below).

Left, because they are not this part's: the sentence of `status` at another computer and `stop --all` without a running app (command); why-texts in `decide --all` as printed (command; the data has them); hand-added unbuilt lines in `projects`, `save`/`same` with software that fits, copying twice (keeper); old words remembered after a fetch (keeper keeps its state while no file changes); a `--worker` script inside the project counted as software (keeper decides that from the commands in the settings, and `--worker` isn't there).

How it was tried: a pretend worker (a script) and temporary projects, through the service and through `node app.js` over its address, with a branch, two versions of the app, and a pretend Harbour on a socket for `relay`. Not tried: a real AI, a real Harbour or ticket list, the window in a browser, anything that needs the `harbour` kind of worker (refused from a worker's folder, so `--no-wait` and what `status` says after `relay` are untried), Windows and Linux, ten real parts side by side, the status after a relay.

Tried afterwards as well: the sentence above 20 lines, a mended line tried again and the question after mending twice, `.canon-worker` and the sort's list in check offers (both were missing until then), a 6 MB `lines.json` from a pretend Harbour, the price before and the estimate for a small change, and "seen by a checker" (the function only). A nonsense answer from the sort did not make it fail, so the path for a sort that goes wrong was not reached.

## Running in the background

A command or `visit` starts the app without a terminal. Started by hand with `node app.js`, it stays in that terminal, where Ctrl+C ends it. Closing the terminal doesn't end it: it ignores the hang-up, and ends ten minutes after nobody needs it. `launch` names the project's folder, `CANON_SHELF` and `CANON_HARBOUR_SPOOL` in full, because the app starts in another folder than the command. Tried on a Mac only.

## Mended on 30 December 2026

The two faults named for work. Seen with a pretend worker, the finished Keeper and window, stand-ins for the picture and the workbench, through `app.js` over its address and in Chromium, wide and as wide as a phone. No real AI, Harbour or ticket list.

- **A copy made with share held the words of a ticket.** The words travel inside other text (`Asked for by …`, each line's `asked`, a reader's name and about, notes, what a checker saw), and only the lists of tickets and of what was said were cut down. Now a proposal in a copy is asked for without them, and everything that was written goes through `private.js`, which writes `…` for a quote. The same file does that for what a checker or a reader saw before git gets it, in `answers.json`, where the same words were found.
- **What `private.js` takes for a quote:** a title; a whole sentence of three words or more; five words in a row, four of a title. What stands on a page or in a proposed line stays. Shorter pieces and words that say the same in another way aren't found.
- **Changing a part that was only made anew had `last: null`.** `last` was only filled where the work was the same. It now holds what building it the other way took, for both directions. The sentence about it was only in the offer of a round, and is now in every offer and in what `make` says before its yes.

Not mended: what a builder writes into `NOTES.md` isn't gone through. Builders aren't given the words of tickets. A pretend one that wrote a title all the same got it into `made/NOTES.md` and `notes.md`, which git gets; the copy left it out. What was written into `answers.json` earlier stays as it is.

## Tests from the pages (30 December 2026)

`verifying.js` runs them: a copy of what was built, a new data folder, without the Harbour variables. `serve.js` serves a web page for them. They are jobs of the kind `verify` (worker `null`, cost 0), the turning is a job of the kind `sentences`.

What Work counts on from the parts made at the same time:

- Keeper: `k.verifying`, `k.verified`, `k.turned`, `k.trying` (with `{}` to clear), `k.sorted` with `tests` and `mend` with `number: null` for a pack's line, `k.begin` of the kinds `verify` and `sentences`, a `lines.json` in the folder of a `sentences` job, `ask verified`. The Keeper chooses the packs, also Screens when none is named. Without `k.verifying` everything goes on as before.
- A `noes` entry of a pack also has `sentence`, the pack's sentence, which the builder's `lines.json` needs. The forms don't name a field for it.
- Verify: `words`, `faults --new`, `turned`, `.verify/going.json`.

Where forms seemed missing: the sorter's answer about a "no" (`tests: [{ n, is, ask, page, keep, gone }]`, in Work's message), and `verified.runs` (`when, build, with_test, lines, faults {noticed, planted}, wrong, seconds`).

Tried with a stand-in around the old Keeper, a stand-in for the new commands of the old Verify, a fixed program as worker, the Screens pack and Chromium. Not with the new Keeper, Verify or Command, and no real AI. Not tried: a `no` that is the test's mistake, `turned` with a part, what a checker's `lines.json` gets in `seen`, a whole (`*`) over several parts, a build without a round, a proposal tried beside. Planting all faults for a two-line page took 8 minutes.

## Stories, and what was seen with all parts together (30 December 2026)

- `made.js` `withoutPlaces`: a `Start:` or `Prepare:` command loses its own `PORT=` and `DATA_DIR=` wherever Canon starts it (the tests, `open`, the trial after a build). What a person agreed to is still the command as written.
- Money: turning gets only what trying doesn't need (`money.js` `needOf`, `sparedForTurning`), in the offer, in a check and in a round. A refusal doesn't name less than was given.
- A check begins the jobs that wait for the tests at once (`rounds.hold`), so `start` answers with them and `wait` waits, also when the turning fails.
- Tests run once. `verify.mjs faults` runs behind, without anybody waiting (`ctx.tests.planting()` keeps the app awake; stopping everything halts it).
- Stories: the sorter's message has the new form, `there.json` comes from `verify.mjs there` (only where the start command was agreed to), and a line whose story couldn't find something by its name goes out once more.
- Proposals from a reader or a sorter: a row of a table is found, only carried lines are counted, and what has no place is kept as an idea.

Forms that seemed missing: what `there` prints (taken: one JSON object on stdout), and that `faults` holds the answers there are and writes `lines.json` anew (counted on).

Seen, and not changed: `check --trust` of code that isn't in use yet doesn't ask about its `Start:` command, so its tests wait for `canon verify`. A command worker that reports no cost counts with its whole limit, so in a round little can be left for checking.

Tried with the new Work, the finished Keeper, Window and Command (with a stand-in `tests.js`), a stand-in Verify, a pack of two steps and two sights, a fixed program as worker, and Chromium at 1400 and 390 wide (empty stand-ins for picture and workbench). Not tried: the new Verify and Screens steps, a real AI, `stop` while faults are planted, `open` of an app with `PORT=` by itself.

## Two lines of "Tests from the pages", and a round that goes on by itself (30 December 2026)

- **Not tried again on the same build** (`verifying.js` `printOf`, `keep`, `onlyNew`). The answers are kept in `.canon/verify/PART/work/.tried.json`, which git doesn't get, for the last four builds. The build is everything that was made, but not the pages, with how it is started, the settings for the packs in `canon.json` (not the places) and the packs. `canon verify`, also with `--quick`, `--only` or `--everywhere`, runs what it is asked to.
- **A call that is missing in Verify:** "try only these tests, and take the others as they were". Without it, Work hands the kept answers to Verify as a run that was stopped (`.verify/going.jsonl`, whose form isn't in `form.md`) and has it go on with `run --on`. The first row of that file is Verify's own, so a run is begun and killed as soon as the row is there. If Verify ever can't go on like this, everything is tried, as before.
- The same cause did harm when faults were planted: the progress that is shown is written into Verify's own folder (`trying.json`, by the Keeper), so after any run longer than a second Verify took the folder for changed and tried the whole suite again. Work now goes over the kept answers once more before planting. It would be better if Verify left that file out, or the Keeper wrote it elsewhere.
- **A button that says nearly the same:** this is said to whoever turns lines and to whoever sorts (`messages.js`). Only that the messages say it was checked. No AI read them.
- **A round whose builder and checker are both Harbour goes on by itself** after the app was ended or killed, also when nothing of it was at Harbour just then. It needs `CANON_HARBOUR_SPOOL` in the environment. One that was stopped doesn't. Jobs that turn lines are now waited for like the others, in a round and outside one; before, they were sent a second time, or their answer was thrown away. The order needs no new call: `start` with `round` goes on with one that was cut off, as it did.

Seen, and not changed: in a round for a project of which nothing is built yet, `trust` didn't agree to a pack of the project's own, so turning its lines failed with "Nobody has agreed yet". If the app is killed in the moment between noting a job for Harbour and laying its folder into the spool, the job fails with "Its folder in the spool is gone"; nothing is sent twice.

Tried with the finished Keeper, Window and Verify, a pack of my own with one step and one sight, a small program that answers the spool as the relay would, and Chromium at 1280 and 390 wide (empty stand-ins for picture and workbench). Not tried: a real AI or Harbour, the new Verify and Command, `canon order`, a stop while only the new tests run.

## A job's minutes begin when Harbour has begun with it (31 December 2026)

- **Cause:** the app counted a Harbour job's minutes from `at` in `dispatch.json`, when it was linked. A job in Harbour's queue used up its own time.
- **Now:** the relay writes `began` into `dispatch.json` from the receipt's `startedAt`, asking at each pass until it is there. The app counts from `began`, and until then the job is `waiting`, has no `started`, and says why. It waits two hours at most, from `at`, and then fails, and Harbour is asked to stop it.
- **The same cause elsewhere:** the time of a round, a build, a check, a `say` and the light counted the queue too, and so did what a job "took the time before". The first doesn't count the time in which jobs only waited for their turn (`jobs.js` `clock`), the second comes from `started`, which is `began` now. `--pending`, `--report` and `late.json` count from `began`.
- **Also mended, seen while trying:** `bring` read `DONE.json` before it asked how the job stands, so one that finished in between was brought back as having left no answer.
- **Forms that were missing:** `--pending --json` has `waits_for_turn` and `minutes` beside `minutes_left: null` for a job that hasn't begun; `--report --json` has `waits_for_turn` and `began`. `ask jobs` shows such a job as `waiting` with `started: null`.
- **For Command:** a round's `minutes` is no longer a limit by the wall clock, as far as jobs wait at Harbour. Who has promised an end by the clock, as `canon order` has with `most.minutes`, has to watch that itself. `canon wait` doesn't print a job's `why`, so it doesn't say there that a job waits for its turn.
- **Tried** with a pretended Harbour, the real relay and app, and Chromium at 1400 and 390 wide (empty stand-ins for picture and workbench). `CANON_TURN_MINUTES` shortens the two hours for a try. The check for a worker's folder was taken out in the copy for trying. Not tried: a real Harbour or AI, `canon status` and `canon wait`, the two hours themselves, a round cut off by its own time.

## What is cut into parts already isn't cut again (31 December 2026)

- **Cause:** the reader was asked about cutting whatever the project looked like, and any answer with two or more `parts` stopped the round with "Cut it into N parts".
- **Now:** for a project with parts (`l.cut`), `messages.js` `read` leaves out the question and `parts`, and `wants.js` `read` leaves `parts` aside. What the reader found becomes the usual proposal and the advice to every builder.
- **Left over from before:** a proposal "Cut it into N parts" that is already waiting keeps its title. Its yes now builds the parts that its lines touch (`offers.js` `scope`). The round that stopped for it stays `asking`; passing over it is Command's.
- **Forms:** none seemed missing on Work's side.
- **Tried** with a pretended worker, the finished Keeper, Window, Command and Verify, empty stand-ins for picture and workbench, through `app.js` and in Chromium at 1280 and 390 wide. Not tried: a real reader, `canon order`, the yes to "Cut it into N parts" by pressing in the window (the stand-in picture can't show its lines; the call was made instead).
- **A mistake while trying:** the window's "Make it" uses the default worker, so five test runs started the real Claude Code. In a copy for trying, replace `kinds/claude.js` and put a dud `claude` on `PATH` before pressing anything.

## Asking both, and the money lines (31 December 2026)

- **Asking both** (`dock.js`): Work had no `dock`. Now it runs the docked part's `ask.command` in the project's folder (trust once), reads the JSON lines, reports progress with `k.asking`, and writes only after `end` with `k.asked`. Failure, early end, 30 minutes and stop are `failed`; a second is `busy`; `stop` ends it. Counts on `k.asked`, `k.asking`, `k.agreed`, `k.agree` and the `docked` ask, which the finished Keeper doesn't have yet. Tried with a stand-in for them.
- **40 for sorting:** `asideOf` used fifty cents; now forty.
- **Going over:** every offer says that those still at work can use beyond their shares, and the 'never more than' refusals carry the clause (`OVER`, `BUT` in `money.js`).
- **Unknown costs:** offers, a round that goes on and `status` say how many count with their whole limit (`unknownIn`, `unknownSays`; the budget's start is read from `places.json`).
- **Sum with unknown:** checked, nothing in Work measures a budget by known costs.
- **Window's budget question:** not Work's; not changed.
- Tried through `service()` and `app.js` over its address; no real AI, Harbour or window. A real round that overspends was not tried.

## A copy to show: `docked`, and one file (31 December 2026)

Three lines of `app/work.md` were new. The first only leads to `window/copy.md`; it is so, `share` writes that copy (seen below). The other two were not so.

- **`share` wrote `standing` and `status` in the wrong form, and no `docked` at all.** Cause: `share.js` was written before the pages said what `project.json` holds for them. `standing` was `{ sentences, pages }` and `status` was the project's own answer with `pages` added, and nothing asked `docked`, so a copy of a project with a docked part could not open it (the window answered "That isn't in this copy"). Now `standing` and `status` are each `{ project, pages }`, and `docked` has one answer for each docked part under its name, plus the part's `sentence`, which the window needs to make the list without a part from them. **The list without a part isn't written as a list**: a JSON value can't be a list and also have a key for each part, and the window (`api.js`, `fromCopy`) takes the second and makes the list itself. So "without a part" is carried by those answers, not by a separate list. The same cause had no other harm: everything else under `ask` is written the way the window reads it.
- **`share` with a `folder` that ends in `.html` wrote a folder with that name.** Cause: nothing looked at the ending. Now it writes one file: `docked.css` and `docked.js` of the window as they are, a heading with the title, the answer of `docked` for `part` (the first docked part without it) with the page's newest words as `text`, and a short call that draws it with `can: false`. No other file and no address in it. It passes through the same `private.js` and `…`/`~` cleaning as a folder copy, and the cleaning now also takes the project's real path (not only the one that was given), so a folder behind a link doesn't show. An existing file needs `agreed: ['replace']` (refused as `replace`); a folder of that name, the project itself and `canon/` or `.canon/` are refused; no docked part, or a part that isn't docked, is `not_found`.
- Tried: a project with one docked part, `share` to `out/bookings.html` (with and without `part`, again without and with `replace`, into `canon/`, a part that doesn't exist, a project with nothing docked), the file opened by `file://` in headless Chrome (five views drawn, no request to any address, `grep` finds neither the home folder nor the project's path), a folder copy served on `127.0.0.1` and opened at `#/docked/bookings` and at the start (first sentences with "Open bookings"), and the `Start:` line on an empty `DATA_DIR`. `docked.js` has no `</script`, and the file would refuse itself if it had.
- Not tried: `canon share` from the terminal (Command's code was read, it sends `{ folder, part }` as this takes it), a phone, a double click in a desktop browser (only headless Chrome with `file://`), the picture and the workbench (not here; two empty stand-ins were used in the scratch copy), a copy opened by the app's own address.
