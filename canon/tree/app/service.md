# Asking and doing

How the parts of the [app](../app.md) meet: one list of everything that can be known about a project or done with it. The window, the commands and any other program use the same one. All of this is firm.

Whoever wants something has an object with three functions. [Keeper](keeper.md) gives one for everything that needs no AI, and [Work](work.md) gives one for all of it.

- `ask(name, input)` gives a promise of an answer, and changes nothing.
- `do(name, input)` changes something, and gives a promise of what came of it.
- `news(f)` calls `f` with a list of the names whose answers have changed, such as `["project", "status"]`, at most four times a second. It gives back a function that ends this.

`input` is an object, and can be left out if nothing in it is needed. In the lists below, what stands in brackets can be left out. Times are ISO texts. `usual` is always what something usually costs, and `dollars` the most that it can cost. Where an answer is as in a file, each `{ page, line }` in it is `{ part, page, line, text }` here, with `line` as the number, or `null` if that line is gone. A `place` is a folder or the address of a repository.

What is in `say`, `take`, `make`, `offer`, `start`, `verify`, `dock`, `stop`, `refuse`, `open`, `close`, `share`, `visit` and `choose` is Work's. All else is Keeper's.

Whoever makes one of the parts tries what a person sees in a real browser, with Playwright 1.63.0. Where it isn't there: `npm install --no-save playwright@1.63.0`, and `npx playwright install chromium` if its browser is missing too. What a part takes from another one that isn't there yet is tried with a stand-in that refuses what the other one's pages don't promise.

## Over the network

