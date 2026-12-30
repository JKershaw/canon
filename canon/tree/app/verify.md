# Verify

A command that turns a description into tests, tries them on the thing that was made from it, and says for each line whether it is so.

It knows nothing about any kind of software. What there is to try, and how, comes from packs. What is true only of one project comes from that project's pages. Made with Node, and with nothing that has to be installed besides. [The form](verify/form.md) says how packs, sentences and the files between the steps are written.

[An example](verify/example.md) shows it with something small.

It works in four steps. Each leaves files behind which can be read, corrected and compared with those before. Each step can be run by itself from the files of the last.

1. **Sentences**: what the description says, in a form that can be tried.
2. **The list**: every test that follows from the sentences for this one thing.
3. **The suites**: the same tests, put together so that they are quick.
4. **The answers**: yes, no or can't tell for each test, and from them for each line.

## Sentences

- A sentence names a kind of thing, and what is always so of it. It can also name a situation, and something that is done.
- A pack brings kinds of things, situations, actions and promises, and says how each is found, made, done or looked at. It brings sentences that hold wherever the pack is used.
- **A story** is several steps, one after another, and what is so after the last one. It is for a line that tells what somebody does and what comes of it. A pack brings the steps and the sights, and a story puts them together as it needs them, so a few of each say very much.
- A project's pages bring what holds only there. They also say where a sentence of a pack doesn't hold, and that counts more than the pack.
- A line is an item of a list or a paragraph, however many rows it takes.
- A line that isn't in the form can be turned into sentences by an AI, once for each line. Only words that the packs know are taken. When something else is in its answer, it is told what, and asked once more. If that doesn't help, the answer is refused, and the line counts as not turned. Every sentence keeps the line that it came from. When the words of a line change, its sentences are made again, and no others.
- Somebody else can have turned the lines before, all in one go. Then their sentences are taken as an AI's would be, by the same rules, and no AI is asked about those lines.
- What a person has corrected in the file stays, as long as the line stays the same.
- A line that isn't a sentence and couldn't be turned into one is counted and named. It is left for somebody to look at.
- When two sentences say the opposite about the same thing, both are shown with their lines, and neither is used.

## The list

- Several places are looked at at the same time, each from a start of its own.
- Code finds what is there of each kind, in every place that can be reached, and crosses it with the sentences. No AI takes part. The same description and the same thing give the same list, letter for letter.
- A situation from one pack goes with an action from another and a promise from a third, wherever they fit together.
- A thing that is there in several places, with the same kind and the same name, is tried in the first of them. The list says in which others it is as well. `--everywhere` tries it in all.
- What a project doesn't want done, such as downloading something or erasing everything, is never done. The tests that this takes away are counted and told.
- Each test can be understood by itself. It says where, in which situation, what is done, and what has to be so.
- The list is compared with the last one. What is new and what has gone is told. A place or a thing that couldn't be reached is told as well, and never left out quietly.

## The suites

- Code puts tests together that need the same start, the same place, the same situation and the same action. What only looks is asked in one go.
- Putting tests together never changes what one of them means. When the suite and the list by itself give different answers, the suite is wrong until somebody has shown that it isn't. The command can run both and say where they differ.
- What takes the time is starting and waiting, not asking. So every promise that only looks is asked wherever its action is done anyway, and "Whatever is done" gets a start of its own only where nothing else does the same.
- What one start leaves ready for the next, such as an open browser, is used again, as long as nothing of the thing itself is left in it. After something that hung, crashed or failed, everything is started afresh.
- **Quick** is run after each change and takes about a minute, also the first time: making the list has shown how long a start and a place take. It has at least one test of every sentence and every story that said "yes" the last time, as one that says "no" already can't notice anything new, all that said "no", for each planted fault that was noticed at least one test that noticed it, and as many others as fit. When even the first three take longer than a minute, it says so and names what takes the longest. **Whole** has all of them.
- Nothing is deleted from the list. For each test one can see which suites it is in.

## The answers

- "Can't tell" is never counted as yes. Nor is a test that couldn't be started.
- A test waits for what it expects, up to a limit, and never for a fixed time.
- A "no" is tried once more by itself, from a fresh start. If the answer is then another one, both are told, and it counts as "can't tell".
- A line is so when all of its tests say yes. The answer says how many there were. A line with no test is untried, and that isn't "yes" either.
- Many "no"s often have one cause. Those with the same sentence and the same thing seen, apart from names and values, are told together: how many, what was seen, and up to five of the tests. The one that is easiest to do by hand comes first.
- Every "no" says what was done, what was expected and what was seen, so that somebody can do the same by hand.
- One test that hangs or crashes ends by itself, and the others go on. Nothing that was started is left running, also when the command itself is stopped in the middle, or killed: whatever a pack has started, and what that has started in turn.
- While it runs, it says how many tests it has tried, how many said "no" and about how long it still takes. Each "no" is shown as soon as it is sure.
- Every answer is kept at once. A run that was stopped can go on from there, and `answers.json` says that it isn't complete.

## Planted faults

- A pack brings faults that can be planted in a copy of the thing. The command plants each of them, tries the list, and says which tests noticed.
- With a fault planted, the list is made afresh from the faulty copy. So a thing that the fault changes is found as it is now, and one that is gone is told.
- Nothing is tried again only to have it said again. When the whole suite was tried without a fault, and the list, the sentences and the project are still the same, those answers are what the faulty ones are held against. Planting faults leaves these answers as they are, also when it is stopped in the middle, and afterwards it brings the lines up to date from them, with what is proven now.
- Once a sentence has noticed a fault, its other tests are left out with that fault. Planting them all takes about as long as a few runs of the whole suite, and not as long as one for each fault.
- It can plant only those that a sentence without a proof yet could notice, so that a second run after a small change takes little.
- **A story can prove itself.** What it expects is asked before its first step too. If one of these wasn't so then, and all are so afterwards, its steps have made the difference, and it is proven without a planted fault. If all were so from the beginning, it is not proven yet.
- Until a sentence has said "no" to one of them, its "yes" doesn't make a line true. It is shown as not proven yet.

## Getting better

After each run it writes down how many lines have a test, how many planted faults were noticed, how many answers changed on the second try, and how long each suite took. It shows them beside those of the runs before.
