# The files

What lies in a folder that the app looks after, and in what form. All of this is firm, because other tools and people read it too.

| Where | What |
| --- | --- |
| `canon/` | The description, as [Pages](../../mechanics/pages.md) says. Packs are in `canon/packs/` |
| `canon/canon.json` | [The few things](#canonjson) that can't be read from the pages. It may be missing |
| `canon/docking/PART/` | What is known about [a part that exists twice](docked.md) |
| `made/` | What was built and is in use, unless `canon.json` names another folder |
| `data/` | [What the software has saved](#what-the-software-saves), unless `canon.json` names another folder |
| `.canon/` | [What the app remembers](#in-canon) |
| `~/.canon-app/` | [What belongs to a person](#what-belongs-to-a-person) and not to a project |

- The description stays a folder of plain text files, which people can also change with anything else.
- Deleting `.canon/` loses the history, and with it the answers and the earlier builds. The description and what is in use stay as they are.
- Times are ISO texts. A SHA-256 is written in hex.

## canon.json

Each of these is optional. When the app writes into the file, it changes only what is new. All else stays as somebody wrote it, line breaks too.

- `first`: the page about the whole, such as `shop.md`. If it is missing, it is the only page that lies directly in `canon/` and has a folder of its own name, or else the only page there, or else the only one there that no other page leads to. If that isn't clear, the app asks and writes it down, or only remembers it if the project is for looking.
- `pages`: a folder inside `canon/`, if the pages lie there and not in `canon/` itself. Everything that says `canon/` then means that folder, except for `canon.json`.
- `parts`: a list of `{ name, page, folder, needs }`, for something that is cut into [parts](../../process/large/parts.md). `folder` is inside the folder for what was built. `needs` are the names of parts that this one is made with. A page belongs to the nearest part above it, so the page of one part can lie inside another. Without `parts` there is one, with the name and the page of the whole.
- `meet`: the page that says how the parts meet
- `made`: the folder for what was built. It and the parts' folders are inside this folder, and neither the folder itself nor in `canon/`, `.canon/` or `.git/`. Anything else is refused.
- `own`: where [software that was there already](own.md) lies, as a folder inside the project, or `.` for the project's own folder. The app never writes there.
- `data`: the folder for what the software saves. The same rules hold for it, and it isn't inside the one for what was built, nor the same one in other letters, as `Made` and `made` are on many computers.
- `packs`: where copied packs came from, as `{ NAME: ADDRESS }`
- `workers`: see [Workers](../work/workers.md#which-one)
- `start`: the command that starts the whole, if it is cut into parts. It runs in the folder for what was built. For a part, and for a whole without parts, the builder names it, and it runs in the folder of that part.
- `tests`: a command that tries what was built, for a project that has [tests of its own](#tests-of-its-own)
- `verify`: `{ packs: [NAME], project: { … }, parts: { NAME: { … } } }`, for the [tests from the pages](../work/verifying.md), all of it optional. `project` is what the pack is given besides what the app knows itself, such as `places`, and `parts` holds the same for single parts. With `false` in place of all this there are no such tests
- `care`: `little`, `usual` or `great`, [how much care](standing.md#how-much-care) the project needs
- `eyes`: a list of `lines`, `missed` and `wish`: [who looks](../work/making.md#who-looks-at-it), whatever the care asks for
- `tickets`: where the project's list of wishes is, as [Tickets](../work/tickets.md#where-the-list-is) says
- `limits`: `{ dollars, minutes, at_once }`, as [Money](../work/money.md#limits) says. The first two are for one part, however many goes a check of it takes

`canon.json` can come from somebody else, and its `workers`, `start`, `tests`, `tickets` and `verify` can hold a command. So before the app runs a command from there for the first time, it shows it and asks, and remembers the answer outside this folder. For any other command it asks again. The same goes for the command in the `docked.json` of a [docked part](docked.md).

The same holds for the programs in `again/` that weren't left behind by a checker on this computer. Before the first of them runs, the app says how many there are and asks once, and it asks again when one is another one than before.

### Tests of its own

- The command runs in the project's folder after every build and before a check. `MADE` names a folder with everything that was built, the new part in its place, and `DATA_DIR` an empty one.
- It ends with 0 if all is well. Every line it prints that begins with `not ok` is shown beside the answers.
- While there is one, the part that was just built is `not_true`, or the whole if it ran before a check.
- The tests don't lie in `canon/`, so that no builder is given them, and the app never tells a builder what they found.

## What the software saves

A new build takes the place of the one before, with everything in its folder. So there is another place, which the app never touches.

- When the app starts something, it names that folder in `DATA_DIR`: `data/`, or `data/NAME/` for a part. How to use it is in the pack [Storage](../../packs/storage.md).
- When the app makes `data/`, it puts a `.gitignore` in it that keeps everything there out of git, because it can be private. That is the only thing that it ever writes there.
- If the software has saved something among its own files instead, the next build won't have it. The app says so before it builds again, and offers to copy the pack.
- If that happens while a build is going on, the new one is kept but not put in use, until somebody has decided.

## What belongs to a person

It lies in `~/.canon-app/`, or where `CANON_HOME` says, and only that person can read it.

- `projects.json`: the list of projects, `[{ name, place, first, branch, opened, seen, looked, known }]`. `known` is what `projects` last answered about it. `first` is the page about the whole if it isn't clear and the project is only for looking, `seen` is when somebody last pressed **Seen** there, with what they had seen, and `looked` when they last read what has happened.
- `settings.json`: `{ workers, messages }`, which goes before what a project says about workers
- `agreed.json`: which commands somebody has agreed to run, and where
- `places.json`: for each project the secret word, the port of the app and those of its parts, and its budget as `{ dollars, since, terminal }`, with `terminal` false if it wasn't set in one
- `running/`: one file for each project that is open, `{ place, branch, pid, address, word, version }`, with the version that it was when it started
- `repositories/`: the copies of repositories, and `packs/`, the packs that were taken from elsewhere

## In .canon/

| Where | What | In git |
| --- | --- | --- |
| [`builds/NUMBER/`](#a-build) | One for each time that somebody was given work. A number is never used twice, also when somebody has deleted the newest | `job.json` and `notes.md` |
| [`answers.json`](#answers) | Every answer to a line | yes |
| [`matters.json`](#what-matters-stocks-and-ideas) | What matters most | yes |
| [`stocks.json`](#what-matters-stocks-and-ideas) | Every time that somebody took stock, and the first sentence of how it stands. `stocks/NUMBER.json` beside it holds the [snapshot](snapshot.md) of that moment | yes |
| `words/` | Every page that a build in use was made from, once, under the SHA-256 of its bytes. One that no kept build was made from is deleted here. `history/` keeps it all the same | yes |
| [`again/`](#answers) | The small programs that try a line | yes |
| `verify/PART/`, and `verify/_whole/` for `*` | The [tests from the pages](../work/verifying.md): `turned.json`, `places.json`, `faults.json`, `runs.json`, and `said.json` with what `verified` answers | yes |
| `verify/PART/work/` | What [Verify](../verify.md) wrote the last time, all of it | no |
| [`decide.json`, `decided.json`](#decisions) | What the owner has to decide, and what was decided for them | yes |
| [`rounds.json`](#proposals-tickets-and-rounds) | The rounds | yes |
| [`light/`](#in-the-light) | What others made of the words | yes |
| [`proposals.json`, `tickets.json`, `said.json`, `ideas.json`](#proposals-tickets-and-rounds) | What somebody wants, in their own words | no |
| `drafts/` | Text that isn't saved yet, under the page's path | no |
| `seen/` | The pictures that checkers took. One that no answer, nothing to decide and nothing that was said refers to any more is deleted | no |
| `history/` | Every version of a page that was saved with the app, or that the app found changed, as `DAY-TIME/` and the page's path | no |
| `.gitignore` | Written by the app, so that git gets just this | |

So somebody who only looks at a project sees how it stands and what it cost, and nothing that its owner said in private.

### A build

- In the folder are `job.json`, `message.md`, `answer.md`, `pages/` as they were, `notes.md`, `lines.json`, and `made/`, which holds what was made.
- The one in use keeps its `made/`, and so do the last five of each part that were in use before it, and any in which there is something that the app didn't put there. So does every build that was in use when somebody took stock. One that was finished and not taken keeps it until the part is built again.
- If `made/` is gone, the app offers the pages of that day alone, and says why.
- If `pages/` is gone, as in a fresh checkout, the old words are the page in `words/` whose name is the SHA-256 in `made_from`. If it isn't there either, as in a project from an earlier version, the app looks for it in everything that git has here: every branch and every ref, and not only the history of the one that is checked out. What it didn't find it looks for again as soon as git has something new, also while the app goes on running, and not before.
- All pages are asked for together, and not one by one. So a project with 100 pages whose old words only git has opens as quickly as one that has them in `words/`, in about a second on an ordinary computer.

`job.json` holds `{ number, kind, part, pages, eyes, lines, again, worker, model, effort, started, ended, state, why, cost, dollars, minutes, in_use, was_in_use, opened, from, made_from, also_fits, files, packs, tests, changed, round, proposal, harbour }`:

- `kind` is `read`, `build`, `check`, `sort`, `sentences`, `verify`, `say`, `take`, `light`, `explain` or `contradictions`. `lines` is how many lines it was given, and `again` how many of them had an answer before. A check also has `eyes`, which is `lines`, `wish` or `missed`. For `light`, `part` is `null`, `pages` is the list of pages, and `cost` is that of everybody together.
- `worker` is the name of the worker and never its command, which can hold a key. Nothing in what goes into git names a folder of this computer or an address that only it knows.
- `state` is `waiting`, `running`, `done`, `failed`, `stopped` or `cut_off`, and `why` says more in one sentence.
- `cost` is `null` if it isn't known, and `dollars` and `minutes` are the limits.
- `in_use` is true for the build that is in use, `was_in_use` is when it last was, and `opened` when somebody first opened it.
- `from` is the number of the build that this one was changed from, and is left out if it was made anew. Then `changed` is a list of `{ page, line }`: the new, changed and marked lines that the worker was given.
- `made_from` holds, for each page of the part, the first page, `meet` and each pack it was made with, the SHA-256 of the file's bytes, such as `{ "app/window.md": "9f2c…" }`. Each finished part that went along is in it too, as `parts/NAME`, with one [hash over all its files](#one-hash-for-a-folder). A check has one of its own, for what it was tried with.
- `also_fits` holds, in the same form, pages that were changed later only to say what the software does already.
- `files` is one [hash](#one-hash-for-a-folder) over what was made, without `NOTES.md` and without what `.gitignore` leaves out. So a fresh copy from git can tell that what lies in the folder for what was built is what that build made.
- `packs` is a list of `{ name, chosen }`, where `chosen` is true if no page named it. `tests` is `{ passed, not_ok: [text] }`, if the project has any.
- The jobs of a [round](../work/making.md) have the same `round`, a number. `proposal` is there if it was built or tried with the lines of a proposal that nobody has agreed to yet.
- Of tickets it holds only the `id` and what became of each.

### One hash for a folder

It is the SHA-256 of a text in UTF-8 with one line for each file, in the order of the bytes of their paths: the path below the folder with `/` between its names, a tab, the SHA-256 of the file's bytes as 64 small letters and digits, and a line end. Folders and links aren't in it.

### Answers

`answers.json` is an object with a list for every part, each `{ page, line, answer, saw, picture, by, when, build, check, knew, with, revision, dirty, accepted, mend, sorted, twice, again, was }`:

- `line` is the text of the line. `answer` is `true`, `false`, or `null` for "can't tell". A line that nobody has tried isn't in the list. All answers are kept, and [Lines and answers](lines.md#when-an-answer-still-counts) says which one counts.
- `by` is `person` if somebody has answered it themselves, `ai` if an AI has done so [in a terminal](../command.md#for-every-command), `program` if a [small program](../work/making.md#small-programs-that-try-a-line) did, `tests` if the tests from the pages did, and otherwise the worker's name. With `tests`, the answer also has `tests: { count, names }`, how many there were and up to five of their texts.
- `build` and `check` are the numbers of the build that was tried and of the check. For the whole, `build` is `null`.
- `knew` is a list of the checks whose answers to this line were shown to whoever gave it, and is left out if there were none. Whoever answers in the window or a terminal has seen the one that is shown there.
- `with` lists the other parts that were in play, and is left out if nobody said.
- `revision` is the commit that the project's folder was at, and `dirty` whether it had changes that weren't committed. Without git both are `null`.
- `accepted` is the reason, if the owner gave one. `said` holds the owner's words, if an AI passed them on. `picture` is the name of a file in `seen/`.
- `mend` is true if the owner has said that the software is wrong and not the words, or if a sorter said so. Then `sorted` is the number of the sort.
- `again` is the name of the small program in `again/`, if there is one.
- `was` holds the words that the answer was given on, if the line is said in other words since.

### Decisions

`decide.json` is a list of `{ number, kind, sort, about, text, seen, picture, answers, recommended, reason, continues, by_itself, state, answer, job }`:

- `kind` is `not_true`, `cannot_tell`, `decided`, `contradiction`, `light`, `packs`, `said` or `round`, for a round whose result is worse than what is in use. `sort` is one of the [five kinds](standing.md#five-kinds-of-open-things): `wrong`, `in_the_way`, `question`, `better` or `wish`. `about` is `[{ page, line }]`.
- `answers` is a list of `{ letter, text, does, changes }`. `changes` is `[{ page, old, new }]`, what this answer writes onto the pages.
- `does` is one of these: `right`, if the person says that the line is true; `keep`, which leaves the software as it is and writes onto the page what it does already, if there is something in `changes`; `change`, which writes there what it doesn't do yet; `build`, which says that the software is wrong; `use`, which puts the builds of that round in use; `any`, if it makes no difference; `accept`; or `nothing`.
- After `keep` the part has to be checked, and after `change` and `build` it has to be built. None of them starts any work.
- `recommended` is a letter, `reason` why in the sorter's own words, and `continues` what goes on without an answer. `by_itself` is the day on which Canon takes the recommended one, or `null` if it never does.
- `state` is `open`, `later`, `dropped` or `settled`. Each keeps its number, and none is used twice.

`decided.json` is an object with a list for every part, each `{ number, page, line, asked, decided, why, undone, by, answer }`, with numbers from the same row as `decide.json`: what was decided for the owner. `line` is the text of the line that it is about, or `null`. `by` is `builder` or `canon`. `answer` is `keep`, `any`, or what the owner wants instead, and is left out while nobody has said.

A question that comes from what somebody said, or from tickets, is kept in `said.json` or `tickets.json`, which git doesn't get. `decide.json` then has only its number, its state, what it is about, and the ids.

### What matters, stocks and ideas

- `matters.json` is a list of `{ page, line, why, behind, by, not }`: `behind` is a list of `{ part }` or `{ page, line }`, what is of no use while the line isn't true. `by` is `canon`, `person`, or `ai` if an AI has said it [in a terminal](../command.md#for-every-command), and `not` is true if the owner has said that the line doesn't matter that much.
- `stocks.json` is `{ can, care, stocks }`. `care` is `{ proposed, why, job }`, what Canon proposes. `can` is `{ text, when, job, lines }`, the first sentence of how it stands, where `lines` is `[{ page, line }]`, the lines that it rests on. `stocks` is a list of `{ number, name, when, revision, can, wrong, unknown, why, cost, open }`, where `open` is `[{ page, line, sort }]`.
- `ideas.json` is a list of `{ number, when, text, page, from, state }`, with `from` as `person`, or the number of the job in which it came up, and `state` as `kept`, `taken` or `dropped`.

### Proposals, tickets and rounds

- `proposals.json` is a list of `{ number, when, name, about, from, state, lines, touches, round, beside }`, with the states of `proposed` in [Asking and doing](../service.md#asking-work-and-wishes). `about` says what would be different for somebody who uses it. `lines` is `[{ page, text, was, after, for, out, same, chosen, found }]`: `after` is the text of the line before it, or its heading, `out` the reason if it was taken out, `same` true if it means the same as before, and `chosen` what the reader chose by itself where a ticket left it open. `touches` holds only what a reader said, because the rest is worked out each time.
- `tickets.json` is a list of `{ id, title, text, from, taken, lines, question, told, by }`. `by` is `file`, `list`, or `{ harbour: FILE }`, so that the app knows where to tell what became of it. `lines` is `[{ page, text }]`, and `told` the state that was last passed on. The state itself isn't kept, because it goes by the answers.
- `said.json` is a list of `{ number, when, text, picture, state, about, proposal, answer }`, with `answer` for what was only a question. It and `ideas.json` share one row of numbers. `state` is `waiting`, `to_decide`, `to_build` or `settled`, and `about` holds the page and the text of the line that came of it.
- `rounds.json` is a list of `{ round, parts, dollars, spent, builders, started, ended, state, why }`, with the states of a job, and `asking` when it waits for the owner.

### In the light

`light/light.json` is what the [workbench](../workbench.md) shows: `{ rounds: [{ number, when, how, by, cost, pages, things }] }`, the oldest first. The pictures lie beside it.

- `how` is `asked` if the builders only said what they would make, and `made` if they made it. `by` is how many there were. `pages` holds the SHA-256 of each page that this round is about, as in `made_from`. A page has changed since somebody looked if the last round about it has another one.
- A thing is `{ id, page, kind, name, ask, now, lines, sheets, groups }`. `kind` is `sees`, `happens`, `says`, `keeps`, `promises` or `means`. `name` has a few words, and `ask` is the question. When a page is looked at again, a thing that is still there keeps its `id`.
- `now` is how it really is, `{ text, picture, place }`, or `null` if there is nothing yet or nobody could tell. `picture` is the name of a file in this folder with a transparent background, and `place` is `[left, top, width, height]` on a page that is 1000 wide. Both can be missing. For `happens`, each line of `text` is a step.
- `lines` are the texts of the lines on that page that decide it. It is empty if nobody has written about it.
- `sheets` holds one for each builder, always in the same order: `{ text, picture, place, group, own }`. `text` is `null` if the builder has nothing of the kind, and `own` is true if it says that it chose for itself.
- `groups` is a list of `{ group, sentence }`: the sentence that would lead there. Sheets with the same `group` mean the same to somebody who uses it. `0` is always how it is now.
- A thing is as **loose** as the share of its builders who aren't in the largest group, and as **red** as the share who aren't in group 0. If `now` is `null`, it has no red. A page has the average of its things.