- A project that is open has an address of its own on this computer. `GET /ask/NAME?input=JSON`, and `POST /ask/NAME` and `POST /do/NAME` with the input as JSON, answer with JSON.
- `GET /news` stays open and sends lines that begin with `data: `, each with a list of names.
- `offer`, `start`, `say`, `stop`, `job` and `seen` can also have `place`, another project on the list. The app then finds or starts the one for that project, hands the call on, and gives back its answer. So the log can act on all of them.
- All of them need the [secret word](work/running.md#safe) in the header `X-Canon`.
- A picture in an answer is `light/FILE` or `seen/FILE`. It is fetched under that name, with the word as `?word=`.
- A picture that is given with `offer` or `say` is a `data:` address, and is kept in `seen/`, no wider than 1280.

## When it can't be done

The promise is refused with `{ code, message, next }`. Over the network the answer is `{ error }` with that object, and 400. `message` is for a person, and `next` says what to do now. `code` is one of these:

- `cost`, `trust`, `replace`: somebody has to agree first, to the money, to running a command that came with the project, or to replacing files that the app didn't put there. The object also holds `usual`, `dollars` and `minutes`, or `command`, or `files`.
- `changed`: somebody else has changed it in the meantime. `text` holds how it is now.
- `budget`: it doesn't fit into what may be spent
- `looking`: this project is only for looking
- `worker`: this is a worker's folder
- `nothing`: every line that was asked for is being tried by another job already
- `not_found`, `bad_input`, `busy`, and `failed` for everything else

## Asking: the project

| Name | Input | Answer |
| --- | --- | --- |
| `project` | | What [the picture](picture.md) is given, `{ name, first, pages }`, and `place`, `looking`, `as_of`, `kind`. Each page has `state`, `part`, and `draft` if there is text that isn't saved. Its lines have the three texts of the picture as `answer`, and not the values of `status`. `kind` is `described`, `empty`, `loose` if there are pages and no `canon/`, and then `loose` lists them as `[{ file, title }]`, `software` if there is some and no description, `elsewhere` for a folder such as one's home, or `unclear` if nobody has said which page is the first. Then `choose` lists them |
| `standing` | `{ [page] }` | The [first sentences](keeper/standing.md#the-first-sentences), `[{ kind, text, lines, to }]`. `kind` is `can`, `wrong`, `unknown`, `new` or `help`, `lines` is `[{ part, line, page }]`, and `to` is as for `next`. With `page`, only about that page and what is in it |
| `status` | `{ [page] }` | [How every part stands](#status) |
| `matters` | | `{ care, lines }`, with `care` as in `canon.json`, or what Canon proposes as `{ proposed, why }`. `lines` are as in `matters.json`, with `line` as the number, `text`, and `answer` |
| `stocks` | | `{ list, next }`: every time that somebody [took stock](keeper/standing.md#taking-stock), the newest first, and `next`, what a new one would say |
| `find` | `{ words }` | `[{ page, line, text }]` |
| `versions` | `{ page }` | `[{ when, by, text }]`, where `by` is `app`, `git` or `elsewhere` |
| `changes` | `{ [since], [part] }` | `[{ id, when, what, made, pages: [{ page, lines: [{ was, is }] }] }]`. `id` is `null` for what isn't in git yet, and `made` is true if what was built changed as well |
| `packs` | `{ [name] }` | `[{ name, title, about, from, used_by, chosen, newer, made_with, text }]`. `chosen` is true if a builder chose it and no page names it. `newer` is true if it has changed where it came from, and then `different` holds the lines that would change here, as `[{ was, is }]`. `made_with` are the packs that it leads to |
| `verified` | `{ [part] }` | What the [tests from the pages](work/verifying.md) said last, one for each part that has some: `[{ part, build, when, tests, yes, no, unknown, lines, with_test, proven, left, noes: [{ text, saw, did, tests, page, line, from, is }], untold: [{ page, line, why }], runs, needs }]`. `lines` is how many the part has. `from` is `page` or the name of the pack, and `page` and `line` are `null` for a pack's. `is` is what the sorter said: `mend`, `ask`, `test`, or `null`. `left` is there while they are being tried, `{ tried, of, no, seconds }`, and `needs` says what is missing if they can't be tried here |
| `docked` | `{ [part] }` | [Docked parts](keeper/docked.md). Without `part`, `[{ part, page, name, sentence, differences, waiting, unexplained, when }]`, with `sentence` as in the first sentences and the next two as numbers. With it, everything about one: `{ part, page, name, docked, seen, decided, counts, waiting, unexplained, gone, stale, wrong, going }`. `docked`, `seen` and `decided` are what the three files hold, or `null`, with `decided` as the list. `counts` is `{ today, new, purpose, open, either }`, `waiting` the ids of the questions without an answer, `unexplained` the ids of things that were asked, `gone` those of differences that aren't seen any more, `stale` whether the words have changed since, `wrong` a list of sentences about files that can't be read, and `going` is `{ done, of }` while both are being asked |
| `bench` | `{ page }` | What the [workbench](workbench.md) is given |
| `review` | | One [snapshot](keeper/snapshot.md) of how the project stands |
| `compare` | `{ [from], [to] }` | [Two versions](keeper/snapshot.md#compare) side by side |
| `explained` | | `{ when, text }`, or `null` |

## Asking: work and wishes

| Name | Input | Answer |
| --- | --- | --- |
| `offer` | `{ kind, … }` | [What would be done](#an-offer), and what it could cost |
| `jobs` | | The last hundred, the newest first, as in `job.json` |
| `job` | `{ number }` | `{ job, message, answer, notes, files: [{ name, size, when }] }` |
| `rounds` | | As in `rounds.json` |
| `costs` | `{ [part] }` | `{ jobs, kinds, total, thrown }`. `jobs` has every job that has ended, the newest first, as `{ number, kind, part, ended, state, minutes, cost, lines, again }`, with `eyes` for a check and `model` if it is known: `lines` is how many lines it built or tried, and `again` how many of those had an answer before, with the same words. `kinds` has one for each kind, and for a check one for each `eyes`, `{ kind, jobs, minutes, cost, unknown, lines, again }`, and `total` is the same without `kind`. `unknown` is how many didn't tell their cost, which is then `null` in the job. `minutes` run from the start to the end, with any waiting, so those of several jobs can overlap. `thrown` is a number, the dollars of the jobs that failed or whose build was never put in use |
| `decide` | `{ [old] }` | `{ happened, list, waits, by_builders, by_canon }`: the sentences about what has happened, the list of [what is the owner's to decide](work/decide.md) as in `decide.json`, `waits`, what is the owner's and didn't fit on the list, and `by_builders` and `by_canon`, what these two decided for the owner, each as in `decided.json` with its `part` |
| `proposed` | `{ [number] }` | [What could be](work/proposals.md): `[{ number, name, about, state, from, lines, touches, clashes, dollars, usual, beside }]`, those that wait first. `state` is `waits`, `beside` while it is tried beside what is in use, `making`, `made` or `left`. `lines` is `[{ page, line, text, was, for, place, answer, saw, same, chosen, found }]`: `line` is where it stands or would stand, `text` is `null` for one that goes, `was` is `null` for a new one, `for` holds the ids of its tickets or the number of what was said, and `place` is `lost` if somebody has to look at it again. `found` is what a reader who looked for contradictions says about it, `[{ page, line, text, is }]`, with `is` the change that would settle it. `from` is `{ kind, when, name }`, with `kind` as `said`, `tickets`, `sort`, `read` or `pages`. `touches` is `[{ page, line, why, sure }]`, with `sure` false if a reader said it. `clashes` is `[{ number, line, other }]`. `usual` is what the same cost before, or `null`, and `beside` the address where it is being tried |
| `tickets` | | [What became of each](work/tickets.md#what-becomes-of-a-ticket), in the form given there |
| `said` | | As in `said.json` |
| `ideas` | | What [could be better](keeper/standing.md#five-kinds-of-open-things) and what is wished for, as in `ideas.json` |

## Asking: this person and this computer

| Name | Input | Answer |
| --- | --- | --- |
| `projects` | | For the [log](window/log.md): `[{ name, place, parts, looking, when, how, waits, more, working, proposed, came }]`. `how` is one sentence about how it stands, `waits` the first three things that need the person, each `{ text, from, usual, to, matters }`, `more` how many others there are, `working` its jobs that are going on, or that failed and nobody has seen yet, each with `usual_minutes`, `proposed` how many lines are proposed or not made yet, and `came` what came true in the last seven days, `[{ when, text }]`. Of a project that isn't open it is what was known when it last was, and `when` says that. It starts nothing and fetches nothing |
| `folders` | `{ [at] }` | `{ at, up, folders: [{ name, has, leads }], near: [{ name, at, changed }] }`, for finding a folder. `has` is true if there is a description in it, `leads` if there is one further down, and `near` holds the projects that the app found by itself |
| `settings` | | `{ workers, messages, found }`, where `found` is the version of Claude Code on this computer, or `null` |

## Status

`status` answers `{ sentences, next, parts, working, decide, cost, left, stays }`. With `page`, `next` and `sentences` are about that page and what is in it. `sentences` are as `standing` gives them.

- `parts` is `[{ name, page, state, why, lines, true, not_true, cannot_tell, accepted, conflicting, stale, carried, cost, built, back, gone, own }]`. `own` is `{ at, files }` while [software that was there already](keeper/own.md) is what is in use, and otherwise `null`: where it lies, and the names of its files. The states are in [What is due](keeper/due.md#how-a-part-stands).
- `true`, `not_true`, `cannot_tell` and `accepted` are counts, and an accepted line counts only as accepted. `conflicting` counts those where two answers disagree, and `stale` those that are out of date, and neither are in the four. `carried` counts those of the four whose answer was carried over.
- `built` is when the part in use was built, and `back` when the one before was, if it is still there.
- `gone` lists the lines that were taken out since the part was built, as `{ page, was }`.
- `lines` is `[{ number, page, line, text, firm, answer, saw, picture, by, when, mend, accepted, carried, before, turned, stale, matters, words, unmade }]`.
  - `carried` is the number of the build that was tried, if the answer was carried over.
  - `answer` is `true`, `false` or `null`, and is left out if nobody has tried the line.
  - `before` is what was known before the last build, if it was something else.
  - `turned` is there if it was true and isn't any more: `software`, `harder`, or `null` if [that can't be told](keeper/lines.md#why-it-turned).
  - `stale` says what has changed, if the answer is out of date. `matters` is why it matters most. `words` holds what it was called when it was tried, if it is said in other words since.
  - `unmade` is there if the line was added or changed since its part was built: `{ was, proposal }`, with `was` the old words, or `null` for a new one, and `proposal` its number, or `null` if somebody changed it by hand.
- `working` are the jobs that are going on, `decide` is how many things wait for the owner, `left` what may still be spent if there is a budget, and `stays` is true if the app goes on when the window is closed.
- `next` is [the next step](window.md#the-next-step), `{ text, button, to, usual }`. `to` is `{ go: PLACE }` for a place in the picture, `{ show: NAME }` for one of the names above, `{ open: PART }`, `{ offer: { … } }`, `{ do: NAME }`, `{ show: "docked", part, [view] }`, or `null`.

## Doing: the pages

| Name | Input | What it does |
| --- | --- | --- |
| `save` | `{ page, text, [was], [fits], [same] }` | Saves a page, also a new one. `was` is the SHA-256 of the text that somebody began with, and if the page has another one now, it is refused as `changed`. `fits` is true if the line was only changed to say [what the software does already](keeper/due.md#lines-that-only-follow-the-software). `same` is a list of `{ was, is }`, the old and the new words of lines that mean the same as before |
| `draft` | `{ page, text }` | Keeps text that isn't saved. `null` throws it away |
| `move`, `remove` | `{ page, [to], [try] }` | Renames a page or moves it into another one, or throws it away. Answers `{ changed }`, the pages whose links it changed. With `try` it only says so. The first page, and one that `canon.json` names for a part, can't be thrown away. That is refused as `bad_input`, and it says why |
| `back` | `{ page, when }` | Puts back a version of a page |
| `pack` | `{ name, [parts], [keep], [from], [update] }` | `keep: true` puts it on the pages of these parts and copies it here, and `false` puts it there as not wanted. `from` is the place to get it from |
| `new` | `{ sentence }` or `{ pages: true }` | Makes the first page, or takes over the pages that lie loose in this folder |
| `first` | `{ page }` | Says which page is about the whole |
| `same` | `{ part, line, [fits] }` | Says of a line that was changed that it means the same as before, or with `fits` that it says now what the software does already |
| `bring` | | Gets the newest from git, as [`canon bring`](command.md#projects-packs-and-others) says. Answers `{ pages, lines, parts }` |
| `send` | `{ what }` | One commit on a branch of its own, as [`canon send`](command.md#projects-packs-and-others) says. Answers `{ branch, holds, address }` |

## Doing: answers and decisions

| Name | Input | What it does |
| --- | --- | --- |
| `answer` | `{ part, line, [text], … }` | Answers the line with this number. If it has another `text` now, it is refused as `changed`. `accept: WHY` accepts it. `is: true` or `false`, with `[saw]`, is somebody's own answer. `mend: true`, also with `[saw]`, says that it isn't so because the software is wrong. It can come alone or with `is: false`, and means the same both times |
| `matter` | `{ part, line, matters, [why] }` | Says that a line matters most, or doesn't. `{ care }` in place of these chooses how much care the project needs |
| `decide` | `{ number, answer, [changes], [agreed] }` | Answers one of the things to decide, or changes one that was decided for the owner, with `keep`, `any` or one's own words |
| `settle` | `{ part, question, answer, words, [by] }` | Keeps what the owner said about a question or a difference of a [docked part](keeper/docked.md#what-the-owner-said). `by` is `"ai"` when an AI passes on what the owner said, and `person` without it. `answer` or `words` can be `null`, and both take an answer back. An id that isn't there is refused as `not_found`. Starts no work |
| `stock` | `{ name, can, wrong, unknown, why }` | [Takes stock](keeper/standing.md#taking-stock), with the words as the owner left them. Answers `{ number }` |
| `idea` | `{ text, [page] }` or `{ number, state }` | Keeps a wish, or says that one was taken up or dropped |
| `propose` | `{ lines or pages, [name], [about], [from], [touches], [number] }` | Makes a proposal, or changes the one with this number. `touches` is what a reader says that it touches, `[{ page, line, why }]`. `lines` has one of these for each change: `{ page, line, text }` for a line that would read differently, with `text` as `null` if it is to go, `{ page, after, text }` for a new one, with `after` as the number of the line that it follows or 0 for the beginning of the page, and `{ page, line, to: { page, after } }` for one that only moves. Each can have `for`, and one that reads differently also `same: true`, if it means the same as before. A `page` that isn't there yet is a new one, and its first change also has its `title` and `under`, the page that leads to it. The numbers are those of the pages as they are, and new lines after the same one stand in the order in which they were given. With `number`, a change to the same line takes the place of the one that the proposal has, and all others stay. `pages` is a branch or a folder, and the lines are worked out from the pages there. Answers `{ number }`. A line that has no place, or contradicts itself, is refused as `bad_input` with its number |
| `unpropose` | `{ number, [line], [page], [why] }` | Takes a line out, by its number as `proposed` gives it, or leaves the whole proposal. `page` is needed only if two of its lines have the same number on different pages |
| `seen`, `looked` | | Takes the marks of what is new away, or says that somebody has read what has happened |

## Doing: what was built

| Name | Input | What it does |
| --- | --- | --- |
| `use` | `{ [part], [number], [round], [before], [day], [pages], [stock], [agreed] }` | Puts an earlier build in use: the one that was in use before, or the one with this number. With `round`, all builds of that round together, and with `before` everything that was in use before it. With `day`, everything that was in use at the end of that day. With `stock`, everything as it was when somebody took stock. With `pages`, the pages that it was made from as well |
| `adopt` | `{ [parts], [copy] }` | Says that what is there was built from the pages as they are now. With `copy`, [software that was there already](keeper/own.md) is copied into the folder for what was built, and the copy is in use from then on. `parts` are as in `canon.json`, and are written there. Without `parts`, it answers with a suggestion and changes nothing. Checking software that was there before its description says the same |
| `open`, `close` | `{ part, [number], [agreed] }` | Starts what was made, or ends it. `open` answers `{ port, address, printed }`. `address` is `null` if it has none |
| `share` | `{ folder, [agreed], [compare], [part] }` | Writes a [copy to show](window/copy.md). If `folder` ends in `.html`, it writes [one file](window/docked.md#in-a-copy) with this docked part, or the first. `compare` is the side that its comparison starts from, and is `committed` without it |

## Doing: work

| Name | Input | What it does |
| --- | --- | --- |
| `start` | `{ offer, agreed }` | Does what was offered. `agreed` is a list with `cost`, `trust` or `replace`, whichever the offer asks for. Answers `{ jobs, round }` with their numbers |
| `say` | `{ text, [picture], later: true }` or `{ number, state }` | Keeps [what somebody said](work/say.md) for later, or says that it is `settled`. To have it read now, it is `offer` with the kind `say` |
| `take` | `{ [pile], [harbour], [dollars], [agreed] }` | Reads a pile of [tickets](work/tickets.md), or the project's own list, and has one proposal made of it. Answers `{ jobs }` |
| `make` | `{ number, [beside], [then], [dollars], [agreed] }` | Agrees to a proposal, for at most `dollars` if that is there: the pages are changed, and a round begins for the parts. With `beside`, it is built and tried beside what is in use, and nothing is changed. `then` is `take` or `leave`, for one that was tried so, or `back`, which [puts back](work/proposals.md#the-yes) one that was made. Answers `{ jobs, round }` |
| `verify` | `{ [parts], [quick], [faults], [everywhere], [only], [lanes], [list], [agreed] }` | Tries the [tests from the pages](work/verifying.md) again, which costs nothing. Lines that nobody has turned yet are left out and counted, unless `agreed` holds `cost`: then they are turned first. Answers `{ jobs, untold }`, where `untold` is how many were left out. With `list`, nothing is tried and nothing costs. The thing is started all the same, so `trust` is needed as for trying it, and if it can't be listed, that is refused as `failed` with the reason. It answers `{ tests: [{ part, text }], untold }` |
| `dock` | `{ [part], [stop], [agreed] }` | [Asks both](keeper/docked.md#asking-both), the docked part and the software in use, with the project's own command, in the project's folder and with the environment of the app. Costs nothing and is no job. Needs `trust` the first time. Without `part` it takes the first. Answers when it is through, `{ asked, same, changed, unexplained }`, the first two as numbers and the others as ids. The first time, `changed` is `null`. A command that failed, ended early or ran for 30 minutes is refused as `failed`, with what it said. While it runs, a second one is refused as `busy`, and with `stop` it is ended, with everything that it has started. In a project that is only for looking it is refused as `looking` |
| `stop` | `{ [number], [app] }` | Stops this job, or all. With `app: true` it also ends the app for this project, and makes a new secret word. Answers `{ stopped, asked }`: `asked` are those that go on somewhere else and were only asked to stop, because nobody has confirmed it yet |
| `refuse` | `{ number }` | Refuses the [link](work/harbour.md#the-link) of this Harbour job. Answers `{ number, refused }`, or is refused when nothing is linked or something has been taken in |
| `budget` | `{ dollars, [agreed] }` | What may be spent from now on. `null` ends it. A first one, or more than is left of the last one, is refused as `cost`, unless `agreed` holds that |

## Doing: projects and this person

| Name | Input | What it does |
| --- | --- | --- |
| `visit` | `{ place, [branch] }` | Opens another project, and answers `{ address }` |
| `choose` | | Opens the computer's own window for choosing a folder, and answers `{ place }`, or `null` if somebody changed their mind. Where there is none, it is refused as `not_found` |
| `folder` | `{ at, name }` | Makes a new folder there, and answers `{ place }` |
| `copy` | `{ [name] }` | Makes a copy of one's own from a project that is for looking, in a new folder of this name, and answers `{ place }` |
| `fetch` | | Gets the newest, if the project is for looking |
| `forget` | `{ place }` | Takes a project off the list |
| `settings` | `{ workers, messages }` | Which worker this person uses, and whether they want messages from the computer |

## An offer

Nothing that costs money starts without one, except `take` and `make`. Without `agreed` these are refused as `cost`, with what an offer would say.

- `kind` is `round`, `read`, `build`, `check`, `sort`, `sentences`, `say`, `light`, `explain` or `contradictions`, which has the `number` of a proposal. `sort` goes once more through what came of the last check, without trying any line again.
- With it go, as far as they fit: `parts`, `pages`, `text`, `picture`, `said`, which are numbers of what was said or kept before, in place of `text`, `lines`, `again`, `carried`, `missed`, `matters`, `everything`, `new` and `change`, which choose for these parts whether they are made anew or changed, `eyes`, `builders`, `worker`, `model`, `effort`, `dollars`, `minutes`. `round` is the number of one that waits, to go on with it. `failed` is the number of a job that failed, to do again [only what failed](work/making.md#mending).
- The answer is `{ offer, jobs: [{ kind, part, eyes, worker, model, anew, why, usual, usual_minutes, dollars, minutes, goes, message }], usual, usual_minutes, dollars, minutes, last, matters, needs, says }`.
- `anew` is there for a build, true or false, and `why` says why.
- `offer` is its name, for `start`. It holds for an hour, or until the pages change.
- `usual` is [what it usually costs](work/money.md#before), or `null` if nobody has done this yet, and `dollars` and `minutes` are the most for everything together. `last` is `{ cost, minutes }`, what the same work took the time before. For a part that was only ever made anew and is to be changed now, it is what making it took, and the other way round.
- `matters` is there for a check: `{ lines, usual, dollars }`, what it costs to try only [what matters most](keeper/standing.md#what-matters-most).
- `goes` is there for a build or a check: what goes out to that worker, as `k.goes` gives it.
- `needs` is a list of `cost`, `trust` and `replace`, and `says` holds sentences that somebody should have read first.
- How `dollars` is divided among the jobs is in [Money](work/money.md#sharing-it-out).
