# Snapshot

How a project stands, as one object that the window, the command, a page on its own and any AI get alike, so that they can be compared number for number. And two versions of a project, side by side. All of this is firm, except for the wording.

Asking for either changes nothing in the project, also the first time.

## `review`

It answers `{ snapshot, project, sentences, matters, versions, totals, works, fails, unclear, untried, stale, conflicting, gaps, decisions, working, spend, unknown }`.

- `snapshot` is `{ id, taken, revision, dirty, app }`. `revision` is the full git commit that the project's folder is at, and `dirty` whether there are changes that aren't committed. Both are `null` without git. `app` is the version of Canon, as `canon --version` prints it, and `taken` the time.
- `id` is the SHA-256 of the object without `snapshot.id`, `snapshot.taken`, `sentences`, `decisions`, `working` and `spend`, which can differ from one computer to the next. It is written as JSON in UTF-8 without spaces, with the names in every object in the order of their code points and every list as it is. So the same state has the same `id` whenever and wherever it is taken.
- `project` is `{ name, first }`. It holds no folder, no user name and nothing else about this computer.
- `sentences` are the [first sentences](standing.md#the-first-sentences), each `{ kind, text, lines }`. `kind` is `can`, `wrong`, `unknown` or `help`, and `lines` are the `ref`s behind it. What is new since somebody last looked isn't in it, because that is different for each person.
- `matters` are the lines that [matter most](standing.md#what-matters-most), as `{ ref, why, behind }`, with `behind` as a list of `ref`s and of parts' names.
- `versions` is `{ committed, changed }`. `committed` is the revision of the last commit. `changed` is `[{ page }]`, the pages that have changed since, also those that were removed or renamed.

**The lines**

- Every line of a page that belongs to a part or to the whole is in exactly one of six lists: `works` are the true ones and those that were accepted, `fails` those that aren't true, `unclear` those that nobody could tell, `untried` those that nobody has tried, `stale` those that are [out of date](lines.md#when-an-answer-still-counts), and `conflicting` those whose evidence disagrees.
- `totals` is `{ lines, works, fails, unclear, untried, stale, conflicting, carried }`. The six after `lines` are the number in each list, and `lines` is their sum. `carried` is how many of them have an answer that was carried over, so it isn't added.
- For each part, the counts are the same as in `canon status` at the same moment, and `stale` and `conflicting` are lists of their own in both.
- Each line is `{ ref, part, number, page, text, firm, answer, by, when, saw, revision, carried, turned, observations }`.
  - `ref` is `PART:NUMBER`, with the project's name for the whole, whose `part` is `*`.
  - `answer`, `by`, `when`, `saw` and `revision` are those of the last observation that isn't superseded, also in `conflicting`. In `untried` they are `null`.
  - `carried` is the number of the build that was tried, if the answer was carried over from it, and otherwise `null`. `turned` is as in `status`.
  - A line in `untried` or `stale` has `why`: that nobody has ever tried it, that only an earlier build was tried and when, or what has changed.
- `gaps` are the most consequential differences, at most five, as `ref`s: first the lines that matter most and aren't true, then firm lines that aren't, then the others that aren't, then conflicting ones, then those that nobody could tell, then firm lines that are out of date, first those that weren't true when they were last tried. Within each, they are in the order of the parts in `canon.json`.

**The observations of a line**

- They are every answer that was ever given to these words, the oldest first, each `{ answer, by, source, revision, when, basis, saw, superseded }`. `answer` is `yes`, `no`, `unclear` or `accepted`.
- `source` says where it came from, such as `check 78`, `build 71` or `owner`. `basis` says in words why it counts, as [Lines and answers](lines.md#the-record-behind-a-line) has it.
- One is `superseded` when it was made on another build than the one that `canon status` counts it for. It then says what took its place in `by`: the first later observation on a later build, or else the build in use. The one that `canon status` counts is never superseded. For the whole, which has no build, one is `superseded` when a later one was made on a later revision.
- The line is `conflicting` when two that aren't superseded [disagree](lines.md#the-record-behind-a-line).
- The owner's word that holds on after a later check is listed once, where the owner gave it, with the owner's words and time. The check is listed as its own, and its `basis` says that the owner had accepted the line, or said yes, before.
- What a record doesn't hold is `null`, shown as "not recorded", and never guessed.

**The rest**

- `decisions` are what `canon decide` lists, each `{ number, question, options, recommended, reason, continues, by_itself, about }`. `options` are `{ letter, text }`, and `about` the `ref`s that it is about. What there is none of is `null`, and nothing is made up for it.
- `working` are the jobs that are going on, each `{ number, kind, part, started, dispatch }`, with `dispatch` `null` if it isn't a Harbour job.
- `spend` is `{ reported, left, limit }`: what the workers said it cost, what may still be spent according to `canon budget`, and `"none"` as `limit` if no budget is set. None of it is an amount charged to anyone.
- `unknown` lists in plain words what the snapshot can't know: how much of a Harbour workspace's or a subscription's allowance is left, which parts' workers didn't always tell their cost, and how many lines have evidence whose revision wasn't recorded.

## `compare`

It is asked with `{ from, to }`. Each side is one of these:

- `committed`, the pages as they are in the last commit. It is `from` if nothing is said.
- `now`, the pages as they are in the folder now. It is `to` if nothing is said.
- a git revision of the project
- `stock:NUMBER`, one that was [taken stock](standing.md#taking-stock) of
- a snapshot that `review` gave, as an object

The states and observations of a commit are those in its own `.canon/`, those of `now` the ones in the folder now, and a snapshot brings its own. A commit that the folder is at, with no changes, has the same lists and the same `id` as `review` gives there.

It answers `{ from, to, counts, pages, behaviour, evidence, disagreements, unknowns, unknownLines }`, and neither side is replaced, written or put in use by it.

- `from` and `to` say what each is: `{ kind, revision, dirty, snapshot, built, parts, label }`. `kind` is `committed`, `now`, `revision`, `stock` or `snapshot`.
  - `snapshot` is the `id` of the snapshot that belongs to that side, or `null`.
  - `built` is `true` if every part was built from that side's pages, as far as its own `.canon/` shows, `"partly"` if some were, and `false` if none was. For a snapshot it is `null`, because it doesn't record that. `parts` says the same for each part.
  - `label` says in words what the side is, and what can't be known from it, such as "Not built yet, so nothing can be known about how it behaves." It also says so when a commit has no `.canon/` in it, and when a side is a snapshot.
- `pages` holds for each page on either side `{ page, change, lines }`, and each line is `{ change, was, is, ref }`. `change` is `added`, `removed`, `edited`, `moved` or `unchanged`, and `counts` has the number of lines of each.
  - A line that stands where another one stood, between the same neighbours, is `edited`, with both words.
  - Where more lines went than came, or more came than went, each that stays is paired with the one most like it, in their order.
  - A line with the same words in another place is `moved`. A page is never `moved`, only its lines are.
- `behaviour` lists the lines whose state is another one on the two sides, each `{ ref, was, is }`.
- `evidence` lists the lines that have observations on one side that the other doesn't have, each `{ ref, added, removed }`.
- `disagreements` are the lines that are conflicting on either side.
- `unknowns` say in words what can't be compared: a side that isn't built, a side that is a snapshot, lines that weren't tried on what is built there, and evidence without a revision. `unknownLines` has the list of `ref`s for each of them, at the same place.
- A difference is always said in words.
