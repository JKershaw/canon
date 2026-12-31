# A docked part

What is known about a part that exists twice: the software that is in use, called **today's**, and one that was made from its description, called **the new one**. [Docking](../../process/docking.md) says why somebody would do that, and [the window](../window/docked.md) shows it. All of this is firm.

It lies with the description, in `canon/docking/PART/`, beside `canon.json`, as three files that people, agents and Canon can read. They are in git like the pages. PART is the name of the part in `canon.json`. A folder there without `docked.json`, or for a part that `canon.json` doesn't have, counts as nothing.

| File | What is in it | Who writes it |
| --- | --- | --- |
| `docked.json` | What the two do, where they differ and why, how each generation went, and what the owner is asked | Whoever leads the work. Canon never changes it |
| `seen.json` | What both answered when they were asked last | Canon, after [asking both](#asking-both) |
| `decided.json` | What the owner said | Canon, when the owner decides |

Every text in them is for somebody who uses the software and has never seen its code. A field that this page doesn't name is left alone and shown nowhere. When a file can't be read, or a field is missing that isn't in brackets here, everything else is shown all the same, with one sentence that says which file and what is wrong with it.

## What is known

`docked.json` is `{ part, page, names, ask, about, differences, rounds, questions, [later] }`.

- `page` is the page with the whole description, and `names` is `{ today, new }`, what the two are called.
- `ask` is `{ command, [takes], [needs] }`: the project's own command that asks both, run in the project's folder, and in a few words how long it takes and what has to be there for it. It can be left out.
- `about` is `{ short, two, state, made_of, special, not_here }`: what the part is for, what the two are, where the work stands, what the part is made of as `[{ name, text }]`, its special cases as `[{ title, text }]`, and what somebody may look for here that belongs elsewhere.
- `differences` is `[{ id, title, today, new, kind, why, [matters], [asked], [seen], [question] }]`.
  - `today` and `new` are what each does, in a sentence or two, and `why` is the reason why it is of this kind, or why it matters.
  - `kind` is `today` if today's is at fault, `new` if the new one is, `purpose` if they differ on purpose, `open` if nobody has settled it, and `either` if it doesn't matter.
  - `asked` are the ids of the things in `seen.json` that show it, and `seen` says in a sentence how it is known where no command can ask. `question` is the id of a question that is about it, and `matters` is true for the few that matter most.
- `rounds` is `[{ number, when, words, built, found, changed, dollars }]`, one for each generation, the oldest first: how the description was then, who or what built from it, what was found when it was compared, what was changed in the description because of that, and what building and comparing cost, or `null` if nobody knows.
- `questions` is `[{ id, question, background, options: [{ id, text, means }], recommended, because }]`. `means` is what would follow from this choice, and `recommended` the id of an option.
- `later` is a list of sentences: ideas that nobody has taken up.

## Asking both

The command starts both, does the same with each, and ends both. How it does that is the project's. It prints one JSON object in each line, and what isn't one of these is left out:

- `{ "about": { today: { name, version }, new: { name, version } } }`, once and first.
- `{ "asked": { id, group, text, today, new, same } }` for each thing that it did. `text` says it in one sentence, such as "Book a bike without a day." `group` is a heading. `today` and `new` are each `{ did, detail, like }`: `did` is what came of it in one sentence, `detail` a list of lines for a programmer, and `like` a short text for comparing, which is the same as long as it does the same, also where `did` holds a time or a number that is another one each time. `same` is whether the two did the same.
- `{ "failed": TEXT }` when it couldn't go on, or `{ "end": { asked, same } }` when it is through.

`seen.json` is `{ when, about, asked, runs }`. `asked` is as it came. `runs` has one more entry for each time, the newest first and 20 at most: `{ when, asked, same, changed, about }`, where `changed` are the ids of the things for which `like` is another one in today's or in the new one than the time before, or that weren't asked then or aren't any more. For the first run it is `null`.

- It is written only when the command came to its `end`. When it failed or was stopped, everything stays as it was, and the reason is said.

## What the owner said

`decided.json` is `{ list: [{ question, answer, words, when, by }] }`, the oldest first. `question` is the id of a question or of a difference. `answer` is the id of an option, or `null` when `words` say it. `by` is `person`, or `ai` for one given [in a terminal](../command.md#for-every-command) with what the owner said as `words`.

- The last one for each question counts, and none is ever taken out. To take an answer back, one with neither an answer nor words is added.
- An answer to a question about a difference doesn't change its `kind`. Whoever leads the next round reads the answers first, and changes `docked.json`.

## What follows from the three

The Keeper works these out, and nobody writes them down:

- **How many are there of each kind**, and how many questions have no answer yet.
- **What nobody has explained:** things that came out different and that no difference names in `asked`. They are shown before all differences, because either something has changed or something was overlooked.
- **What isn't seen any more:** a difference of which none of the things in its `asked` came out different the last time.
- **Whether the words have changed since the two were asked:** when the page was committed or saved later than `when`.
