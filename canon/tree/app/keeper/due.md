# What is due

What has to be built or tried again after a change, and what hasn't. The rule behind all of it: what nothing has touched is left alone.

All of this is firm.

## Building

- A [docked part](docked.md) that was never built here isn't due for building, trying or anything else, and never the reason for a next step such as "Nothing is built yet". What is known about it stands in its files, and whoever leads its rounds has it built.
- A part with [software that was there already](own.md) has to be tried and not built.
- Any other part has to be built when it never was, or when one of its pages has changed since, or a pack that it was made with.
- A pack that was only taken from the shelf and stands on no page yet is an exception: when a new version of the app brings another one, the app says so and leaves the part as it is.
- Lines that only moved, or that say the same in other words, need no building.
- In a project with `parts`, when the first page or the page about how the parts meet has changed, the app says so at every part, and a person decides which ones to build again. `build` without a name leaves those out and names them.
- A line that isn't true makes its part need building when the owner says that the software is wrong, or when the [sorter](../work/decide.md#who-makes-the-list) says that the page is clear about it. This is called a **mend**. Nothing is built until the owner has agreed to the build.
- A line of the whole that isn't true is mended in the parts that the sorter names, or that the owner chooses if nobody has sorted. These parts then need building, and the line goes along to each of their builders, among the lines of the part and with its own page. It isn't counted for the third below.
- An answer that the owner gives to such a line afterwards counts instead.
- While a mend is due, the next step is to build that part, and not to open it.

## Changed or made anew

- **Changed** means that a worker gets what is in use, with the old words and the new ones of the lines that are new, changed, gone or to mend.
- **Made anew** means that it gets the pages alone and begins from nothing.
- A part is changed when these lines are no more than a third of the lines that it has now. Otherwise it is made anew.
- It is also made anew when the old words can't be had any more, and when a pack has changed.
- When a part was changed five times in a row, the mends of one round counting as one, the app says that making it anew would show whether the pages still say everything, and what that costs. It changes the part all the same, unless somebody chooses that.
- If nothing has changed and somebody wants it built all the same, it is made anew.
- A person can always choose the other way, and sees what each may cost.
- What was changed becomes a build of its own like any other, and can be put back.

## Lines that only follow the software

- When somebody changes the words of a line that isn't true, the app asks whether the software should follow or the words only say now what it does already. In the second case the line has to be checked and nothing has to be built.
- That holds only if nothing else on the page has changed since it was built. Otherwise the part still has to be built, whichever was answered last.

## Trying

- A line has to be tried when the project's [care](standing.md#how-much-care) asks for it and no answer to it counts, or the one that did is [out of date](lines.md#when-an-answer-still-counts). With great care one that matters most also has to be tried after every build that could touch it.
- One that the care doesn't ask for, or that was open when somebody [took stock](standing.md#taking-stock), isn't due until somebody asks for it or its part is made anew.
- How thoroughly, and by how many, goes by [what matters](standing.md#what-matters-most).
- A line that a check is trying at this moment isn't tried by a second one. A check that is asked for meanwhile leaves it out and says which job tries it. If none are left, it doesn't begin and says so.
- When a part has been built again by itself, the app suggests trying the parts beside it.
- What was carried over is tried once more only when somebody asks for it, or at the end of a [making](../work/making.md).

## How a part stands

The first of these that fits:

| State | When |
| --- | --- |
| `never_built` | Nothing was built, and there is no [software of one's own](own.md) |
| `changed` | It has to be built, because of its pages, a pack or a mend |
| `not_true` | A line isn't true, or the project's own tests found something |
| `not_checked` | A line has to be tried |
| `to_look_at` | Somebody couldn't tell |
| `perhaps_changed` | Only the first page or the page about how the parts meet has changed, or a finished part that it uses is another one than when it was built or last checked, or nobody can tell |
| `done` | None of these. An accepted line doesn't stand in the way of it |
| `unknown` | Nobody knows what was built, as in a project of somebody else's without `.canon/` |
