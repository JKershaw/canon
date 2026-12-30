Start: node verify.mjs all examples/notes
Packs: node, storage, plain-words

# Notes

`examples/notes` is a small web page (all yes), `examples/counter` a command that saves a file, `examples/library` the library of the example page (ends with a "no", see below). `node --test test/verify.test.mjs` tries the command, including hanging, crashing and left-over programs (about 10 minutes). Needs no packages. Tried with Node 25.9 on macOS only.

## Packs
`node` is what "Made with Node" means. I chose `storage` (files written whole, damaged files reported and left alone) and `plain-words` (what the command prints).

## Decisions everything rests on
- A sentence is read by matching it against the words that the packs bring. Nothing is guessed.
- Every worker is its own process group. A guard (`lib/guard.mjs`, a process of its own) ends each worker with all that it started: its group, its children's children and the groups they lead. It does the same for everything when its input closes, which is when the command ends, is stopped or is killed. It learns parents and groups from `ps` every 250 ms, and a worker names at once each program that it starts in a group of its own. Without `prepare` a worker does one start and is ended. With `prepare` it is kept for further starts until something hangs, crashes or fails, or the command ends.
- Tests share a start when place, situation, action and thing are the same and their promise only looks. One promise that doesn't only look, and has no `before`, is asked last in that start. All others start alone. If a shared start breaks off, the unanswered tests are tried again one by one.
- A test is its text. The same text from two sentences is one test with both.
- `faults` makes the list afresh for each fault and tries it in two rounds: first one start for each sentence, then the rest, without the tests whose sentences have all said no. `list.json` and `suites.json` stay those of the thing itself.

