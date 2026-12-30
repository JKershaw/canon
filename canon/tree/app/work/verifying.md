# Tests from the pages

What the pages say is turned into tests, and a program tries them after every build. So they don't go out of date: when a line changes, its tests do. Trying them costs nothing. [Verify](../verify.md) makes the tests and tries them. This page says when that happens, and what becomes of the answers.

## What it needs

- A [pack](../../packs.md) that can try things: one with a `pack.mjs` beside its page, such as [Screens](../../packs/screens.md). It is one that the project's pages name, or that stands under `verify` in [`canon.json`](../keeper/files.md#canonjson). When what was made has an address or is a web page and neither names one, Screens is taken.
- When there is none that fits, as for a kind of thing that nobody has made a pack for yet, the app says so in one sentence, and everything goes on without these tests.
- What was made is started for them as [`open`](running.md) starts it, with a port and an empty folder for its data of its own, so that nothing that somebody has saved is touched. The pack gets the command, the folder and the address from the app, and whatever else it asks for from `verify` in `canon.json`. In `project`, `start` is the builder's `Start:` command, or `canon.json`'s for the whole; `folder` is a whole path; `env` is `{ "PORT": "{port}", "DATA_DIR": "{data}" }` and `address` `http://127.0.0.1:{port}/`. For a web page that needs no server, `start` is a command of Work's own that serves the folder on `PORT`. A `Prepare:` command is run first, as before any start.
- Work runs `node ../verify/verify.mjs`, seen from its own folder, on `.canon/verify/PART/work/`, where it writes `verify.json`. `pages` are the part's pages, the first page and the page about how the parts meet. `packs` are the folders that hold `pack.md` and `pack.mjs`, of the pack that tries and of every pack those pages name. `turned` is made from `turned.json`. `.verify/` stays there from one run to the next, so that what is proven stays proven.
- A pack can need something that isn't there, such as a browser. Then `prepare` or `start` throws with a last line `Get it: COMMAND`, Verify passes that line on, and the app says that command and goes on without these tests. When there is no such line, it says the last of what was written. That is never a fault of what was built.
- A pack that didn't come with Canon runs its code on this computer. So it is shown and asked about before the first time, like a command that came with the project.
- The app chooses the port and the folder for the data. A `Start:` command that sets `PORT` or `DATA_DIR` itself, in front of the command, loses these words there, as an example of the builder's has no say in it.
- The builder's `Start:` and `Prepare:` commands are asked about as for `open`. While nobody has agreed, the tests are left out, `needs` says so, and the round goes on. For a pack, what is agreed to is the hash of its folder, so a changed pack is shown and asked about again.

## Turning the lines

