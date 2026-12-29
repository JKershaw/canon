# Projects

More than one description in the same window: one's own to work on, and any other to look at and follow.

## The list

- Every project is on it from the moment it is first opened, in the window or with a command.
- Each says how it stands in a few words and when it last changed. Those that are open now are marked.
- Taking one off the list deletes nothing.
- "Canon itself" is there from the start, from `https://github.com/JKershaw/canon`. It is fetched when somebody opens it, and until then the pages and answers that came with the app are shown.
- Several projects can be open at once, each with an address of its own in the browser. Stopping or closing one leaves the others alone.

## Opening one

There are three ways, in this order, and typing is the last of them.

1. **What is nearby.** Folders with a description that the app finds by itself, two levels down from where it was started and in the home folder. Each is a button with its name, its place and when it last changed. Then come those opened before.
2. **Choose a folder…** opens the computer's own window for that: `osascript` on a Mac, `zenity` or `kdialog` on Linux, PowerShell on Windows. Where there is none, the same button shows the folders in the app's own window.
   - There one sees where one is, as a path whose parts can be pressed, and the folders in it, those with a description first and marked. One press goes into one.
   - **New folder** and **Open this one** stay in sight, however long the list is.
   - A folder that leads to one with a description says so.
3. **Type it**: a path, or the address of a git repository, such as `https://github.com/NAME/PROJECT` or only `NAME/PROJECT`. If there is a folder of that name here, the folder is meant.

## Only for looking

What was opened by its address is only for looking.

- Nothing in it can be changed, built or checked, and nothing of its own is started.
- The first sentence says what this is, where it is from, of which day, and that it is only for looking. For one that came with the app it says that, and with which version.
- If it has no `.canon/`, the app says that it isn't known what was built and what is true. It doesn't say "never built".
- **Make my own copy** puts everything as it is now into a new folder in the home folder, and opens it there for reading and writing. It works without git. With git, the copy keeps the history and knows where it came from.
- It shows the branch that the repository shows first, and others can be chosen.
- The newest is fetched when it is opened, also by a command, then every five minutes while it is in view, and with a button.
- When fetching has failed, the five minutes stop, and it is fetched again only when somebody presses the button.

## What has changed

For following a project, and for coming back to one's own after a week. It comes from the history that git keeps, or without git from what the app has saved.

- **Changes** lists them, the newest first: when, what somebody wrote about it, and which pages. What isn't in git yet is at the top.
- Opening one shows the lines that came, went or are different, with the words that changed.
- Of what was built, it says only that it changed.
- Pages and lines that are new since somebody last pressed **Seen** are marked in the picture. The app says how many there are, and goes from one to the next.
- Nothing is new when a project is opened for the first time. What somebody has changed themselves isn't new to them, whether in the app or with their name in git.
- **Explain** has a worker read the pages, the answers and the latest changes, and say in at most ten sentences what this is, what has been going on, and which page to read first. It asks before it starts, like everything that costs money. What it said is kept, and shown with its date.
- In a project that is only for looking, whoever explains is Claude Code, which may only read and search there, or the person's own command. It is never one that the project names. With a command of their own, the app says first that somebody else's words go to it, and that they could ask it to do something.

## Safe

All of this is firm.

- Repositories are fetched with the `git` on this computer, which is signed in as the person is, so private ones work.
- The app never asks for a password or a token, and `git` can't ask either.
- If a repository can't be had, the app says what `git` said and what to do. It doesn't try again until somebody presses or an hour has gone by.
- No password that is in an address is shown or kept.
- Only `https://` and `git@` addresses are taken.
- A page or another website can't make the app fetch anything.
- Nothing from a repository is run. Its files aren't put on the disk as files, links that lead out of it aren't followed, and other repositories inside it are left alone.
- In a folder that came from somebody else, `git` is used so that the settings there can't start programs either.
- Where there is no `git`, or one that can't do this, projects on GitHub are fetched as the pack [Reading from GitHub](../../packs/reading-from-github.md) says, with their last ten changes, and more when somebody asks for them. For projects from elsewhere it says that a folder works.
- What was fetched for a change is kept, because it never changes. After that the app only asks whether there is a newer one.
- When GitHub has had enough for this hour, the app shows what it has and says when it goes on.