## What the pages left open, and what I decided
- **A line** is what the Keeper's page about lines says, as the form now asks: a paragraph, a list item (an item under another is its own), or a row of a table other than its heading, its cells joined with `: `. A quote or code belongs to the paragraph or item before it under the same heading, and is part of its `words`. A line that only says "Made with …" is none. All 92 lines of the `lines.json` of the job of 2026-12-30 come out word for word; the Keeper itself wasn't there to compare, and nothing there had a table. A wrapped row that starts with `#2` or with a number other than 1 goes on the paragraph. A pack's item counts its further paragraphs too. A paragraph of several sentences gives several.
- **Only a part.** Sentences are read from a line's own words, never from its quote or code. A line with a quote or code under it, whose own words are in the form, is tried, but has `part: true` and is never "yes" unless `turned` or an AI gives sentences for the whole. Without `turned`, a line only partly in the form is tried, listed in `untold.json` and "untried", as before. A line of which one sentence has no test (not reached, left out as opposite or as never to be done) is "untried" too.
- **`turned`** holds only for a page's lines that aren't wholly in the form. Its sentences go through the same check as an AI's answer: one that isn't in the form refuses all of that line's. A line with an entry is never given to the AI, also when the entry was refused. Only a partly turned line has `part`; it isn't listed in `untold.json`, as it did give sentences. `why` is taken from `turned` into `untold.json`.
- **Quick and "said yes".** Quick has a test of every sentence that didn't say "no" the last time, so also of one never tried. One that only "couldn't tell" isn't owed a test, and gets one only if there is room.
- **`faults --new`** takes or makes the answers without a fault first, as every `faults` does (see below). Then it plants a fault only for sentences that have no proof and have a test (or none yet) that hasn't been tried with that fault, and tries only those tests. What was tried with which fault is in `memory.json`, and is forgotten when a file of a pack changes. Proofs and `faults.json` of earlier times are kept. After a change of a pack's code, `faults` without `--new` also makes the proofs afresh.
- **`going.json`**: `seconds` is how long the step has gone on, `left` how many seconds it still needs, or `null` where nobody can tell (reading sentences, listing). `tried`, `of` and `no` add up over everything that the step tries, so with `faults` `of` grows. `step` under `all` is the one of the four that goes on.
- **Exit code** follows the tests tried, plus unreached things and opposites. "Not proven" and "untried" lines alone don't change it, or nearly every run would end with 2. So exit 0 does not mean every line is proven.
- **Opposites**: a sentence and its `Not so:` both on the project's pages (or both in packs), or two promises that differ only by "not", "never" or "no longer". Both sentences are dropped altogether, also for the things they didn't clash about.
- **AI**: if any row of its answer is not in the form, the AI is told which and asked once more; if a row still isn't, the whole answer is refused. `NONE` alone isn't asked again. The answer is kept in `.verify/memory.json`. A line refused by the build before this one stays refused until its words or that file change.
- **Values**: a `Not so:` sentence with a value counts as a sentence that gives it (as before).
- **Fits**: only `false` leaves tests out. If `fits` throws, the tests stay and this is told as not reached.
- **Gone** is what the thing has and the faulty copy hasn't, both looked at afresh. If the faulty copy can't be looked at at all, nothing counts as gone, the old list is tried, and that is told.
- **Left out once noticed** is for `faults`. `run --fault` tries every test, ends with 2 when something is gone, and makes its quick suite from the faulty list.
- **Limits**: as in the form. A step of a story gets half a second on top of its 40, so that one that waits 40 still comes back. `prepare` counts as starting (60 s). A worker that says nothing for 5 s longer than the call may take (at least 25 s) is ended. A pack's `finish` is waited for up to 25 s.
- **`run --fault`** writes `answers.json` and `lines.json` like any run, but isn't remembered for "said no last time". Only `faults` marks sentences as proven, and they stay proven until the next `faults`, also if a pack's code changed.
- **Old suites**: if the list has changed, `run` makes the suites again and says so. A changed `sentences.json` needs the `list` step (or `all`).
- **Quick** aims at 60 s with the lanes of `--lanes`. It counts a start, stop and `prepare` as measured, and for each test the time of the run before, or else the time that looking at its place took. A "no" counts twice. `run --suite quick` makes the suite again when the stored one would now take over 75 s and a new one is shorter.
- `memory.json` and `going.jsonl` are files of my own beside those of the form. `going.json` is the form's.
- **Never**: taken out of the list, and again by `run`, `faults` and `compare`, also when the line was added after `sentences.json` was made. It covers `NAME (2)`. Without an action, the thing is still looked at by promises that change nothing. `every KIND` is taken too. A line that starts with "Never:" and can't be read gives a loud warning; the run goes on.
- **First place**: a test with a thing is made in the first place where that test can be made (so a promise that is only for phones is still tried on the phone). A sentence that names a place is tried there as well. `list.json` has `also`, and `list.txt` ends the line with "(also in …)". With `faults`, a test that moves to a later place is first tried without the fault.
- **A run that was stopped**: `answers.json` has every test of the run from the start. Those not tried are "can't tell", and `saw` says that the file isn't complete. Each answer goes into `going.jsonl` at once. `answers.json` is written after each answer up to 500 tests, and less often above that. `run --on` keeps the suite, fault and `--only` of the stopped run, and takes the answers that it has, also "can't tell", without asking again, even if the thing has changed since. A "no" that hadn't had its second try is tried again. A run without `--on` starts over. `faults` and `compare` can't be gone on with.
- **Told together**: same sentences, and the same `saw` once names, values, places, quoted text and numbers are taken out. "Easiest by hand" is: no situation, then no action, then the least to type.

## Unclear or wrong in the pages
- "each thing by its kind and name": a test can have three (the one acted on, the one asked, the one of the situation). The situation's thing is written after the situation, as "(with the door "front")".
- "A situation without values of its own is written with those that the sentence gives": I read it as: the words' places are filled from the sentence; a situation with places isn't used for "Whatever is done".
- The form has no "While …, every KIND PROMISE." without an action, and no "While …, whatever is done". Both count as not in the form.
- "Every answer is yes": answers of tests or of lines? See exit code above.
- "crosses it with the sentences": actions with places for values are tried under "Whatever is done" with the values that other sentences give. With none, this is told as unreached.
- In the library, the big dictionary still has "written down" tests: `Not so:` takes away only the one sentence. So that example says "no" once, which follows from the pages.