- A worker turns the lines of a part into [sentences](../verify/form.md#sentences) that a program can try, all of them in one go. It gets the pages, the lines, and the words that the packs know, and it is never the one that builds. It also writes down which places there are and how one gets to them, where the pack knows places.
- **Most lines that tell of something that happens become stories:** the steps that somebody does, and what is to be seen then. For one line there can be several, also for what must not happen.
- When the part is built already, the worker also gets `there.json`, with the names of what is there now, from `verify.mjs there`. They are only for finding things. What is to happen, it has from the pages alone. Without a build it takes the names from the pages. If a story can't find something by its name after the build, its line goes out once more, with the names that there are.
- It says of each line that can't be tried in this way that it can't, and why: only a person can judge it, or the packs have no words for it. That is as good an answer as a sentence.
- Where the page names a button only in passing, and the thing has one that says nearly the same, such as "Put it back" for "Put them back", that is a "no" like any other. The owner says which of the two it is to be.
- Only lines that are new or have changed go out again, and those with a `why` when the packs have learned new words since. It is part of the price of a round or a check, and usually costs about as much as a sort.
- What it wrote is checked against the words of the packs before it is used. What a person has corrected in `.canon/verify/PART/` stays.
- How to get to the places in `canon.json` counts more than what a worker wrote.

- When the amount that was agreed to doesn't do for everything, turning the lines is what is left out first, and is named. Nobody's check waits for it or gets less because of it. The same holds when the worker that turns them fails: the check goes on as it did before there were such tests.

## When they are tried

- **After a build,** the quick ones, or all when there is no list from before. When these say "no" to a line, nobody is paid to look for the same thing again.
- **At the end of a round or a check,** all of them, once.
- **When somebody asks:** `canon verify`.
- What the tests said is taken in and shown as soon as they are through, before any fault is planted. Planting them goes on behind that, and nobody has to wait for it. The tests aren't tried once more because of it.
- **What was tried on this very build isn't tried again.** When a check begins, or lines have been turned since, and neither the build nor the packs have changed, only the tests that are new are run, and the answers of the others are taken as they were. `canon verify` by itself runs all.
- Faults are planted once for each sentence that hasn't noticed one yet, and again when the pack has changed. That happens at the end too.
- They are tried on this computer, also when the workers are somewhere else, and in the background. While that goes on, one sees how many were tried, how many said "no", and about how long it still takes. How long it takes is no reason to leave them out. Whoever doesn't want to wait can stop them, and what was tried by then counts.
- A line is given to a checker only once the tests that it has are through, so that nobody is paid for what they can tell.
- A round doesn't wait for them where it needn't: a checker who tries other lines begins at the same time.

## What becomes of a "yes"

- When all tests of a line say yes, and its sentence has noticed a planted fault, the line is **true**, "tried by 14 tests". It isn't given to a checker, except when it [matters most](../keeper/standing.md#what-matters-most).
- When its sentence has noticed none yet, the line is tried by a checker as before, who hears what the tests saw.
- A line that was only turned in part is given to a checker for the rest of it.

## What becomes of a "no"

- What has the same cause is one thing, however many tests said it.
- At a line of the project, the line is **not true**, with what was done and what was seen. An AI looks at it before anything is mended, because the test may be what is wrong.
- A pack also asks for things that the project's pages may never have spoken of. For those the [sorter](decide.md#who-makes-the-list) looks at the pages and says which of these it is:
  - **The pages say it,** also by naming the pack. Then it is a [mend](../keeper/due.md#building), like any other.
  - Its line is then the pack's sentence, with the pack's page: it stands in `mend` of `k.sorted` and in the builder's `lines.json` under these, with what was seen, in every round until a run no longer says `no` to it.
  - **The description doesn't say.** Then it is a question for the owner: "Your description doesn't say what becomes of a half-written note when its window is closed. It is gone then. Should it stay?" The answer goes onto the page as a line, whichever it is, and the tests follow it. It is never asked again.
  - Several about one part are one entry of `decide.json`: its `text` has one point in each line, the answer that keeps them writes a line for every point onto the page, and one's own words answer the rest.
  - **The test is wrong.** Then it is kept among what [could be better](../keeper/standing.md#five-kinds-of-open-things) as something for the pack, with what was seen. The same isn't told again as long as the pack is the same.
- Until such a question is answered, it doesn't make the new whole worse than the old one, and no line is untrue because of it.
- "Can't tell" is counted and shown, and nobody is asked about it.

## What a builder hears

A builder hears what is wrong in plain sentences: where, what was done, and what was seen. It never gets the tests, the sentences that were made from its pages, or the places, and never hears that there are any for a line that is true. What a pack asks for it may know, because that stands on the pack's page.

## What one sees

- `canon status` has one sentence for each part that has some: "312 tests from the pages: 309 yes, 2 no, 1 that nobody could tell. 31 of its 40 lines have one."
- At a line, who tried it: "tried by 14 tests". [The record behind it](../keeper/lines.md#the-record-behind-a-line) names up to five of them.
- [`canon verify`](../command.md#having-it-made) prints all of them.
- After each round, how many lines have a test, how many planted faults were noticed, how many "no"s were the test's own mistake, and how long it took, beside the rounds before. So one sees whether it gets better.
