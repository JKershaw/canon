# Harbour

Have the work done by jobs in one's own Harbour workspace, in place of a worker on this computer. Without Harbour, everything works as before.

- The owner chooses it for building, for trying, or for both. The round, the tries, the counting and the conditions for putting a build in use are the same as with any other [worker](workers.md).
- Canon doesn't talk to Harbour itself. It puts each job into a folder outside the project, the **spool**. The [owner's relay](#the-owners-relay) takes it from there to Harbour and brings back what came of it.
- The chat, the window and Canon itself can be closed meanwhile. At the next start Canon finds the same job, and never sends it a second time.
- Wherever a job is shown, one sees which Harbour job it is linked to, or that it isn't linked yet.
- When Stop was pressed, the app says that Stop was asked for, until Harbour has confirmed it.

All of the rest of this page is firm, except for the wording.

## The spool

- A trusted owner names it as `CANON_HARBOUR_SPOOL`, outside the project. Without it, this kind refuses and says what to do.
- For each job the app makes a fresh folder there, named by the job's ID, with a copy of the work's folder in `input/`, the message, and `manifest.json`, which doesn't change afterwards: the job's ID, what it is as `kind` (`build`, `check`, `sort`, `read`, `light`, `say`, `take`, `explain` or `contradictions`), the limits, the model and the effort if they were chosen, and each file with its size and hash.
- The job's ID is written down in the project before anything is sent.
- What the project keeps names the job's folder by this ID alone, and never where the spool lies on this computer.
- Nothing from the environment goes along, and no credential belongs in the spool, in the project or in a log.
- A job whose folder is gone is said to be gone, and nothing is sent in its place.

## The link

- Whoever sends the job writes the ID that Harbour gave it into `dispatch.json`, as `{ dispatch_id, at }`. The app reads it and writes it into the job's record. That is the one link between the two, and it doesn't change afterwards.
- **A job's minutes begin when Harbour has begun with it,** which is `startedAt` in the receipt. Until then it waits for its turn, for two hours at most, and wherever the job is shown it says so. The relay writes that time into `dispatch.json` as `began`.
- The job's record has it as `harbour`: `{ job, dispatch_id, refused, stop, stop_at }`. `refused` lists the IDs that the owner refused, `stop` is `asked`, `confirmed` or `null`, and `stop_at` since when.
- Until anything that came back has been taken in, the owner can refuse the link. The app writes `link.refused` into the job's folder, `{ refused: [dispatch_id], at }`. That ID is never linked to this job again, and the job waits for `dispatch.json` to name another one.
- Once something has been taken in, only Stop ends the job, and the app says so.

## What comes back

- It is in `result/`, with `result/answer.json` written last: `{ job, dispatch_id, manifest_sha256, files, result, cost, is_error }`.
- `job` is the folder's name, `dispatch_id` the one in `dispatch.json`, and `manifest_sha256` the SHA-256 of `manifest.json`, byte for byte. `files` is a list of `{ path, sha256 }` with every file in `result/` but `answer.json`, each under `made/`, `lines.json` or `tries/`. `cost` is a number or `null`. When it is known only later, it comes as `cost.json`, `{ dispatch_id, cost }`, beside `answer.json`.
- Nothing is brought into the project if one of these isn't so: every file in `result/` is named there and has its hash, the manifest and the ID are the ones that are linked, no field is missing, and the lines in `lines.json` have the pages and words that went out. The app says which it was, and what was in use stays.
- It is brought back only once.
- A result for a job that was stopped, or that names another job, is never used.
- The app then writes what became of it into `outcome.json`, `{ job, dispatch_id, at, canon_job, state, in_use, why, tests, stop, stop_at }`: the folder's name, the ID, Canon's job number, how it ended, whether it was put in use, why not, and whether the project's tests passed, or `null` where that isn't known or doesn't apply. Before that it writes only `brought.json`, when it has brought files back.

## Stop

- Stop writes `stop.requested` into the job's folder, also when the answer has come already or the app was started again since. What came is then not put in use. That is so also while the app starts what came, or runs the project's tests with it. The tests then count as not run.
- `stop.confirmed`, from whoever sent the job, says that Harbour has taken it. It counts whenever it comes. From then on the job's record, `canon wait`, the status, the window and `outcome.json` say so, and when.

## The owner's relay

`canon relay` carries jobs between the spool and Harbour. It is for the owner alone, on the owner's own computer, and the app never starts it by itself.

- It reaches Harbour only through the owner's own Harbour client on that computer, which is signed in and adds the credential itself: `HARBOUR_LOCAL_BASE`, with `HARBOUR_LOCAL_SOCKET` if there is one. It never reads, writes, prints or passes on a credential. Without such a client it sends nothing and says that this is the missing step.
- It works on the spool in `CANON_HARBOUR_SPOOL`, or `--spool FOLDER`. `--only JOB` takes one job.
- `--workspace FILE` names a small JSON file: `{ name, target, harness, room, model, effort }`, all but `name` optional. If it names no model or effort, the relay sends the one that the job was asked to be done with.
- It does one pass over the jobs and ends. `--wait MINUTES` makes it go on until nothing is waiting any more or the minutes are up, and then it looks a last time. After it has brought something back it looks for another 30 seconds, because the app may then send the next job.
- It first brings back what has finished, then passes on Stop, and then sends what waits.
- It can be run at any time, also after a restart, after a lost answer, or twice at once: nothing is sent twice or brought back twice. If a relay was ended in the middle, in whatever way, the next one goes on at once: it leaves a job alone only while another relay is really running and at it.
- `--pending` lists what isn't back yet, each with its ID, how it stands at Harbour and the time that is left, first what has finished, then the one whose limit is nearest.
- `--report` shows for each job the workspace, the ID, the `clientId`, the hash of the manifest, what came back and what was left out, what the app made of it, any stop, failure or lateness, the estimated cost, and what needs the owner.
- It ends with 0 when nothing went wrong, 1 when Harbour refused something or something couldn't be brought back, and 2 when it wasn't understood.

**Sending**

- Before anything is sent, it writes `clientid.json` into the job's folder, with the clientId `PREFIX-ROLE-JOB`, and never changes it. `PREFIX` is `canon`, or `--prefix NAME`. `ROLE` is `builder` for a build, `checker` for a check, and `reviewer` for anything else, or `--role NAME`. After the owner has refused a link, the next one ends in `-r1`, `-r2` and so on.
- It asks Harbour for the receipt of that clientId first. If there is one, it links that job and sends nothing. Only if Harbour says that there is none does it send. If Harbour can't say, it sends nothing and says so.
- What it sends is a named job, `Canon ROLE` and the first eight letters of the job's ID, with `subscription: "terminal-only"`, `appendProxyContext: false`, `reportsTo` if the owner gives `--reports-to ID`, and what the workspace's file says. It sends no permissions, no `inputFolder` and no credential, and the message holds no address of the client, so the worker can't start other jobs.
- The request is kept as `request.json`, and Harbour's receipt beside it. `--no-send` only writes the request.
- If the connection breaks before Harbour has answered, nobody knows whether it took the job, and the relay says so. The next pass asks Harbour for it by its `clientId` before anything is sent again, and a **Stop** in between goes to Harbour as soon as it is found there.
- Every request that starts or stops a job carries the header `X-Harbour-Intent: write`. Harbour's client refuses it otherwise.
- A message of more than 200 KB doesn't go into the request. It goes along as `input/message.md`, and the request says in a sentence that this is to be read first.
- When the same request would be refused again, as with 400, 413 or 422, it isn't sent again. The job ends at once, with what Harbour said and what one can do.
- If Harbour refuses the job, nothing is linked, the relay says which step is missing, such as a grant to send work, and ends with 1.

**What it asks Harbour**

Each address begins with `HARBOUR_LOCAL_BASE` and `/api/proxy/`, and what goes out and comes back is JSON.

| What for | It asks | And reads |
|---|---|---|
| The receipt | `GET receipts/CLIENTID` | 200 with `{ dispatchId, outcome, startedAt, finishedAt, finalMessage, use: { tokens, estimateUsd } }`. Only 404 says that there is none |
| To send | `POST dispatch` with `{ prompt, jobName, kind: "custom", clientId, target, harness, room, model, effort, subscription, appendProxyContext, reportsTo }`, without those that nobody chose | `id`. With 403 and `error: "DISPATCH_GRANT_REQUIRED"` the grant to send work is missing, and with 401 nobody is signed in |
| How a job stands | `GET dispatch/ID` | `{ id, clientId, status, finishedAt }`, or the same inside `item` |
| Stop | `POST dispatch` with `{ abort: true, abortTo: ID, target }` | 200 or 201 says that Harbour has taken it |

- A job has ended when its `status` is `done`, `failed`, `aborted`, `cancelled`, `closed` or `expired`. `queued`, `taken` and `blocked` go on. One that is `blocked` waits for a person, and `--pending` and `--report` say so, with what it asks as `finalMessage` has it.
- An answer about another ID or another `clientId` than the one that was asked for is never used, and the relay says so.

**What the worker is told, before the app's own message**

- To work only in its folder, a copy of `input/` in `work/`, to start no other agents, and to publish nothing.
- That it has no credentials and needs none.
- To stop what it started only by the exact process ID that it noted when it started it, and to leave a thing alone if it isn't sure.
- To write `work/DONE.json` last, `{ result, is_error }`, and to stop when `work/STOP` appears.
- The owner's own words come first, from `--extra FILE`.

**Bringing back**

- When the job has ended, or `DONE.json` is there and nothing in `work/` has changed for two minutes, it brings back `made/`, `lines.json` and `tries/` for a builder, and `lines.json` and `tries/` for anybody else. `--return` changes that.
- It leaves out what isn't evidence: `node_modules/`, `tmp/`, caches, a browser's profile, which it knows by what a browser puts there, and any file of more than 5 MB, or `--file-mb`. What it left out is listed in `left-out.json`. All together is never more than the manifest allows.
- Beside the answer it writes Harbour's state, when the job finished, its clientId, the model that was sent, and the use and estimated cost from the receipt. If the receipt has no cost yet, each later pass asks for it again, for a day. If one job has several receipts that all name the same use, it counts once. If that model isn't the one that was asked for, the job's record and `canon costs` show the one that was sent.
- If the app has decided about the job already, the relay brings nothing back and writes `late.json`: when the worker finished, when the app decided, and that nothing of it was used. If the worker finished before the app's limit, it says that it was collected too late and has to be asked for again.
- A job that the owner stopped is never called lost or late.
- When `stop.requested` appears, it writes `work/STOP` and cancels the job at Harbour, and writes `stop.confirmed` only when Harbour has taken that. If the job had ended already, `stop.confirmed` says that, and when. A job that was stopped before it was linked is over at once.
