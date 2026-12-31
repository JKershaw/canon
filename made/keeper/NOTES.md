Start: node keeper.js
Packs: node, storage, reading-from-github

The Keeper has no window and no server. Other programs use it: `import { keeper } from './keeper.js'`.
By hand, `node keeper.js FOLDER` says how a project stands, for example `node keeper.js ~/plant-diary`. Without a folder it says how to use it, and ends.

It needs Node 22 or later and nothing else. With `git` it reads histories and repositories, without it only folders and GitHub.
What it knows goes into the project's `.canon/` and into `~/.canon-app/` (or where `CANON_HOME` says).

## Packs

All three are named by the pages or fit them. I chose none beyond them.

## What the pages left open, and what I decided

- Writing: every change is prepared as a whole, noted in `.canon/tmp/unfinished.json`, and then put in place. Whoever opens the project next finishes it or takes it back. `.canon/lock` holds who is writing, and a lock of a program that is gone is passed.
- Beside the files on the pages there are `.canon/last.json` (the highest numbers ever used, so that none comes twice), `.canon/packs/NAME.md` (a copied pack as it was, to see what changed since) and `history/by.json`.
- A few names more in the files: `also_fits`, `used` and `trying` in `job.json`, `in` and `sorted` in answers. A builder who tries its own work has `check: null`, and the answer's source is then its build. An AI's answer in a terminal has the source `terminal`.
- After a check that nobody has sorted yet, the Keeper puts what came out wrong on the owner's list itself, without a recommendation. A sorter's list takes its place.
- The question whether packs that a builder chose shall stay is asked by the Keeper when the build is put in use, because no other part does it.
- If it isn't known what a neighbour was, an answer isn't called out of date for that.
- A job whose cost isn't known counts against the budget with its whole limit.
- Work, proposals and wishes that failed or wait on another computer aren't part of the next step here.
- What a worker explains about a project that is only for looking is kept in the home folder, beside the copy of the repository.
- Files that somebody put into the folder for what was built are kept with the build that goes out.
- Putting a stock back also takes away pages that came later. They stay in the history.
- An unused picture is deleted once it is an hour old, because a younger one may be about to be named.
- Some names that the parts Work and Command use aren't in Its calls. They are there: `whole`, `goes`, `since`, `file`, `data`, `proposal`, `tickets`, `agreed`, `agree`, and `parse` in `pages.js`.

## What was wrong, missing or impossible

- With the pretend worker, `canon share` ended with "The window that belongs into the copy isn't there", because that part isn't here.

## Lines that aren't true

- "**Choose a folder…** opens the computer's own window for that": that is in Work. The Keeper only gives the list of folders for the app's own window.
- Several lines have a half that belongs to the window or to Work, such as how something looks or that somebody is asked first. In `lines.json` each of these says which half I saw.

## What I couldn't try

- Real workers: all building and checking was done by a small pretend one.
- The real GitHub and private repositories. A repository on this computer and a pretend GitHub stood in for them.
- A power cut (programs were killed in the middle of writing instead), a full disk, Linux and Windows.
- The window, and a copy to show.

## Since the last round

- Software that was there already (`own.js`, `keeper/own.md`): found in made/, the root or another folder, and tried before anything is built. A check takes a copy into `.canon/builds/`. It is never written to.
- Looking writes nothing into a project. Versions found then wait in `~/.canon-app/found-pages/`.
- An address with something before the @ that can be a password is refused.
- Mended: folders nearby (links, folders called Library or Applications), why a line turned, "good place to stop" after a build was put back or made to the same files, and the id of a commit with a page that git leaves out.
- `adopt` also takes `{ copy: true }` and `{ own: FOLDER }`.

Looked over once more by whoever took it on:

- A token behind the `?` or `#` of an address came back in the command's hint. Such an address is refused, and a password in a pack's address in canon.json isn't shown.
- "Good place to stop" now also goes before an unopened build, what is new and a failed job, and stays after stock is taken.
- An answer could remove itself when its checker had seen earlier ones, so a line showed untried or an old answer.
- Folders nearby: ~/Applications is looked into, and a link that leads to a description says so.

Still not as the pages say, because of finished parts that use the Keeper:
- `canon build` without a name leaves software that was there already out with the wrong reason, "nothing on its own pages has changed since it was built": Command looks for the state `unknown` (`theirs` in work.js), and it is `not_checked`. Work, asked without Command, would build the only part.
- What a command on the command line names still counts as software of one's own: Work gives the Keeper only the word `command` for a `--worker`, and not the command.
- `canon explain` is refused in a project that is only for looking, also with one's own command (Command).
- Nothing offers the choice between folders; `own` goes into canon.json by hand.
- With .canon/ left out of git altogether, the commit and the folder have other ids: two lines of the snapshot page pull apart there.
- Left-out `perhaps_changed` parts aren't named when nothing else is to build; lines that another check tries are left out without the job's number; the sorter's `can` comes without its `lines`.

