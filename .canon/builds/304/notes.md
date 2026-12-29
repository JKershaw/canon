Start: CANON_HOME="${DATA_DIR:-.}/.canon-app" node app.js "${DATA_DIR:-.}"
Packs: node, claude-code, storage, background-jobs

This starts it with an empty project in `DATA_DIR`, and keeps there what else belongs to a person, so that a try leaves nothing in `~/.canon-app/`. For a project of one's own it is `node app.js PLACE`: `PLACE` is its folder, and a branch can stand after it. It needs the Keeper beside it, in `../keeper/`. It prints its address and goes on until nobody needs it. It finds its neighbours beside it: `../keeper/`, and `../window/`, `../picture/`, `../workbench/` and `../canon/` if they are there. From a program: `import { service, find } from './work.js'`. The owner's relay is `node relay.js ARGUMENTS`. There are no packages to install, and Node 22 or newer is enough by what it uses; it was only run with 25.9.

The pages name Node and Claude Code. Storage and Background jobs I chose myself.

## How it was tried

- With a pretend worker, a pretend `claude` and a pretend Harbour on this computer. **No real AI has done any work through it, and no real Harbour has taken a job from it.** A worker may start no other AI, and has no credentials. So whatever depends on what a real AI answers is only tried as far as that the message asks for it and the answer in the right form is taken.
- With the finished Keeper and window as they are. The picture and the workbench weren't here, so two small stand-ins stood in for them in the browser. A round, an answer to a question, a remark, "This isn't so" and a copy to show were done in Chromium with Playwright 1.63.0.
- What `canon …` prints belongs to Command, which wasn't here. The calls behind it were tried.
- The `Start:` line was run the way the app checks a build, beside the finished Keeper: it took `PORT`, served the window, answered with the word, and ended with 0. It needs a shell like `sh`, so it won't run so on Windows.
- Only on a Mac. `notify-send` on Linux was not tried, and `osascript` only with a stand-in.
- To run rounds from inside this worker's folder, the question whether this is a worker's folder was left out in a copy for tests. It was tried by itself in the real code.
- One slip: a test took over `HARBOUR_LOCAL_SOCKET` from the environment it ran in, and so one `GET` for tickets went to the owner's real Harbour client. It answered 403, and nothing was read or sent. The tests clear these names since.

## What the pages leave open, and what I decided

The larger ones are in `decided.jsonl`. Besides:

- What Work has to remember for itself (process IDs, folders of jobs, how far a round has come) lies in `work/` beside `places.json`, only for this person. It is no part of a project.
- The yes to try a proposal first counts as the yes to start it, because its address opens by itself.
- Tests can make the waiting times shorter with `CANON_IDLE_MINUTES`, `CANON_RETRY_MINUTES`, `CANON_PATIENCE_MINUTES` and `CANON_OFFER_MINUTES`. `CANON_DEBUG` prints errors.

## What was missing or wrong in the pages

- **No page names Harbour's paths for a job.** Those for tickets are there, those for jobs aren't. `relay.js` has them in one table called `AT`: `POST dispatch`, `GET dispatch?clientId=`, `GET dispatch/ID`, `POST dispatch/ID/cancel`. They are guesses. Somebody who knows Harbour has to look at that table and at the names of its states before the relay is used. If the second one is wrong and answers 404, the relay takes that for "there is none" and sends.
- The Keeper has no call for writing `parts` into `canon.json`, so Work does that itself when a proposal that cuts a thing into parts is agreed to.
- The Keeper has no call to throw a small program away.
- The Keeper gives more than its pages promise, and Work uses some of it: `k.place`, `k.since`, `k.file`, `k.data`, `k.agreed`, and `beside` for `k.sorted`. A new Keeper that is made from the pages alone may lack them.
- The Keeper's notes for the sorter are only those of what is in use. In a round Work adds those of what was just built.
- `share` can't refuse with "read it first", because there is no code for that. It says it in `says`.
- Two answers from two tries of the same build that disagree are "conflicting" for the Keeper. So the sentences about what has happened don't say that such a line isn't true any more.

## Lines that aren't true

- "Work writes nothing into a project itself": except for `parts`, as above. The Keeper's `adopt` writes `parts` only for what is built already.
- "When the words of the line change, the program is thrown away": it is never run for the new words, but its file stays in `again/`.

## What wasn't tried

- The six hours of trying again, the ten minutes until the app ends, and a night's round: only with shorter times or smaller work.
- That a round ends when the next mend doesn't fit into the money, and that a line that somebody only looked harder at doesn't count as worse: only read in the code or tried with samples.
- A proposal from a branch in git, and `CANON_SHELF`.
- A price from Canon's own project.
