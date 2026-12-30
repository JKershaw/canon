# The form

All of this is firm. Words in capital letters stand for something that a pack or a project brings.

## The command

`node verify.mjs STEP FOLDER`, where STEP is `sentences`, `list`, `suites`, `run`, `faults`, `compare`, `words` or `there`. `all` does the first four. A step whose files from the step before are missing makes them first.

- FOLDER holds `verify.json`: `{ "pages": [FILE], "packs": [FOLDER], "project": ANYTHING }`. Paths are seen from there. `project` is handed to the packs as it is. `"turned": FILE` can name what somebody has turned already, `[{ file, line, words, sentences: [TEXT], why }]`, with no sentences and a `why` for a line that can't be tried, and with both sentences and a `why` for a line of which they say only a part. `lines.json` has `part: true` for such a line, and its answer is never `yes`: it is `not proven` when all its tests say yes. It counts for a line as long as its words are the same.
- A line's `words` are its paragraph or its item of a list, without the sign of the list, with its rows joined by one space, and otherwise as written. They are the same words that the Keeper calls the text of the line, and a line in `turned` is found by `file` and `words` alone: its `line` can be left out.
- Everything is written to `FOLDER/.verify/`, or to the folder after `--out`. Nothing else in FOLDER is changed.
- `run` takes `--suite quick`, `--suite whole` or `--suite each`. `each` tries every test of the list by itself, from a fresh start, and `whole` is taken when nothing is said. `--fault NAME` plants one, `--only TEXT` tries only tests that have TEXT in them, and `--lanes N` tries so many at the same time (3 when nothing is said). `--on` goes on with a run that was stopped, and `--everywhere` makes the list with every thing in every place.
- `words` prints what the packs bring as one JSON object, `{ kinds, situations, actions, promises, steps, sights, sentences }`, each a list of texts, for whoever turns lines into sentences. It starts nothing. `there` starts the thing and prints what is in it, as `{ PLACE: [{ kind, name }] }`.
- `faults` plants every fault, one after another, and with `--new` only those that a sentence without a proof could notice. `compare` runs `whole` and `each`, and says where they differ.
- `--ai COMMAND` turns the lines that aren't in the form. The command gets the message on its standard input and answers on its standard output. Without it, no AI is used.
- It ends with 0 when every answer is yes, with 1 when there is a "no", with 2 when there is none but something couldn't be told, and with 3 when it couldn't do what was asked, and then says why.

## The files

- `sentences.json`: `[{ id, text, file, line, words, by, proven }]`. `file`, `line` and `words` are where it stands, by its first row, and what the line says. `by` is `page`, `pack` or `ai`. `proven` are the names of the faults it has noticed. `untold.json` has the lines that gave none: `[{ file, line, words, why }]`, with `why` if somebody has said it.
- `list.json`: `[{ id, text, sentences, place, kind, thing, situation, action, promise }]`. `list.txt` has the same tests in words, one on each line. The `id` is made from the text, so that it stays the same as long as the text does.
- `changes.json`: `{ new, gone, unreached }`, as the texts of tests and the names of what couldn't be reached.
- `faulty/`: the list and the answers with a fault planted, so that `list.json`, `answers.json` and `suites.json` are always those of the thing itself.
- `suites.json`: `{ quick, whole }`, each a list of groups, and each group a list of the `id`s that are tried from one start.
- `answers.json`: `[{ test, text, answer, did, expected, saw, ms, second }]`. `answer` is `yes`, `no` or `can't tell`. `second` is the answer of the second try, or `null`.
- `lines.json`: `[{ file, line, words, answer, yes, no, unknown }]`. `answer` is `yes`, `no`, `can't tell`, `not proven` or `untried`.
- `faults.json`: `[{ fault, noticed, gone }]`. `noticed` are the texts of the tests that say "no" with the fault and didn't without it, also those that are only in the list with the fault. `gone` are the things that can't be found any more, as `PLACE: KIND "NAME"`. A fault with something in either of them was noticed, but only a "no" proves a sentence.
- `runs.json`: one more entry for each run, the newest last.
- `going.json`: while a step goes on, `{ step, tried, of, no, seconds, left }`, new every five seconds. It is gone afterwards.

Each file is written whole or not at all.

## A pack

A folder with `pack.md` and `pack.mjs`. In `pack.md`, every item of a list that is in the form is a sentence. The other lines are for people, and are never counted.

