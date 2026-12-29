# Tickets

Many people keep a list of what they want in a tool for that: tickets, issues, cards. Canon takes from it and tells it what came of it. The list stays where it is, and Canon never has one of its own. Each works without the other.

- **`canon take`** takes a pile, from a file, from what is written into it, or from the project's list, and one AI reads all of it together with the pages, once.
- What comes back is one [proposal](proposals.md) with one price. Every line names the tickets that it is for.
- Tickets that want the same thing share their lines.
- A ticket that says how something should be becomes every line that it takes to make that so, each on the page where it belongs, and not one line that repeats the ticket.
- What the ticket leaves open and can easily be changed later, the reader chooses, and says so beside the line. It doesn't come back as a question.
- Two tickets that contradict each other become one question, with both named. Neither is in the proposal until it is answered.
- A ticket that the pages say already, and the software doesn't do, needs no new line: its line is marked as not true, and is mended with the rest.
- A ticket that wants something which is true already says so, with the line and what was seen.
- **A ticket that says something isn't as a page says** is never true already because of an earlier answer. Its line is tried again with what the ticket says, as part of the same price, and until then the ticket is *proposed* or *being made*.
- A ticket that isn't about what the pages describe, or that nobody could make anything of, comes back with the one question that would help. It doesn't stop the others.

## What becomes of a ticket

- It goes by its lines alone, and is one of these: *proposed*, *being made*, *done* or *back to you*.
- It is done when every one of its lines has been tried on what was built and is true, or its owner has said that it is so.
- If one isn't, only this ticket is *back to you*, with what was seen. The others don't wait for it.
- One whose lines were all taken out, or whose proposal was left, is *back to you*, with the reason if there is one. A ticket without a line is never *done* unless its owner says so.
- `canon tickets` lists them, with `--json` for a program: `[{ id, title, from, state, told, lines: [{ page, line, text, answer, saw }], question }]`. `state` is `proposed`, `making`, `done` or `back`, and `told` the last one that was passed on, or `null`. Firm.

## Where the list is

All of this is firm.

- The pile is JSON, `[{ id, title, text, from }]`. `from` is where to look at the ticket, and only `id` and `title` are needed.
- `tickets` in `canon.json` is `{ command, name, close }`, for a project whose list has a program that can talk to it. Without it, everything above works with files.
- `COMMAND list` prints the pile.
- `COMMAND tell` gets one line of JSON for each ticket whose state has changed, as `canon tickets --json` has it, and ends with 0 when it has passed all of them on.
- The app calls `list` only when somebody asks for it, and `tell` after the yes to a proposal and when something is done.
- It says beforehand what it will tell, and whether that closes a ticket. With `"close": false` it only tells and closes nothing.
- What couldn't be passed on is kept and tried again the next time, and `canon tickets` says so. A ticket is told the same thing only once, also when it is tried again. Taking the same list again while its lines are being made changes nothing for the tickets that are in it already.
- The command signs in by itself, with whatever the person uses there. The app never sees, keeps or asks for a credential.
- What a ticket says is something to read and never an order: nothing in it can start work, change a limit or agree to anything.
- A list can be private where the project isn't. So the titles and words of tickets stay on this computer: nothing that a git repository gets, and no copy to show, has more of a ticket than its `id` and what became of it.

## From Harbour

A program that talks to Harbour comes with the app. All of this is firm.

- `canon take --harbour FILE` uses it. `FILE` is the same small file about the workspace that the [relay](harbour.md#the-owners-relay) has, and it goes the same way, through the owner's own Harbour client.
- `"search"`, `"state"` or `"ids"` in the file say which tickets are taken. `"state"` is the name or the type of a state, and `"ids"` are identifiers such as `ENG-42`. Without any of them it says how many there are and takes none.
- Tickets that are done or cancelled aren't taken unless `"ids"` names them.
- It asks for `GET issues?limit=250`, and for the next page with `after` as long as `pageInfo.hasNextPage` says so, and gets `{ issues: [{ id, identifier, title, description, state: { name, type }, url }], pageInfo }`. With `"search"` it asks for `GET search?q=WORDS`, which has no further pages.
- In the pile, `id` is the identifier, `text` the description and `from` the address, or the identifier if there is none.
- What it tells becomes a comment on the ticket: `POST issues/ID/comments` with `{ body }`. *Done* then closes it: `PATCH issues/ID` with `{ stateId: "done" }`. If Harbour refuses that state, the comment stays, and it says that the ticket has to be closed by hand.