## What doesn't work yet, or not fully
- A program that isn't started by Node's `spawn`, takes a group of its own and loses its parent within 250 ms (a fast daemon) isn't found. Without `ps` (Windows) only the worker's group is ended.
- A program that a pack starts while it is being loaded, in the command's own process, isn't ended.
- If the guard itself is killed, only the workers' groups are ended.
- Telling "no"s together can put two causes into one when they differ only in a number (status 404 and 500) or in a word that is also the name of a thing.
- The tries of a second "no" are made one after another within a start. 100 "no"s of one start take 100 times as long as one, also with 3 lanes.
- A run that is killed by force leaves `lines.json` as it was at the start: everything that was asked is "can't tell" there.
- Tests run at the same time (3 lanes), so a pack that uses a fixed port or folder needs `--lanes 1`.
- With `--lanes 1`, listing now takes one start for each place. Before, one start did all places. With many places and a slow start this is slower.
- With `prepare`, a program that `start` starts and `stop` doesn't end stays until the worker is ended.
- On Ctrl-C, `finish` isn't called. Programs that `prepare` started are ended. A folder stays.
- The first quick suite doesn't know how long actions take, or how long a promise is waited for. It can take longer than a minute.
- Only the `prepare` and `finish` of the pack with `start` are called. Each lane has its own `ready`.
- The `--ai` step was tried with stand-in scripts only, not with a real AI.
- A `faults` run that is killed by force can leave `going.json` behind. The next command removes it.
- The screens pack was tried on macOS with two small apps: the good one said yes to all 40 tests and all 11 faults were noticed (about 7 minutes); the faulty one got its 5 "no"s. `faults --new` after that took 22 s.
- `lines.json` of a run has no line for headings, code or quotes.
- "Planting them all takes about as long as a few runs of the whole suite" doesn't hold in general. A sentence that doesn't notice a fault has all its tests tried, so it grows with the number of faults, and each confirmed "no" waits 3 s twice. With 40 tests, 8 faults and one sentence noticing each: a run took 4 s, all faults 84 s.
- A project whose things have new names at every start would have "gone" things with every fault.

## Speed (2026-12-30)
Measured with a thing whose start takes 1 s: 6 places, 2 notes and a button, 2 situations, 3 actions (one takes a value, and three sentences give one), two "Whatever is done" sentences, 3 lanes.

| step | before | after |
| --- | --- | --- |
| `all` | 63.5 s, 169 starts, 390 tests | 47.5 s, 126 starts, 246 tests |
| `run` | 61.9 s, 168 starts | 44.3 s, 120 starts |
| `run --suite quick` | 61.7 s, 168 starts | 44.3 s, 120 starts |

The fewer tests and starts come from one changed line: "Whatever is done" now takes the first value of an action, not each.

With 20 places, the first `all --suite quick`: before 111 s and 301 starts (698 of 1300 tests), after 69 s and 183 starts (335 of 820). Of the 69 s about 7 s are making the list.

The bench has no `prepare` and no promise that changes something. Those two are tried in `test/verify.test.mjs`, without times.

## Stories, and `faults` with the answers that are there (2026-12-30, second job)
Mended, of what was seen when all parts ran together: `faults` no longer tries everything again and writes over `answers.json`; `there` and stories are there.

