# An order

A [round](../work/making.md) that nobody has to sit beside. Somebody orders it somewhere else, in a chat, from tickets or in a window of another program, and can close that. `canon order FILE` does it from there to the end, by itself. No AI watches over it. An AI does only what one does in any round, and a person is asked only for what nobody else can answer.

It uses what the other commands use, and does nothing that they couldn't do one after another. All of it is firm but the wording.

## The order

`FILE` holds one JSON object:

```json
{ "order": "ID", "repo": "https://github.com/OWNER/NAME.git", "branch": "BRANCH",
  "what": { "parts": ["PART"], "tickets": ["ENG-42"], "words": "TEXT" },
  "most": { "dollars": 20, "minutes": 240 }, "yes": true, "trust": true,
  "workspace": { "name": "NAME", "model": null, "effort": null } }
```

- `what` has at least one of the three. `parts` are built from their pages as they are, and `["*"]` is whatever has to be built. `tickets` and `words` first become one [proposal](../work/proposals.md), as with `canon take` and `canon say`.
- `most` is a limit for everything together, reading, building, trying and mending, and for the time from the first job on.
- `yes` says that whoever orders has agreed beforehand to whatever stays within `most`, also to the changes of the pages that the proposal makes. Without it, the proposal and its price are asked about once, together.
- `trust` says the same about every command that the project has for this computer, its `Start:` and `Prepare:` lines, its own tests and its packs, also one that a build of this order has only just brought along or changed. So the [tests from the pages](../work/verifying.md) run in an order's round as in any other. Without it, that is part of the same question.
- With `yes`, nobody is asked whether the software has to do what its page says clearly. It has to, and that is mended within `most`. What is still wrong afterwards stands in `waits`, each line once.
- An order is data. Nothing in it becomes part of a command line or of a path without being checked, and only `https://` and a folder on this computer are taken as `repo`. The words of tickets start nothing, raise no limit and agree to nothing.
- `workspace` is [what the relay takes](../work/harbour.md#the-owners-relay), so it can also have `target`, `harness` and `room`. If it names no `target` and no `room`, every job is sent with `cli` and `clean`: a computer of the owner's, and an empty folder of its own.
- A field that isn't known, one that is missing or one of the wrong kind is refused before anything is done, with all of them named at once.
- It never pushes to the branch that the repository names as its default, or to one called `main` or `master`, merges nothing and opens nothing for others to look at. If `branch` doesn't exist yet, it begins at the default one.

## What it does

It works in the folder that it is started in, which is empty or holds this same order. There it puts the clone, the [spool](../work/harbour.md#the-spool) and what the app keeps for itself. It touches nothing else on the computer. Started again there, it goes on where it was, and pays for nothing twice.

1. **It looks first,** before anything costs: whether the repository can be fetched and can be pushed to that branch, which it tries without changing it, whether Harbour's client answers and lets jobs be sent, whether the project's commands can run here, and which parts would be changed or made anew. If something is missing, it ends there and says all of it at once. One that is missing never keeps it from looking at the others.
2. **It says the price:** what it usually costs and how long it takes. When that is more than `most`, it leaves out what matters least and names it. If nothing useful is left, it asks.
3. **It does the round.** Every job goes to the workspace that the order names, through the [owner's relay](../work/harbour.md#the-owners-relay), which runs inside this same command. A question of the round's becomes an `ask`, and what doesn't depend on it goes on. That is every question that has come since the order began, however many were open in the project before.
   - When the round itself stops for something, such as a proposal to cut the thing into parts, that is an `ask` too. With `yes`, a proposal of this round's is agreed to, and the round goes on. An order never ends without `waits` saying why it stopped, as long as anything that was ordered isn't built.
4. **It hands over.** Every part that is in use is committed and pushed by itself, as soon as it is, with its pages if they were changed. A push that is refused because the branch has moved is tried again after a merge, if that goes without a conflict. What is pushed names no path of this computer, no address of the client, no model and no credential, and what the order set for this run only, such as the workers, isn't pushed either.

## What it says

One JSON object in each line of its standard output, and nothing else there. Everything for a person's eyes goes to standard error.

- `{ "now": { step, sentence, done, of, minutes_left, cost, most, parts: [{ name, state }] } }` whenever something of it changes, and at least every minute. `step` is `looking`, `reading`, `building`, `trying`, `mending`, `asking` or `handing over`. `state` is `waiting`, `building`, `trying`, `mending`, `right`, `not right` or `left out`. `done` and `of` count parts. `minutes_left` comes from what the same kinds of work usually take, and is `null` only when there is no such time. `sentence` is for a person: "Building, 3 of 5 parts, about 20 minutes left."
- `{ "ask": { id, text, options: [TEXT], recommended, waits: [PART] } }`. An answer comes as one line on its standard input, `{ "answer": { id, text } }`, or in the file after `--answers`, which holds a list of those. A text that isn't one of the options is taken as the owner's own words, as in [what is theirs to decide](../work/decide.md).
- `{ "end": { state, sentence, cost, minutes, pushed: [{ branch, commit, part }], lines: { true, not_true, not_tried }, waits: [TEXT] } }`, once and last. `state` is `right`, `partly`, `stopped` or `could not begin`. `cost` is what all its jobs cost together, the same as in the round's record. If the cost of one isn't known, the sentence says so. `waits` is what is left for the owner, or what was missing.

When only questions are left and nothing else can go on, it ends with `partly` after 10 minutes and says what waits. Started again with `--answers`, it goes on from there.

When its standard input ends, no more answers can come that way, and it goes on without them. When it is asked to end with SIGTERM or SIGINT, it has its jobs stopped at Harbour first, keeps and hands over what is finished, and says so in `end`. That takes no more than 50 seconds, and otherwise it says which jobs didn't confirm.

It ends with 0 for `right`, 1 for `partly`, and 2 for the others.