`pack.mjs` exports what it has of these. All functions may be asynchronous.

- `prepare(project)` makes what several starts can share and that holds nothing of the thing, and gives back `ready`. `finish(ready)` ends it. Both can be left out.
- `start(project, { fault, ready })` starts the thing afresh, with nothing left over from before, and gives back `at`, which is handed to everything else. `stop(at)` ends it. Exactly one pack of a project has these two.
- `places(at)` gives the names of the places in the thing, and `go(at, place)` goes to one. Without them there is one place, called `here`.
- `kinds`: `{ KIND: { find(at) } }`. `find` gives `[{ name, … }]` for what is there now. Two with the same name are told apart as `NAME` and `NAME (2)`.
- `situations`: `{ WORDS: { of, fits(at), make(at, thing, ...values) } }`. Where `fits` gives back `false`, the situation makes no sense in this place, and there are no tests with it. It can be left out. Actions and promises can have a `fits` too, and it means the same there: a promise that is only for phones gives no test anywhere else.
- `actions`: `{ WORDS: { of, do(at, thing, ...values) } }`
- `promises`: `{ WORDS: { of, looks, before(at, thing, ...values), kept(at, thing, before, ...values) } }`. `kept` gives back `true`, or in words what was seen in place of it. When it throws, nobody can tell. `before` can be left out, and is called before the action. `looks` is `true` when asking changes nothing in the thing, also when it is only asked after an action. Such promises are asked together, in one start.
- `steps`: `{ WORDS: { of, action, do(at, ...values) } }`, for stories. When it throws, the step can't be done, and nobody can tell. Where a value `{NAME}` stands for a thing, `of` is its KIND and `action` the action that this step is, so that a `Never:` about it holds here too. Both can be left out.
- `sights`: `{ WORDS: { seen(at, ...values) } }`. `seen` gives back `true`, or in words what was seen in place of it, and changes nothing. It is waited for like a promise. A sight that says that something isn't there, or is still as it was, has `still: true`. It is asked again a second later, and has to be so both times.
- `faults`: `{ NAME: WHAT }`. WHAT says in words what goes wrong.

`of` is the KIND that it belongs to, or `null` when it belongs to the whole thing, and then `thing` is `null`. WORDS can have places for values, written `"{NAME}"`. In a sentence any text in double quotes stands there, and it is handed over as a value.

A thing is found again by its kind and its name after each start. It is waited for up to 10 seconds, and so is a promise that isn't kept yet, up to 3. Starting, and going to a place, can take a minute each, each step of a story 40, so that it can wait as long as its words say, and any other call into a pack 20 seconds.

## Sentences

- `Every KIND PROMISE.`
- `Every KIND, when it ACTION, PROMISE.`
- `While SITUATION, every KIND, when it ACTION, PROMISE.`
- `Whatever is done, PROMISE.` This is tried with every action of every thing, by itself and in every situation. An action that needs a value takes the first that another sentence gives it, and is left out when none does. A PROMISE that belongs to a kind is asked of each thing of that kind.

In place of `every KIND`, a sentence can name one: `the KIND "NAME"`. `At "PLACE", ` in front of a sentence means only there. A promise and an action must belong to the kind that is named, or to the whole thing.

`Story: STEP; STEP; STEP. Then SIGHT; SIGHT.` does the steps in this order from a fresh start, and then asks every sight. It has at least one of each. A `;` or `. Then ` inside double quotes doesn't count. `\n` inside them is a new row. With `At "PLACE", ` in front it begins there, and otherwise at the first place where its first step can be done. A story is one test, with the kind and the thing `null`, and has a start of its own. In `answers.json`, `did` has its steps, and `before` which of its sights were so before the first one. Nothing else is crossed with it. `Never:` holds for a story too: one with a step that presses or types into such a thing isn't done, and is told.

A SITUATION that belongs to a kind is made with each thing of that kind in the same place, one test for each. A situation without values of its own is written with those that the sentence gives. For `Whatever is done`, only situations without values are used.

`Never: the KIND "NAME", when it ACTION.` says that this isn't done at all, by no test. Without the ACTION, nothing is done with it. A NAME that ends with `…` stands for every name that begins like that, here and wherever a sentence names a thing.

`Not so: SENTENCE` takes away every test that this SENTENCE would give, wherever it stands. The sentence can be narrower than the one that it takes from.

The text of a test names the place, each thing by its kind and name, the situation, the action and the promise, in this order.
