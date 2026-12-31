# Work

The part of the app that has things done. It gives work to an AI, watches over it, and brings back what came of it. It is also the service that the window and the commands talk to.

What goes in, and what comes out:

- [Say it](work/say.md): what somebody noticed or wants, in their own words.
- [Tickets](work/tickets.md): a pile of wishes from a list that is kept elsewhere.
- [What could be](work/proposals.md): the lines that all of that would become, before anybody agrees.
- [Making it](work/making.md): built, tried and mended, in one go.
- [Tests from the pages](work/verifying.md): what a program tries after every build, for nothing.
- [Asking both](keeper/docked.md#asking-both): running a project's own script that asks a docked part and the software in use the same.
- [Yours to decide](work/decide.md): what only the owner can say.
- [Money](work/money.md): prices, limits, and what is left.

Who does the work:

- [Workers](work/workers.md): what they are given and what they give back.
- [Harbour](work/harbour.md): the same work, done by jobs in the owner's Harbour workspace.

[A copy to show](window/copy.md) is written by Work too:

- `share` writes the folder with the window and its `project.json`. That has `docked`, without a part and for each docked part, and says for `standing` and `status` what the project and each page get.
- With a `folder` that ends in `.html` it writes [one file](window/docked.md#in-a-copy): `docked.js` and `docked.css` of the window, the answer of `docked` for that part with the words of its description as `text`, and nothing else. Nothing in the file names a folder of this computer. If a file with that name is there already, it needs `agreed`.

[How it runs](work/running.md) is for whoever builds this part or uses it from a program: one process for each project, its address, and what keeps it safe.

Work writes nothing into a project itself. It has the [Keeper](keeper.md) do that.
