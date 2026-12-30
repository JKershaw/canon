# Workers

Who builds, tries, reads and sorts. The app knows only this page about them, so that another kind can be added without changing anything else.

Work goes out as a folder and a message, and comes back as the same folder and an answer. A worker never sees the project itself.

- The folder is a new one somewhere else on the computer. The worker is told not to look outside it, and the app doesn't promise that it can't. [Large software](../../process/large.md) says what is better.
- The messages are the ones in [What to say](../../process/messages.md), with everything filled in. Whoever looks at a build can read what was said.
- Before the yes, the owner can see [what goes out](#what-goes-out-is-shown-before) to each worker.

All of the rest of this page is firm, except for the wording.

## To build

**The folder holds**

- all pages and packs in `canon/`
- the whole shelf of [packs](../keeper/packs.md) in `shelf/`, with one list of them all in `shelf/packs.md`, and any finished code that comes with a pack
- an empty folder `made/` for the part. When the part is changed, what is in use is in it
- a copy of each finished part that its pages lead to in `parts/NAME/`, without its tests and notes
- `lines.json` with the lines of the part, and those of the whole that this part is to mend, `[{ number, page, line, seen, open }]`, the last two empty
- For a check, a line that the tests tried and that isn't true by them alone has in `seen` what they saw, in plain sentences without the text of any test.

**It gets none of these:** an earlier build of its own part when it is made anew, the tests, the sentences that were made from its pages, anything that a checker's small program or a test says of a line that is true, and what other builders decided or wrote down.

**The message** names the limits, and which other parts are being built at the same time, and only those. The others are there already, or come later, and what the pages say about how they meet is firm all the same.

**What the builder leaves behind**

- `made/NOTES.md`. Its first line says how to start what was made, as `Start: COMMAND`. For a web page that needs no server, it is `Start: index.html`. A command for a terminal has the line as well, with an example of how to use it. Words that tell a person what to do, such as "open it in a browser", are no command. If it needs something that git doesn't get, such as packages, the notes have a line `Prepare: COMMAND`. The app runs it before the first start, and asks as for a start. The second line names the packs that it used, as `Packs: node, storage`.
- `made/decided.jsonl`, with one in each line for what it had to decide and somebody would notice: `{ "page": "app/window.md", "line": "the text, or null", "asked": "…", "decided": "…", "undone": "easily" }`. `undone` is `easily`, `hardly` or `never`. The app takes that file out of what was built.
- `made/ideas.jsonl`, if something came to mind that the pages don't ask for: `{ "text": "…", "page": "…" }`. The app takes it out too, and keeps it among what [could be better](../keeper/standing.md#five-kinds-of-open-things).
- Whoever changes something is told the two first lines of the notes as they are now, and to leave them so unless it is started in another way afterwards.

**When the builder says that it is finished,** the app looks whether every line that it was given to make or to mend has something in `seen` or `open`, and whether what was made starts. In a part that was only changed, those are the lines that are new, changed or to mend, and the others may stay empty. It is started in a new folder with its finished neighbours beside it, each in the folder of its part, as it would lie in the project.

- If not, the builder goes on in the same folder, twice at most, with what is left of its limits. With Claude Code that is the same one, and otherwise the command is started again.
- If what was made still doesn't start then, or a line still has nothing, it is kept but not put in use, and the app says so and offers it.
- What a builder says it saw is kept with the build, and isn't an answer.
- A build that went on somewhere else while the app was closed is fetched once at the next start, and has to meet the same conditions. It isn't sent back, because that would cost more than was agreed to.
- A build that was stopped or cut off is kept with what it has. The next build of that part goes on from there, unless the pages have changed since, and says so before it starts. `--new` begins again.

## To try

**The folder holds** the pages in `canon/`, a copy of everything that is in use in `made/`, or in a round of what it would put there, without the builders' notes, and an empty folder `tries/` for whatever the checker makes.

**The message ends** with the lines to try, each starting with its number and a full stop, as `12. The text`. Where it also says which numbers they are, it names none that isn't among them. It marks those that [matter most](../keeper/standing.md#what-matters-most).

**What the checker leaves behind**

- `tries/answers.jsonl`, with each answer as soon as it has it, so that a check that is cut off keeps what it has found: `{ "line": 12, "answer": true, "saw": "…", "with": ["keeper"], "picture": "12.jpg", "again": "12.mjs" }`.
  - `answer` is `null` for "can't tell".
  - `with` names the other parts that were in play while it tried this line, and is an empty list if there were none. The checker is told the names to choose from, and leaves it out if it isn't sure.
  - `picture` is a file in `tries/`, when a picture shows what words can't. It is a JPEG, no wider than 1280.
  - `again` is a file in `tries/`, a [small program](making.md#small-programs-that-try-a-line) that tries the line once more, and `broke` says in a sentence what the checker broke to see it say "not true".
- `tries/ideas.jsonl`, as for a builder.

**How it counts**

- A line that isn't in the file counts as not tried.
- Nobody is given more than 60 lines. A part with more is tried in several goes.
- Whoever comes [with a wish](making.md#who-looks-at-it) gets no pages and no lines, but what was made, in a folder where it can be started, and the wishes. What they find goes to the sorter, with the page that it is about if that can be told.
- Whoever looks for what the last one missed gets the lines that were called true, and everything that isn't true or was accepted. Only a line that they find not true gets a new answer. The others keep theirs, with `twice: true` beside it.

**A small program** is run with Node in a new folder, with `MADE` for a folder with everything that is in use and `DATA_DIR` for an empty one, and has two minutes. It ends with 0 if the line is true, and with 1 if it isn't, and then the last line that it prints is what was seen. Anything else is "can't tell".

## To read, sort, explain or take in

Somebody who reads before anything is built, who [sorts](decide.md#who-makes-the-list), who takes in what somebody [said](say.md) or a pile of [tickets](tickets.md), or who explains, gets the pages, the answers, the notes and what was decided, and changes none of them.

- Whoever [turns lines into sentences](verifying.md#turning-the-lines) gets the pages, `lines.json` as a builder does, and `words.json`, what the packs know. Their form is `{ lines: [{ page, line, sentences: [TEXT], why }], places: { NAME: [STEP] } }`, with `why` for a line that has no sentence, or whose sentences say only a part of it, and `places` only if the pack knows places. It is told that no builder will see it, and what the pack says about places.
- In the folder these are `canon/`, `answers.json`, `decided.json` and `said.json` as in [the files](../keeper/files.md#in-canon), `notes/PART.md`, and `seen/` with the pictures that they name.
- `words.json` is what `verify.mjs words` prints for the packs of these tests. Work writes it into the folder that `k.folder` gave.
- Whoever is asked for a form writes it into `tries/result.json`, and the message says so. That comes back from every kind of worker.
- The app also takes `result.json` in the worker's folder, and, if neither is there or can be read, a JSON object in the answer, fenced or not, in that order.

## For the light

- The reader's folder holds the pages in `canon/`, what is in use in `made/` if these pages are about something that was built, and an empty folder `tries/`.
- Each of the others gets the pages in `canon/` and the questions, without how it is now and without knowing what the reader thinks. Then the reader gets all the answers.
- Up to 12 pages go together, and more are done in several goes.
- If one of the others fails, the round goes on with the rest, as long as there are two.

## A worker can't start workers

- In every worker's folder lies a file `.canon-worker`, and the environment has `CANON_WORKER=1`. With either of them, the app starts no worker.
- The app then says that this is a worker's folder, that nothing is wrong, and that whoever wants work done starts Canon in the project's own folder.
- The only exception is a command given with `--worker` that is a file in that same folder, so that whoever builds or tries this app can use a pretend one.

## What goes out is shown before

- For each worker: the pages and packs, what lies in `made/`, each neighbour's copy with how many of its files are left out, how many lines, the message and the limits.
- Whatever goes along that is a builder's notes or decisions, or tests, is named.
- What the pages lead to that isn't there is named: a page or a pack that is missing, or a neighbour that isn't built.
- File by file it names everything that the worker gets, also `canon/canon.json`, `lines.json`, `shelf/packs.md`, and the pictures, fonts and other files that come with the pages or a pack.
- That is worked out by the same rules as the folder itself, and nothing is made for it.

## Which one

- `workers` in `canon.json` holds `build` and `check`, each `{ kind, command, name, model, effort }`, all of them optional. Whoever reads, sorts, explains, looks for contradictions, or takes in what somebody said or a pile of tickets is the one that checks.
- `kind` is `claude`, `command` or `harbour`. If it is missing, it is `command` if there is one, and otherwise `claude`.
- What somebody chooses in the window or with `canon settings` is kept for them, and goes before what `canon.json` says.
- `workers.others` is a list of two to six of the same form, for those who are asked for the light. Without it there are four: with Claude Code its two smallest models, each of them once with little thinking and once with more, and with any other command four of the same.
- Without any setting, the app looks for Claude Code on the computer and uses that. If there is none, it says what to install, that Claude Code has a sign-in of its own and Canon has none, and that any other command will do.
- When a worker can't be started, the app says what to do next in words for somebody who has never built anything.

## The kind `claude`

Claude Code on this computer, as the pack [Claude Code](../../packs/claude-code.md) says.

## The kind `command`

- The command runs in a shell, in the folder of the work, with the message as its input.
- It finds the limits in the environment, as `CANON_DOLLARS` and `CANON_MINUTES`, and the model and how much to think as `CANON_MODEL` and `CANON_EFFORT`, if they were chosen.
- It prints its answer. If the last line is a JSON object, the answer is its `result` or `text`, and the cost in dollars is its `total_cost_usd` or `cost`. Otherwise everything it printed is the answer, and the cost isn't known.
- Before it starts, the app says that this worker is told what it may cost, and that whether it keeps to that is up to the worker. The app itself can only end it when the time is up.
- It counts as finished when it ends, or when such a last line has come and ten seconds have passed, because some programs never end.
- When the time is up, or somebody presses Stop, it is asked to end, and forced after five seconds.
- Whatever it started is ended too, also after it has finished well, such as a server that it forgot.
- A check whose money or time was used up, and that has answered a line, is `cut_off` and not failed. Its answers count, its cost isn't thrown away, and the app says: "The money was enough for 40 of 46 lines. Try the other 6, about $1."
- A pile of tickets is written down ticket by ticket, so that one that was cut off goes on with those that are left.
- Otherwise it failed if its last line has `is_error`, if it ended by itself with anything but 0, if a builder left nothing in the folder for the part except notes, or if a checker has answered no line. If a worker says why, the app shows that.
- Its money counts as used up when the cost that it told is as much as it was given, or when it says so itself.

## The kind `harbour`

The same work, done by jobs in the owner's Harbour workspace, as [Harbour](harbour.md) says.

## Adding a kind

A kind is one file that can start work, stop it, and tell how it is going. It gets the folder, the message and the limits, and gives back the answer, the cost and how it ended. Nothing outside that file may count on the worker being on this computer, or on it finishing while the app is open. Work somewhere else goes on when the app is closed, and is fetched at the next start.
