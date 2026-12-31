# A copy to show

`canon share FOLDER` writes the project into a folder of plain files, for looking at in a browser. It is the same window, with the picture, the pages, the answers, the [light](../workbench.md) with its pictures, the [docked parts](docked.md), the changes, the notes, the cost and the last explanation.

All of this is firm, except for the wording.

## What somebody sees

- One line, on every page of the copy, says that this is a copy to look at, from which day, and where to get Canon, with a link to `https://github.com/JKershaw/canon`.
- It opens on the [picture](../picture.md) with the [first sentences](../keeper/standing.md#the-first-sentences), and not on the [log](log.md), because it knows of no other project.
- [How it stands, in full](evidence.md) is one press away and leads back. It says above it that this is how the project stood when the copy was made: the day, the revision and the snapshot's `id`. Every failure says when it was seen and on which revision, or that this wasn't recorded.
- For somebody who hasn't seen a copy before, the next step, in the place of the last of the first sentences, is **Show me how it works**: three stops in the picture, with a sentence at each. They are a line that somebody wrote, what was seen when somebody else tried it, and a loose page on the workbench, or, if nothing has been held to the light, something that a page leaves open. It never starts by itself, and ends when somebody goes elsewhere.
- What can't be done there isn't shown: no **Build**, **Check**, **Stop**, **Edit**, no answer to a decision, and no work as going on.
- Work that broke off isn't the first thing that a visitor hears.

## The folder

- Any web host can serve it, however simple and at whatever address, without a program running there. Opened as a file it can't work, because browsers don't load modules that way, and it says so in one sentence.
- It holds the window with everything that belongs to it, the pictures in `light/`, those in `seen/` that belong to a line that isn't true, or that nobody could tell, or to something that is still to decide, and `project.json`.
- `project.json` is `{ day, ask }`, where `ask` holds the answers of [Asking and doing](../service.md) under their names. Under `bench`, `job`, `versions` and `docked` there is one for each page, number or part, and `standing` and `status` are each `{ project, pages }`: the answer for the project itself, and an object with one answer under the `id` of each page. `compare` starts from the side that `share` was given, and ends at the project as it is. A window that finds this file beside itself takes its answers from there.
- `canon share FILE.html` writes only a docked part, [into one file](docked.md#in-a-copy).
- Running the command again renews it. It replaces only what it wrote there itself. If something else is in the way, it says what, and asks first.

## What it leaves out

- The workers' commands, the messages to them, the paths on this computer, who made a change, the titles and words of tickets and of what somebody said, and for a Harbour job its job, ID and spool. That a job was done by Harbour stays.
- Of what somebody wrote about a change it takes only the first line.
- In notes, answers and what checkers saw, this person's home folder is written as `~` and a worker's folder as `…`.
- Apart from that, those lines, the pages and the notes stay word for word, so the app says before it writes that one should have read them.
