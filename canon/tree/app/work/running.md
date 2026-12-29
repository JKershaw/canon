# How it runs

For whoever builds Work or uses it from a program: one process for each project, its address, and what keeps it safe. All of this is firm.

## One process for each project

- Each branch that somebody opens of a repository has one of its own too.
- The first command that needs it starts it, and everybody after that joins it. So nothing is built or paid for twice.
- It runs in the background, and goes on when the window is closed or when the command that started it has ended.
- It ends by itself ten minutes after the last window was closed, the last work was finished, and the last thing that somebody opened was closed or has ended.
- If it is ended during work, it stops the workers on this computer first.
- When the computer goes off or the app is ended by force, the next start finds what was going on, ends whatever is left of it here, workers as well as what was opened, and says that it was cut off. It starts none of it again by itself.
- That is only for work that was started here. Work that goes on at another computer, and came here with git, is left as it is, also in the files, and shown as going on there, with when it began.
- It has the same address at every start. If something else is using it, it takes another one and says so.
- `node work/app.js PLACE [BRANCH]` is the app for one project. It finds its Keeper beside it, in `../keeper/`, and writes its file in `running/`.
- If two are started at once, the second one sees that file and ends.
- If the one that is running is another version, as after an update, it is ended and the new one takes its place. While it has work going on, it stays until that is finished, and whoever asks for something is told so and what to do.

## Safe

- Only this computer can reach it. It listens on `127.0.0.1` and refuses requests whose `Host` isn't `localhost` or `127.0.0.1`.
- Everything needs a secret word, because other websites in the same browser, and other people on the same computer, can send requests to it too. This doesn't keep out a program that runs as the same person.
- The word is made once for each project, so that a window that is still open goes on working when the app is started again. `canon stop --all` makes a new one.
- The word stands behind the `#` in the address that is opened, so that it is sent to nobody, and in a file that only this person can read.
- What was built never runs on the app's own address, because it could press the app's buttons there.
- Each part has a port of its own, named in `PORT` in its environment. It stays the same at every start and with every build, because the browser keeps what a page has saved under its address. If something else is using it, the app says so and takes no other one.
- If what was built is only a web page, the app serves it there.
- An earlier build that is opened beside it has another port, and a copy of the data.

## Its calls

`import { service, find } from './work.js'`

- `const s = await service({ keeper, place, home, shelf, window, port })` gives `s.ask`, `s.do` and `s.news` for everything in [Asking and doing](../service.md). `keeper` is the Keeper's object for this project.
- With `window`, a list of folders, it also listens, and serves their files to a browser, the first one at `/` and each of the others at `/NAME/`. Then `s.address` is its address with the word.
- `s.end()` ends it.
- `await find({ place, branch, home })` gives the same three functions for a service that is running already, over the network, with `address`, or `null` if there is none. A command, and `visit`, start one in the background and wait until `find` finds it.
- `node work/relay.js ARGUMENTS` is the [owner's relay](harbour.md#the-owners-relay). `canon relay` starts it with the same arguments and ends as it ends.
- `node work/app.js` takes `../canon/` as the shelf, or the folder that `CANON_SHELF` names. It serves the folders `window/`, `picture/` and `workbench/` that lie beside it, and `example/` at `/example/` if the package has one. That folder is a [copy to show](../window/copy.md) and holds only what is public, so it needs no secret word, and nothing there can ask or do anything.
