# Lines and answers

What can be true in a description, and what is known about it. The two are kept apart: whether something is so, and how well we know it.

## What a line is

All of this is firm.

- A line is one point of a list, one row of a table except its heading, or one paragraph.
- A point under another one is a line of its own, and the upper one's text goes without it.
- The text of a row is its cells with `: ` between them.
- A quote or a block of code belongs to the paragraph or the point before it. If there is none before it under the same heading, it is a line of its own.
- A page's title, its headings and lines that only name packs aren't lines.
- The text of a line is as it stands in the file, with its Markdown, without the sign of the list, and with its rows joined by one space.
- A line is firm if it says "This is firm", or ends with "Firm." If it says "All of this is firm", so is every line after it, up to the next heading of the same or a higher level. Under the title, that is the whole page. Nothing else makes a line firm.

How lines are numbered:

- Through the pages of a part, from 1: its own page first, then those that belong to it, in the order in which they are named, each followed by its own.
- Pages that belong to no part are numbered from 1 each.
- The same number is shown everywhere. In files, `line` is always the text, except in what a worker writes. In what is asked and done, `line` is the number, and `text` stands beside it.

The whole has lines too: those of the first page and of the page about how the parts meet. It is checked like a part and has no build of its own. If there are `parts`, it is called `*` in files and in what is asked and done. The command takes the project's name for it and prints that, because a terminal would read `*` as something else. Without `parts` there is one part and nothing beside it.

## An answer

- Somebody who tried a line gives one of three answers: **true**, **not true**, or **can't tell**. A line that nobody has tried has none.
- The owner can **accept** a line as it is, with a reason. An accepted line needs nothing more, and is counted as accepted and not as true.
- Every answer says who gave it, when, what they did and saw, and on which build.
- A new answer never replaces an old one in the record. Of those that count, the last one is shown, and beside it the one that disagrees, if there is one.

## Which line an answer belongs to

All of this is firm.

- An answer belongs to the words of its line within its part. When the words change, it no longer counts, and when they are changed back, it counts again.
- When a line moves, to another place on its page or to another page of the same part, its answer goes with it. If the same words stand in several lines, each keeps the answer that was given on its page, and one that has moved takes the answer of the line that is gone.
- When the same thing is said in other words, the answer goes along once somebody has said that it means the same: the owner when they save the page or afterwards, or the line of a [proposal](../work/proposals.md) that says so and was agreed to.
- Then the answer says so: "Said in other words on 3 January. Before: …"

## When an answer still counts

All of this is firm, except for the wording.

- An answer counts for the build that it was given on.
- When the part was **changed**, it goes on counting unless its line was given to the builder, to change or as a [mend](due.md#building). It is then called **carried over**, whether it was yes, no or can't tell.
- When the part was **made anew**, none of its answers counts any more. The app still shows what they were, and which lines were true before and aren't now. What the owner has accepted or said is right goes on holding too, except where [It lasts](../work/decide.md#it-lasts) says that they are asked again.
- When the files of a build are the same, to the byte, as those of the one before, everything goes on counting and nothing is carried over. `NOTES.md` doesn't count as one of these files.
- When an earlier build is put back, its answers count again.
- **A neighbour has changed.** Each answer names the finished parts that were in play when the line was tried. If none of these is another one now, the answer goes on counting. If one was changed, it goes on counting and is carried over. If one was made anew, the answer is **out of date**: "It was true when somebody last tried it, on 27 December. Since then Command was made anew."
- An answer that names no parts, because whoever tried the line didn't say, counts as if all neighbours of its part had been in play.
- Out of date is a state of its own, neither true nor untried, and is counted by itself everywhere.
- For the whole, an answer is carried over when a part that was in play was changed, and out of date when one was made anew.

## Why it turned

When a line was true and isn't any more, the app says which of these it is, from what it knows about the builds and never as a guess:

- **The software has changed:** the files of the part, or of a neighbour that was in play, are other ones than when the line was true.
- **Somebody looked harder:** all of these files are the same, to the byte.

## The same everywhere

- Somebody who fetches a project from git sees every line stand exactly as whoever made it does, with the same counts and the same first sentences, but for the last one. What failed, was proposed or was kept for later on another computer isn't part of the next step here.
- Nothing in a fresh copy counts as changed or as put there by somebody else, as long as its files are those that the last build made.
- The window, the command, a copy to show and the snapshot count the same way, and give the same numbers for the same state.

## The record behind a line

Pressing a line, or `canon review --page FILE`, shows all that was ever answered to it, the oldest first. All of this is firm, except for the wording.

- For each: the answer, who gave it, on which build and which revision, when, what was seen, and why it counts or doesn't.
- Why it counts is said in words, such as "tried by a checker who didn't build it", "tried by a program", "tried by 14 tests", "the builder's own try", "the owner's own answer" or "accepted by the owner: WHY". For one that was carried over it goes on with "carried over from build 139, because only other lines were changed since".
- What the record doesn't hold is shown as "not recorded" and never guessed.
- An answer about a build that isn't in use any more is marked as past, with what took its place.
- **The owner's answer settles a line.** So does that of somebody who was shown the earlier one, such as whoever looks for what was missed, or whoever tries the line again. The earlier one stays in the record, as past.
- Only two answers that were given without knowing of each other can be **conflicting**: one says that it's true, and the other that it isn't, or that nobody could tell. Whoever was shown the other answer has it in `knew`. Being newer doesn't make one of them win. Such a line has to be tried again, by somebody who sees both, and its sign says "Two answers disagree".
- Accepting is a decision, and doesn't disagree with anything.
- When a check finds a line not so that the owner had accepted or said yes to, both stay in the record, each with its own words and its own time.
