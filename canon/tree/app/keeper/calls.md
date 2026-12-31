# Its calls

How the other parts use the Keeper. For programs only. All of this is firm.

`import { keeper } from './keeper.js'`

`const k = await keeper({ place, branch, home, shelf })`

- `place` is a folder or an address, and `branch` can be left out. `home` is where the things for each person are, and `shelf` the folder with Canon's own pages, whose `packs/` is the shelf that comes with the app.
- `k.ask`, `k.do` and `k.news` are as in [Asking and doing](../service.md), for everything there that is the Keeper's.
- `k.end()` stops watching the files.

Only [Work](../work.md) uses these.

**Work that begins and ends**

- `k.begin({ kind, part, pages, lines, eyes, from, changed, worker, model, effort, dollars, minutes, round })` gives a new number, makes its folder with `job.json`, `lines.json` and `pages/`, and answers `{ number, folder }`. `lines` are numbers, and `from` is the build that is changed.
- `k.wrote(number, { message, answer })` writes `message.md` and `answer.md`, either of them or both.
- `k.job(number, changes)` changes what is in `job.json`.
- `k.keep(number, folder)` takes over what a builder left in that folder.
- `k.use([numbers], { agreed })` puts these builds in use, all of them together. `agreed` is as in [Asking and doing](../service.md#when-it-cant-be-done).
- `k.tried(number, answers, folder)` writes down what a checker found. `answers` are as in `answers.jsonl`, where `line` is the number that it has in `lines.json` of that job. It takes the pictures, the small programs and the ideas from `folder`.
- `k.verified(part, folder, said)` takes over what [Verify](../verify.md) wrote into `folder`, keeps `said`, which is what `verified` answers for this part, and gives an answer by `tests` to each line that has one. `k.turned(number, { lines, places })` keeps what the worker of job `number` turned, `lines` as it wrote them, where `line` is the number in `lines.json` of that job. `turned.json` is `{ lines: [{ page, line, sentences, why }], places }`, with `line` the words. A person corrects this file, and what they changed is never written over. `packs` in it is a hash of the words that the packs had then.
- While tests are being tried, and when they can't be, Work calls `k.trying(part, { left })` or `k.trying(part, { needs })`. The Keeper answers both in `verified`, also for a part that has never been tried, and tells `news` with `verified`.
- Only `yes` and `no` in Verify's `lines.json` become answers, `true` and `false`. `not proven`, `can't tell` and `untried` become none and leave what was there. A run that isn't complete gives only its `no`s.
- `k.verifying(part)` answers `{ folder, pages, packs, turned, todo, places, project }`: the work folder, the pages' paths, the pack folders, everything in `turned.json`, the lines `[{ page, line }]` that nobody has turned in these words, with those that have a `why` when the packs have learned new words since they were turned, the places with `canon.json`'s before a worker's, and `verify` from `canon.json` for this part. For `false` there, it answers `null`.
- `k.lit(round, folder)` writes down a round of the [light](../workbench.md) and takes its pictures from there, `k.said(list)` what somebody said, `k.round(round)` how a round stands, and `k.places(changes)` the ports.
- `k.sorted(number, { decide, decided, other, mend, matters, care, can, ideas })` writes down what the sorter or the reader of job `number` gave: what is to be decided, `decided` as `[{ page, line, asked, decided, why }]` for what it decided for the owner, `care` as `{ proposed, why }`, the lines at which something else was seen than before, those that only the software is wrong about, as `{ part, page, line, number, in }`, with `line` its words, `number` its number and `in` the parts that are to change if it is a line of the whole, what matters most, the first sentence of how it stands, and ideas.
- `k.sorted` also takes `tests`, as `[{ part, text, is, about }]`, for what the tests said `no` to: `text` is the test's, `is` is `mend`, `ask` or `test`, and `about` the lines it goes by. The Keeper writes `is` into what `verified` answers, and keeps it for the same test while the pack is the same.

**A docked part**

- `k.asked(part, { about, asked })` takes over what came of [asking both](docked.md#asking-both), works out `changed`, and writes `seen.json`. It tells `news` with `docked`. While they are being asked, Work calls `k.asking(part, { done, of })`, with `of` as how many there were the last time, or `null`, and `k.asking(part, null)` when that is over, and `docked` says so as `going`.

**What it may cost**

- `k.price({ kind, part, lines, anew, proposal })` answers `{ usual, usual_minutes, last, dollars, minutes }`, by the rules of [Money](../work/money.md). The Keeper uses it for `status`, `projects` and `proposed`, and Work for every offer, so that the button and the question after it name the same amount.

**Folders that go out**

- `k.folder(number, { builds })` puts together the folder that a worker gets, as [Workers](../work/workers.md) says, and answers its path. `builds` are numbers that stand in for what is in use, as in a round.
- `k.whole(builds)` gives a new folder with everything that was built and these in place, for the project's tests.
- `k.goes({ kind, part, from, builds })` says what `k.folder` would put together now for a `build` or `check` of this part, and makes nothing. `from` is the build that is changed, if one is. It answers `{ pages, packs, folders, lines, missing, also }`.
  - `pages` and `packs` are names, and `lines` is how many lines go along.
  - `also` are the paths of every other file that goes out, as the worker finds them: `canon/canon.json` if there is one, the pictures, fonts and other files that lie among the pages, and for a build `lines.json`, `shelf/packs.md` and the files that come with each pack in `shelf/NAME/`.
  - `folders` are `{ at, from, files, left, notes, tests }`: `made/` and each copy in `parts/NAME/` for a build, and for a check `made/` as it lies in the project, with each part in its `folder` from `canon.json`. `from` is `null` for an empty one, the number of a build, or `"here"` for what lies in the project. `files` are the paths that go along, `left` those that are left out, and `notes` and `tests` those of `files` that are a builder's notes or decisions, or tests.
  - `missing` is `{ page, to }` for a link to a page or pack that isn't there, and `{ part }` for a neighbour that isn't built.

**Proposals and tickets**

- `k.begin`, `k.folder`, `k.whole` and `k.goes` also take `proposal`, a number. Then they work with the pages as they would be if that [proposal](../work/proposals.md) were agreed to, and `job.json` names it. Nothing in `canon/` changes by that. What is built so is kept and isn't put in use, and what a check finds about it counts for the project only once it is in use.
- `k.proposal(number, changes)` writes down what became of a proposal: `state`, the `round` that makes it, and `beside`, the address where it is being tried.
- `k.tickets(list)` adds tickets, or changes those with the same `id`.

**What somebody agreed to**

- `k.agreed(what)` says whether somebody has agreed to running this command here before, and `k.agree(what)` remembers it.
