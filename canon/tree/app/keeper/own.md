# Software that was there already

Somebody can come with software that Canon didn't build, and with a description of it. Then the two are held against each other first, and nothing is built.

- Software of one's own is whatever a computer could run or show and the app didn't put there, wherever it lies in the project: in `made/`, in a folder with another name, or right beside `canon/`. Only what is in `canon/`, `data/`, `.canon/` and `.git/` is never taken for it, and neither is a readme, a licence, another page of text, a file that git leaves out, one whose name begins with a dot, or one that a command in `canon.json` or on the command line names, such as the project's own tests.
- When there is a description and such software, and nothing is known yet about the two, the first thing that the app says is: "There is a description here, and software beside it: index.html and 2 other files. Nobody knows yet whether they agree. Have it looked at." The button starts a check, and beside it stands what that usually costs.
- Until it has been tried, the app never says that it isn't built, and neither offers a build nor names a price for one. Whoever wants one all the same can still ask for it by name, and a `build` that leaves the part out says that this is why: there is software already, and nobody has tried it yet.
- The app finds by itself where it lies. If more than one folder could be meant, it asks, and writes the answer into [`canon.json`](files.md#canonjson) as `own`.
- A check gets a copy of it in `made/`, as of anything that was built. It counts, is opened and is compared like something that was built, and is called "yours" where a build has its number.
- The app reads it and never writes there, whatever is built afterwards.

**When a line isn't true**, the owner chooses as always whether the words or the software should change. If it is the software, there are two ways, and the app names both with their usual price:

- **Go on from yours.** The app copies it into `made/`, and changes the copy. From then on the copy is what is in use, and the old one stays where it is.
- **Make a second one** from the pages alone, to see whether they say everything.

When every line is true, it says so, and nothing has to be built.

A description that somebody has only just begun with one sentence, as [the window](../window.md#the-first-minute) asks for, says too little to hold anything against it. There the app goes on as that page says.