- **When answers are still good:** `answers.json` has every test of the list, all from a run without `--only` or `--fault` (`compare` counts when nothing differed), and the list, the sentences, the packs' files, `project` in `verify.json` and the project's files are as then. "Project's files" are all in FOLDER and in every folder or file that `project` names, without the output folder, names that begin with a dot, `node_modules` and `__pycache__`. So a rebuilt thing is tried again. A thing that writes into its own folder is always tried again, as is a project of more than 5000 files.
- **When they aren't,** `faults` tries the whole suite. An `answers.json` that is there is replaced only when all of it is tried. With none there, each answer is kept at once.
- **`faulty/`** has `list.json` and `answers.json` of the last planted fault, and after `run --fault` also `lines.json`. The top folder's files are of the thing itself.
- **A story that proves itself** has `before` and `proves` in `answers.json`. Its proof comes from the answers of the last run and isn't written into `proven`, which has names of faults only. `faults --new` plants nothing for it. A sight that throws before the first step counts neither as so nor as not so. Before the first step each sight is asked once, without waiting.
- **Still sights** are asked after the others are so, and again a second later.
- **`Never:` and stories:** it holds for a story wherever it begins, also a `Never:` for one place, as a story can go there. A NAME with `…` that could stand for the forbidden one is held back too. A step that leaves out `action` is only held by a `Never:` without an action.
- **The first place:** a step whose thing is found nowhere begins in the first place, where the pack says what it can't find.
- **With a fault** a story stays in the place where it is without one.
- **A step of a story may take 40 s**, and a story with a longer wait is refused when the list is made (see the next section).
- Stories were tried with small packs of the tests (two steps, two sights), also beside the screens pack on a computer and a phone. The screens pack's own steps and sights weren't there yet.
- The first full test run after this work had two tests that expected the old behaviour (`answers.json` after `run --fault`, and the keys of `words`). Both were changed.

## Lines of the pages that were unclear
- **"takes the first that another sentence gives it"**: first in the order of the project's pages, then the packs. A `Not so:` sentence counts, as before. A value that is only given later is no longer tried by "Whatever is done".
- **"every promise that only looks is asked wherever its action is done anyway"** (with "Putting tests together never changes…"): where the only other test with that action changes something when asked, the looking ones are asked first and it last. If it has a `before`, they keep a start of their own, as `before` might change something.
- **"`prepare(project)` makes what several starts can share"**: an open browser can't go from one process to another, so each lane prepares its own. Packs without `start` aren't asked, as only `start` gets `ready`.
- **"After something that hung, crashed or failed"**: "failed" is any call into a pack that throws or takes too long, and a thing that isn't found. A "no" is not a failure, so its second try uses the same `ready` (with a new `start`).
- **"Several places are looked at at the same time"**: the first start tells which places there are and looks at the first, while the others start. Also with `--lanes 1` each place has its own start.
- **"Quick takes about a minute"**: "About a minute" is the trying, without making the list.
- **"Nothing is done with it"** (Never without an action): looking is not doing. Acting on it, making a situation with it and asking what changes something are left out.
- **"here and wherever a sentence names a thing"**: also a name that really ends with "…", such as "Save as…", which then also covers "Save as PDF".
- **"tried in the first of them"**, beside "At "PLACE", means only there": see "First place" above.
- **"Starting … can take a minute"**: `prepare` too.
- **"answers.json says that it isn't complete"**, while the form gives it as a list: said in the tests that weren't tried, so the form stays.
- **"that noticed it"**: from `faults.json`. A fault that only made things go away, or was only noticed by tests that exist with the fault alone, has no test to put into quick.
- **"When even the first three"**: one test of every sentence that is owed one, all "no"s, and one for each noticed fault.
- **"about how long it still takes"**: said every 5 s, and once before the first test. It counts the second tries that are still to come.

## The time for a step of a story (2026-12-30, third job)
- A step has 40 s. The number stands once, as `STEP_SECONDS` in `lib/form.mjs`.
- **What a wait is** the form doesn't say. It is a step whose words have "wait" and a value followed by "second(s)" or "minute(s)". A step that says its time in other words isn't seen, and is "can't tell" after 40 s.
- A story with a wait of more than 40 s gives no test. The list step says which line, how long and the longest, and ends with 2. The line is "untried". A later `run` or `faults` by itself doesn't say it again. A `list.json` made before still has such a story, which is then "can't tell".
- **A pack can allow less, and nothing says so before the run.** The screens pack's `wait` goes to 30, as its page says. So `wait "35"` is listed, and is then "can't tell" with the pack's own words. The form has no way for a step to tell its longest wait; that would be the place where the two meet.
- Tried with the screens pack and Playwright: waits of 30 s say "yes" on the computer and on the phone, and were cut off at 20 s before.
