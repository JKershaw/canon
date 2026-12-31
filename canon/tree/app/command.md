# Command

The same app in a terminal, for people who like it there and for any AI. All of this is firm, except for the wording.

`canon` alone starts the app for this folder if it isn't running, opens its window, prints the address and ends.

- Before the address it says that the window opens by itself, and that otherwise this address goes into a browser. Under it stands: "If you are an AI, or want to stay in the terminal: `canon guide`".
- If a window is open already, another one opens in front with the same project. Either can be closed.
- Without a terminal it opens no browser, unless there is a [`PORT`](#the-package).

`canon help` prints the commands in the groups below. So do `--help`, and a mistake. `canon --version` prints the number of this version, and the command that gets the newest one. Where something else keeps the app up to date, as a store does, the environment names it in `CANON_UPDATES`, such as "Harbour OS's Store", and `--version` says that this looks after new versions, in place of the command. The app doesn't look for a newer one by itself.

## Where it stands

| Command | What it does |
| --- | --- |
| `canon status` | The [first sentences](keeper/standing.md#the-first-sentences), and under them the next step as a command, the parts and how each stands, what isn't true, the work that is going on, and the cost. It says beside a part how many of its answers were carried over or are out of date, and for each Harbour job which dispatch it is linked to. Under each part that `verified` answers for stands its sentence about the [tests from the pages](work/verifying.md#what-one-sees) |
| `canon review` | [How it stands, in full](#review-and-compare), from one snapshot |
| `canon compare [FROM] [TO]` | [Two versions](#review-and-compare) side by side |
| `canon pages` | The tree of all pages, each with how it stands |
| `canon find WORDS` | The lines that have these words |
| `canon matters` | The lines that [matter most](keeper/standing.md#what-matters-most), why, and how each stands. `--add PART LINE "WHY"` and `--not PART LINE` change that, and `--care little\|usual\|great` says how much care the project needs |
| `canon changes [PART]` | What has changed in the description, the newest first. `--since DAY` goes back to a day, and `--seen` takes the marks away |
| `canon stock ["NAME"]` | [Takes stock](keeper/standing.md#taking-stock): prints what it would say, and keeps it under this name. Without a name it only prints it. `--list` shows the earlier ones, and `--edit FILE` takes the words from a file of the form that `--json` prints |
| `canon notes [PART]` | What the builder wrote down |
| `canon costs [PART]` | [What each piece of work cost](work/money.md#while-it-runs-and-afterwards), the newest first, with the sums above |
| `canon explain` | Has a worker explain what this is and what has been going on |

## Saying what one wants

| Command | What it does |
| --- | --- |
| `canon new "SENTENCE"` | Makes a description out of one sentence. It starts no worker. `--pages` takes over the pages that lie loose in this folder instead |
| `canon say "TEXT"` | Takes what somebody has noticed, [in their own words](work/say.md). `--picture FILE` adds a picture, and `--later` only keeps it, for nothing |
| `canon wishes` | What was kept for later and what could be better. `--drop NUMBER` takes one off |
| `canon take [FILE]` | Takes [a pile of tickets](work/tickets.md) and makes one proposal of it. Without a file, from the project's own list, and with `-` from what is written into it. `--harbour FILE` takes it from Harbour |
| `canon tickets` | What became of each ticket |
| `canon propose` | Makes a [proposal](work/proposals.md) from other pages: `--from BRANCH` in git, or `--from FOLDER`. Pages that are new there, have another name or are gone are part of it |
| `canon proposed [NUMBER]` | What is proposed, line by line with the old words, what else it touches, and what it costs. `--without LINE` takes one out, with `--why "…"`, `--add PAGE "LINE"` adds one, and `--same LINE` says that it means the same as before. `--contradictions` has two readers look for them |
| `canon make [NUMBER]` | Agrees to it and has it [made](work/making.md). `--back` puts back one that was made. `--try` does that beside what is in use, and `canon make NUMBER --take` or `--leave` ends that |
| `canon decide [NUMBER ANSWER]` | What is [the owner's to decide](work/decide.md), or an answer to one of these. `--all` also shows what waits beyond the five and what was decided for the owner, and without it one sentence says how many there are of each. `--old` shows those that are settled, and `--again` has the list made once more from what the last check found |

## Having it made

| Command | What it does |
| --- | --- |
| `canon round [PART...]` | Has it built, tried and mended [in one go](work/making.md). `--everything` builds what needs no building as well, and `--builders NUMBER` has each part made by so many |
| `canon read` | Has somebody only [read the pages](work/making.md#reading-first) |
| `canon build [PART...]` | Builds these parts, or without a name those that need it. It says beforehand for each whether it is [changed or made anew](keeper/due.md#changed-or-made-anew), and why. `--new` and `--change` choose the other. `--inputs` prints what goes out to each builder, file by file, and starts nothing |
| `canon check [PART...]` | Has the lines tried that need it. `--matters` tries only those that matter most, `--again` all of them, `--carried` those whose answer was carried over, and `--lines 12,15` only these. `--by lines,wish,missed` says [who looks](work/making.md#who-looks-at-it), and `--missed` has somebody look for what the last one missed. `--inputs` as for `build` |
| `canon verify [PART...]` | Tries the [tests from the pages](work/verifying.md), for nothing, and prints every "no" with what was done and what was seen, what the description doesn't say, and how many lines have a test. `--quick` tries only the quick ones, `--faults` plants all faults again, `--everywhere` tries every thing in every place, `--only "TEXT"` only tests with this text, and `--lanes NUMBER` so many at a time. `--list` prints the tests and tries none. Lines that nobody has turned yet are counted, and turned first if somebody agrees to what that costs |
| `canon dock [PART]` | [Asks both](keeper/docked.md#asking-both), the software in use and the one made from its description, with the project's own command, and says how many answers were the same, what has changed since the last time, and what nobody has explained. The first time it says that there is nothing to compare with yet. It costs nothing. `--trust` agrees to the command beforehand |
| `canon docked [PART]` | What is known about [a part that exists twice](keeper/docked.md), as text: how the two differ, by kind, the questions with their choices, and what the owner has answered. `--proof` has everything that was asked, and `--history` the generations. `--answer QUESTION CHOICE` keeps an answer of the owner's, with `--words "…"` for their own words, also in place of CHOICE. The names of questions and choices stand beside them |
| `canon light [PAGE...]` | Asks others what they would make of these pages, for the [workbench](workbench.md), and prints what is loose and what doesn't match. Without a name, those that nobody has looked at yet or that have changed since. `--show` only prints what is known |
| `canon again [NUMBER]` | Does again only what failed in the last piece of work, or in this one |
| `canon wait [NUMBER]` | Waits for the work that is going on, or for this job, and says how it ended. Without a number it prints one line for each piece of work as soon as that has ended: its number, its part, how it ended, how many lines, what it cost and the first sentence of what the worker said. With `--minutes` it waits no longer than that, and gives 3 if it isn't finished. For a Harbour job it says which dispatch it is linked to, and whether Stop was confirmed |
| `canon stop [NUMBER]` | Stops the work that is going on, or only this job. `--all` ends the app for this project as well, and `--everywhere` for every project. If the app goes on running for others, it says for which. A job that isn't going on is named, with how it ended. For work somewhere else it says that Stop was asked for, until that has been confirmed |
| `canon budget [DOLLARS]` | [What may still be spent](work/money.md#a-budget) on this project |

## What was built

| Command | What it does |
| --- | --- |
| `canon open [PART]`, `canon close [PART]` | Starts what was made, and prints its address if it has one, or ends it |
| `canon use PART [NUMBER]` | Puts an earlier build in its place: the one before, or the one with this number, also one that was cut off. `--pages` puts back the pages that it was made from as well. `--round NUMBER` does it for all builds of a round together, and with `--before` for everything that was in use before it |
| `canon back PAGE [WHEN]` | The versions of a page that were saved, or puts back the last one of a day, or the one of a day and time |
| `canon answer PART LINE yes\|no\|mend ["WHAT WAS SEEN"]` | One's own answer to a line: it is so, it isn't, or it isn't and the software is wrong. `LINE` is the number that `status` and `check` show |
| `canon accept PART LINE "WHY"` | Accepts a line as it is, and prints it |
| `canon same PART LINE` | Says that this changed line means the same as before. With `--fits`, that it says now what the software does already |
| `canon adopt [PART...]` | Says that what is there already, [wherever it lies](keeper/own.md), was built from the pages as they are now. That doesn't copy or move it. If the files are the same as those that were tried last, the answers of then still count. If the parts aren't known yet, it suggests them from the pages and folders, and asks |

## Projects, packs and others

| Command | What it does |
| --- | --- |
| `canon projects` | The list of [projects](keeper/projects.md), and how each stands. `--forget NAME` takes one off |
| `canon copy [NAME]` | [Makes my own copy](keeper/projects.md#only-for-looking) of a project that is only for looking, into a new folder of this name, and prints where it is. `--in` says which project |
| `canon pack [NAME]` | Shows a [pack](keeper/packs.md): what it says, what it leads to and what uses it. Without a name, lists all of them. `--keep PART` puts it on that part's page and a copy into `canon/packs/`, `--without PART` says on that page that it isn't wanted, `--from ADDRESS` gets it from another project, and `--update` takes over what has changed where it came from |
| `canon bring` | Gets the newest from where the project is kept in git, if nothing here is lost by that, and says which pages and lines have changed, and which parts have to be built now. If something here isn't kept yet, it changes nothing and says what |
| `canon send "WHAT"` | Puts the pages, what was built and what is known about it into one commit with these words, and sends it to a branch of its own, never to the one that people get the software from. It names the branch and says what is in it. It leaves out what `.gitignore` names, and refuses if something looks like a key or a password, and says where. It ends with where that branch can be taken in, and says that others, and one's own other computers, get it only after that |
| `canon share FOLDER` | Writes a [copy to show](window/copy.md). `canon share FILE.html` writes [one file](window/docked.md#in-a-copy) with a docked part, which `--part` names. `--compare FROM` chooses what its comparison starts from |
| `canon link [NUMBER]` | Which Harbour dispatch each job that is going on is [linked to](work/harbour.md#the-link), or this one. `--refuse` refuses that link |
| `canon relay` | The [owner's relay](work/harbour.md#the-owners-relay) to Harbour, which is Work's `relay.js`. It needs no project, and is the same in every folder |
| `canon order FILE` | Does a whole [order](command/order.md) by itself, from the clone to the push, with the work done in Harbour. It is for a program that waits for it, and prints one JSON object in each line. `--answers FILE` gives it the answers to what it asked |
| `canon settings [NAME VALUE]` | What this person has chosen: the workers, and messages from the computer |
| `canon remove` | Takes the app off this computer. It ends it for every project, says what it has kept for itself, where, and how much room that takes, and deletes it once somebody has agreed. A `.canon/` in a project's folder is deleted only if somebody says so for that project. Descriptions and what was built stay. Last it prints the command that takes away the program itself. `--yes` agrees to deleting what the app has kept for itself, and never to a `.canon/` |
| `canon guide [PAGE]` | [How to work with Canon](#the-guide), for an AI that has never heard of it, or one page of Canon, such as `process/large` |

## For every command

- It works on the folder that it is run in. `--in FOLDER` names another, or the address of a repository to look at, with `--branch NAME` for another branch than the usual one.
- It does what it does through [Asking and doing](service.md): with the app if it is running for this project, and otherwise by itself, or by starting the app if there is work to be done.
- If it isn't clear which page is about the whole, a command that needs to know says so, names the pages to choose from, and ends. `canon` opens the window, where it can be chosen. `--first PAGE` chooses one and writes it down. `stop` and `budget` work without it.
- In a folder that has no description, `canon status` says which kind of folder it is, as the window does when it [starts](window.md#starting), and the one command that goes on from there: `canon new --pages` for loose pages, and otherwise `canon new "SENTENCE"`.
- `--json` prints one JSON value and nothing else, an object or a list as Asking and doing gives it, wherever `--json` stands in the command: the answer that has the command's name in [Asking and doing](service.md), `status` for `canon` by itself, and `job` for `notes`. Where the name is another one: `pages` gives `project`, `wishes` `{ ideas, said }`, `pack` `packs`, `link` and `wait` `{ jobs }`, `back` `versions`, `accept` and `same` what `answer` gives, `guide` `{ text }`, and `budget` `{ left, dollars, since }`. `relay` and `remove` give what they did. A mistake is `{ error }`.
- With `--json`, whatever has work done gives `{ jobs: [job] }` when it is finished. `say` and `take` also give `proposed`, the numbers of the proposals. `round` also gives `round`, `read`, `say` and `check` also `decide`, and `light` also `pages: [{ page, by, loose, red }]` and `things`.
- The exit code is 0 when it was done, 1 when it wasn't, and 2 when the command wasn't understood. `check` gives 1 when something isn't true, `dock` when something came out different that nobody has explained, or when it couldn't be done, `verify` when a `no` in `verified` isn't marked `test` or a part couldn't be tried, and `wait` 3 when the time was up first. `status` gives 0, also when something isn't true.
- A message about something that went wrong says what to do next.
- **A line's number** can have changed since it was last printed here. Then the command says what line 12 is now, changes nothing, and gives 1. `--text "WORDS"` makes sure of the line.
- **An AI never speaks for the owner.** Without a terminal, what `answer` and `matters` say is written down as given by an AI, is shown so, and counts like a checker's. `accept`, `decide`, `docked` with `--answer`, and `answer` with `mend`, need `--owner "WORDS"` there, with what the owner said, and these words stand in the record. An answer that `docked` keeps this way is marked as given by an AI.

**What has work done** says beforehand what it will do, what that usually costs and the most it can cost, and asks. This is so for `round`, `make`, `read`, `build`, `check`, `verify` when there are lines to turn, `say`, `take`, `light`, `explain`, `again`, `decide --again` and `proposed --contradictions`.

`verify` asks for everything once and before it starts anything: whether the commands and packs may run, and what turning lines costs. `--trust` and `--yes` answer that beforehand, also with `--list`. When the tests can't be listed or tried, it prints why, and never that there are none.

For `verify` with lines to turn, the command asks for an `offer` of kind `sentences` for these parts. On a yes it calls `start` with it, waits, and then calls `verify`.

- `--yes` agrees to the cost beforehand, and to nothing else. Only `canon remove` has a meaning of its own for it.
- `--trust` agrees to run a command from this folder, which is the one in `canon.json` or, for `open`, the one that the builder named.
- `--replace` agrees to replacing files that the app didn't put there. This also holds for `--page FILE`. It never replaces a page of the description with something else than a page.
- In a terminal, only what is typed after the question stands there is an answer to it.
- Without a terminal, whatever wasn't agreed to beforehand is refused, and it says which of these is missing, and the most it can cost.
- `--max DOLLARS` is the most that everything started by this command may cost together, and `--minutes` is for each part. Both can have a part after a point, such as `0.5`.
- `--model NAME` chooses the model, and `--worker COMMAND` another worker.
- It stays until the work is finished, and says how it goes and what really came of it. With `--no-wait` it starts the work, prints its number and ends.
- Ctrl+C asks whether to stop the work or leave it going. If the command is ended in any other way, the work goes on.

## Review and compare

- `canon review` prints on one screen the first sentences, how many lines work, fail, conflict, nobody could tell, weren't tried and are out of date, the gaps with the `ref` of each, the decisions, the work going on, what was spent, and what is unknown. It ends with 0.
- `canon compare [FROM] [TO]` takes `committed`, `now`, a git revision, `stock:NUMBER`, or a FILE that `canon review --json` wrote. Without them it compares `committed` with `now`. It prints first what each side is, then how many lines were added, removed, edited and moved and how many are unchanged, the lines whose behaviour or evidence is different, the disagreements, and what is unknown.
- `--json` prints the [snapshot](keeper/snapshot.md), or the comparison, and nothing else.
- `--page FILE` writes the same as one HTML file that needs nothing else: no network, no other file and no running app.
- The window, `--json` and `--page` of the same state have the same `snapshot.id`, and each shows it.
- Neither writes anything but the file that `--page` names and what `--first` chooses, or starts work, and neither needs a running app or a network, also in a project that was never opened before.

**The page that `--page` writes**

- The object is in it unchanged, in `<script type="application/json" id="canon-review">`, or with the `id` `canon-compare`, so that an AI reading the file gets the same numbers as a person.
- At its top stand the project, the revision as 12 characters, with "not committed changes" if there are any, the first 12 characters of the snapshot's `id`, when it was taken and by which version of Canon. Then comes the same as in the terminal, in the same order.
- Every number is a link to the lines behind it, and every gap to its line. Each line shows its words, its state as a word, and [the record behind it](keeper/lines.md#the-record-behind-a-line).
- A decision shows its question, its answers, the recommended one or that there is none, and the reason as a sentence of its own: "Recommended: b. The sorter's reason: The bell is too loud." A sentence that has its own mark at the end gets no second one. Then comes what goes on without an answer, and the lines that it is about, as links.
- The list that somebody opened is in the address after `#`, such as `#fails`, and opens again with it.
- It says that it is only a snapshot and doesn't change by itself.
- States and differences are written as words, and never shown only by colour. Where there is nothing to say, it says so and shows no empty heading.
- From a phone of 360 pixels to a large monitor, nothing is cut off and the page doesn't scroll sideways.

## The guide

What `guide` prints is short enough to be read at once: what Canon is, the steps of [Process](../process.md), and these commands.

- It says that faults go onto the pages and not into the code.
- It says that a person decides about money and about what nobody could tell, that an AI passes on such an answer with the person's own words, and that an AI therefore asks for one amount, sets it with `budget`, and works within it.

## The package

This part also makes the package that people install.

- `node pack.js FOLDER` puts it together from the parts that lie beside this one, and stops if one is missing.
- `package.json` has the name `@jkershaw/canon`, the licence MIT of "The Canon authors" from 2026, no dependencies, and the command `canon`, which is this part. Its `repository` is `git+https://github.com/JKershaw/canon.git`, exactly so, because npm only takes a version from there if the two are the same. Its `homepage` is `https://www.jkershaw.com/canon/`.
- `npm install -g @jkershaw/canon` installs it and gets the newest one, and `npm uninstall -g @jkershaw/canon` takes it away. Wherever the app gives one of these commands, it is this one.
- The folders `verify/`, `keeper/`, `work/`, `window/`, `picture/` and `workbench/` are the other parts, copied in unchanged. No part holds a copy of another before that.
- `canon/` holds Canon's own pages with the shelf of packs, and what is known about them, as far as a git repository gets it, in `canon/.canon/`. They are the pages of the nearest project above this part, where its [`canon.json`](keeper/files.md) says that they are, and nothing else that lies in its `canon/`. In the package they lie in `canon/` itself, beside a `canon.json` without `pages`, `made`, `workers`, `tests`, `start` and `data`.
- `node pack.js FOLDER EXAMPLE` also puts the [copy to show](window/copy.md) in the folder `EXAMPLE` into the package as `example/`, unchanged. Canon's own package is made with `docs/demo`, Canon on itself, so that whoever installs it can look at an example that needs no network.
- If there is a `PORT` in the environment, the app listens there. It opens its window by handing the whole address to `open` on a Mac and to `xdg-open` elsewhere, because only that address holds the secret word. With a `PORT` it does so also when it wasn't started from a terminal.