Not tried: real workers, Work's rounds and opening one's own software (from a worker's folder Canon starts none), the window in a browser, GitHub or any real repository, Harbour, Linux and Windows.

## The round after that

- Mended: an answer of whoever looked for what was missed settles every answer that was there when they began, so why a line turned is said; `folders` also looks two levels down from the open project; what `tests`, `workers` and `tickets` in canon.json name is no software of one's own.
- Left as it is: with little care, "Nobody has used it from beginning to end yet" comes before "a good place to stop", because that use is part of what this care asks for.
- Tried once from beginning to end with `canon` itself (Command and Work from parts/) and a pretend worker in the project: matters, care, check, the use, stock, then usual care and a check for what was missed. My pretend worker failed at sorting, so sorting wasn't tried.
- Not tried: real workers, the window, GitHub, Harbour, Linux and Windows.

## Canon's new address

- Canon itself is at `https://github.com/JKershaw/canon` (`remote.js`). The list, the copy that came with the app, and the `from` of a kept pack follow from that one place.
- Old addresses that are already written down are not rewritten. A pack that canon.json says is from `.../canon-research` is now fetched from there, and no longer compared with the pack that came with the app.
- Window and Command (parts/) still write the old address: the window's "Canon itself" button and "Read the whole page" open it, where the pages that came with the app are no longer shown, and `canon projects --forget` of the new address says it is off the list although it stays on it.
- Tried with git pointed at a repository on this computer, and without git with a pretend GitHub. The real GitHub wasn't tried.

## Faults seen by others, mended

- words/ holds the pages that builds were made from; old words are looked for there, then in every ref, and a miss is never remembered.
- What goes into git is cleared of this computer's folders and local addresses (`localNames` in util.js).
- "The same" and `fits` note the pair of words with the build, so that they hold after the next save.
- Software of one's own that was tried stands as done or not true. A part with untried lines no longer says that everything is as it should be.
- Matters most and not true or untried comes first in `status` and `review`. What came true includes first tries.
- Also: "1 cent", the package name, stocks.json and rounds.json as their page says, .canon-worker in `goes`, one copy when pressed twice,
  a fetch by somebody else is seen by the running app, one proposal per folder, one sentence for many touches, why it turned after a hand edit.
- Not the Keeper's: the sentences in `check` and `build` (H1, H12), `tests` before a check, what Window doesn't show (elsewhere, unreachable,
  the copy's opening), the menu for explaining, `canon adopt` without a copy (command.md says it doesn't copy).
- Left: snapshot.md's "last observation that isn't superseded" against "the owner's answer settles a line".
- Tried with `canon` from parts/ for what needs no worker. Builds and checks went through the Keeper's calls, because .canon-worker
  above this folder lets Canon start no worker here.

## A large project, and two sentences

Mended, of the faults seen in the app (those for Work and Window are theirs):

- Slow large projects: each page's old words were looked for with their own four starts of git. Now all that are wanted go into one `log` and one `cat-file` (`oldWords` in `load.js`). What git didn't have is looked for again when a branch, ref or HEAD is another one or history was fetched, which `stampOf` in `git.js` sees from the files without starting git. Where the folder is in git is remembered the same way. A project that is only for looking reads its words/ in one go.
- `proposed` printed `[object Object]` for a `from` whose name was wrapped twice, and a line given as something other than text became one. Who something came from is worked out in one place (`fromOf` in `proposals.js`), also for `projects`, which said "It came from ." without a name.
- A sentence that ends with somebody's words gets no second mark (`ended` in `util.js`).
- The app says `@jkershaw/canon` to GitHub.

Tried with the whole app from parts/ on made-up projects, in a browser at 1400 and 390 pixels. The window needs the Picture part, which isn't here: a stand-in took its place, and no view but the log was seen. The pretended GitHub was a stand-in for `fetch`. Not tried: workers, the real GitHub, Linux and Windows.

Still slow, and not the Keeper's: Work asks `status` and `project` once for every proposal (for `proposed`, in Work). With 186 proposals "192 more" in the log took 5.0 s and takes 3.9 s now, about 1 s of it the Keeper working out the proposals.

## Tests from the pages

`verified.js` is the Keeper's half: `verifying`, `turned`, `trying`, `verified`, `k.sorted`'s `tests`, and the ask `verified`. `.canon/verify/PART/said.json` also has `own`: what the Keeper wrote into turned.json and places.json (so that what a person changed stays), what a sorter said of a test, the pack sentences to mend, and what a checker hears.

Where the forms in which the parts meet leave something open:

- `k.verified` takes the work folder or its `.verify/`. It reads `verify.json` there for the packs, and takes `file` in lines.json as seen from that folder.
- `turned` in `k.verifying` is the whole of turned.json, `{ lines, places }`.
- files.md names `places.json` and nothing says what it holds. The places of turned.json are written there too.
- Asking and doing has no name for "this pack can try things". `packs` answers `tries: true`.
- Two things are noted that no page names: `doubted` on an answer whose test a sorter called wrong, and `knew_tests` on a check that tried a disputed line again.
- What `left` and `needs` say lies in `work/trying.json`, because it is about this computer.
- Nothing says who puts the `project` that Work gives Verify and `places` together.

Rows of tables: a proposal, an answer to decide and `after` take a row as the file has it, and a line that can't be written onto its page is refused with its number. Still lost, and Work's (`parts/work/wants.js`): `change` drops a change whose `was` is written as `| a | b |` without saying so, and `read` says "N gaps" counting what it didn't carry and ignores what was refused.

Tried with Verify from parts/, the Screens pack and small apps, and with the whole app in a browser at 1400 and 390 pixels (a stand-in for Picture). Planting all faults took 7.5 minutes for a page with one button and one field. Not tried: the new Work, a real worker, `verify.packs` and `verify.parts`, news to a listener, Linux and Windows.

## Lines that couldn't be turned, and new words

- A line with a `why` goes out again when the words of the packs are other ones than it was turned with. `turned.json` has `packs` for the last turn; each such line also has its own in `said.json`, so that one which a worker didn't send back isn't lost.
- Which words a pack has only its `pack.mjs` says, and the Keeper doesn't run code that may have come from elsewhere. So `packs` is a hash of `pack.md` and the pack's code, not of the list of words. A change of the code without a new word sends those lines once more. A page added to a pack doesn't.
- `turned.json` from before this has no `packs`: its lines with a `why` go out once.
- What a person changed now also stays when its line has moved to another page.
- The words that a worker was given are noted when `k.folder` makes its folder.
- "tried by N tests" counted a story as one already.

For the other parts: nothing in the calls changed. Work writes `words.json` into the worker's folder, which is gone before `k.turned`, so no form hands the Keeper the words themselves.

Tried: the Keeper's calls with a pack of my own (two steps, two sights), and the app from parts/ with a fixed answer for the worker, in a browser at 1400 and 390 pixels (a stand-in for Picture). Not tried: the new Verify, Work and Command (parts/command has no `verify` command here), stories run for real, a worker started by Canon (.canon-worker above this folder), Linux and Windows.

## A part that exists twice (docked)

- `docked.js` holds all of it: reads `canon/docking/PART/` (`docked.json`, `seen.json`, `decided.json`) from what was read of the project, so it is the same for a folder and for a repository. It gives `ask('docked')`, `do('settle')`, `k.asked` and `k.asking`.
- Written only through the one way of writing (`core.write`): `k.asked` writes `seen.json`, `settle` writes `decided.json`. `docked.json` is never written. `when` of `seen.json` is taken after the app has noticed the pages, so that a page changed before asking isn't "changed since".
- `stale` is the page's last commit, the last time the app saved it or found it changed (not the very first look), or the file's time if it isn't committed.
- Files of `canon/docking/` are left out of the pages and of "other files among the pages" in `load.js`. Without that every builder was given them, which the docking process forbids. Software lying beside a docked part isn't taken for its own (`own.js`), or the app offered to check it.
- A docked part that was never built keeps the state `never_built` (the list of states has no other) and has `docked: true` in `status`. `next`, `goodEnough` and the first sentences leave it out. Work's offers still treat `never_built` as to be built, which is Work's.
- What I couldn't try: Work's `dock` (the command that asks both) and its question about trusting the command (`k.agreed` / `k.agree` take any text), the window's view of it, a project only for looking with docked files, a docked part that was built here, and more than 20 runs.
- `settle` takes `by: 'ai'` as `answer` does; a choice for a difference is refused, only words are taken for it.
- Test runs without `CANON_HOME` wrote to `~/.canon-app/` (the list of projects), because the folders were opened as projects.

