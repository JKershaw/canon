# App

Canon on your own computer: read and write a description, have it built and tried, and know how it stands.

## What one can do

- **See how a project stands** in [a few plain sentences](app/keeper/standing.md): what one can do with it, what is wrong, what nobody knows, and what to do next.
- **Look at it from three distances** in the [window](app/window.md): [the log](app/window/log.md) of all projects, [a picture](app/picture.md) of one, and [the words](app/window/words.md) themselves.
- **Say what one wants** [in one's own words](app/work/say.md), or bring [a pile of tickets](app/work/tickets.md). It comes back as [a proposal](app/work/proposals.md): the lines that would change, with one price and one yes.
- **Have it made** in [one go](app/work/making.md): built, tried by somebody else, and mended until it is right.
- **Have the pages tried by a program** [after every build](app/work/verifying.md). Writing the tests is work for a worker, once for each line, and trying them costs nothing. What the description doesn't say comes back as a question.
- **Decide** [only what is truly one's own](app/work/decide.md) to decide.
- **Compare two** of the same part, [the one in use and one made from its description](app/window/docked.md): where they differ, whose fault it is, how one knows, and what is left to decide. One command asks both again, for nothing.
- **Close a version**: [take stock](app/keeper/standing.md#taking-stock) of what one has, what it cost, and what stays open.
- **Hold a page to the light** on the [workbench](app/workbench.md): what would others make of these words?
- **Look at [other projects](app/keeper/projects.md)**, also somebody else's, and see what has changed in them.
- **Do all of it in a terminal** with the [command](app/command.md), which is also how an AI uses Canon. What one does there shows in the window at once, and the other way round.

The app itself neither writes software nor judges it. It hands that to a [worker](app/work/workers.md), which is usually an AI. "Worker" is a word of these pages: people who use the app read "an AI", or the name of the one they chose.

## What it promises

All of this is firm.

- Nothing that costs money starts before somebody has agreed to it. [Money](app/work/money.md) says how.
- A build takes the place of the one before only when it is finished.
- One step brings back the build before.
- Every version of a page that was saved with the app, or that the app or git has seen, can be had back. One that was written and overwritten elsewhere before either of them looked is gone.
- The app never removes a build in which somebody has saved something.
- Before it replaces files that it didn't put there, or that have changed since, it says which, and asks.
- Before the first build in a folder, it says that an AI will do on this computer what the pages say, and that one should have read them.
- It changes a page only when somebody tells it to, and shows the old words and the new ones first.
- When a page was changed elsewhere in the meantime, neither version is lost.
- It works without the internet and without an account of its own. Only its worker, projects and packs that somebody names by their address, and tickets that somebody takes from Harbour need a connection.
- It sends nothing to anybody else. What a worker needs goes to the worker that one chose, and to Harbour only when that is the worker.
- One app at a time does the work for a folder. A second window or command joins the first, so nothing is built or paid for twice.
- A worker can't start workers by accident: in a worker's folder, and for any other folder from there, the app refuses whatever would start one, as [Workers](app/work/workers.md) says.

## Its parts

It is cut into seven [parts](process/large/parts.md), each small enough for one builder, so that one of them can be made again without touching the others. [Asking and doing](app/service.md) says how they meet.

| Part | What it does | Needs |
| --- | --- | --- |
| [Picture](app/picture.md) | Draws a project | nothing |
| [Workbench](app/workbench.md) | Shows what others make of the words | nothing |
| [Verify](app/verify.md) | Turns sentences into tests, and tries them | nothing |
| [Keeper](app/keeper.md) | Looks after the files, and knows how a project stands | nothing |
| [Work](app/work.md) | Has things done, and is the service that the others talk to | Keeper and Verify |
| [Window](app/window.md) | What people see | Work, and shows Picture and Workbench |
| [Command](app/command.md) | What is typed, and the package with all seven in it | all of them |

Whoever makes a part that needs another one gets the finished one, or makes a stand-in from the page about how they meet.

## Where it runs

- It needs Node 22 or later.
- It has been tried on Linux and inside Harbour OS, which is a computer in a browser tab. On a Mac it has been used from the terminal, and nobody has tried its window there. Nobody has tried it on Windows.
- Where systems differ, such as in how programs are ended or how paths are written, the app says so and doesn't pretend.
- On a phone one uses it inside Harbour OS, or looks at a [copy to show](app/window/copy.md). The one on a computer can't be reached from a phone, on purpose.

Not in this version: more than one person at a time, and putting what was built where others can use it.

Made with [Node](packs/node.md), [Ship's log](packs/ships-log.md), [Phone](packs/phone.md), [Plain words](packs/plain-words.md) and [Claude Code](packs/claude-code.md).
