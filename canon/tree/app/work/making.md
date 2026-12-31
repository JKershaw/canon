# Making it

One amount of money, one press, and it is built, tried by somebody else, and mended until it is right or the money is used. For a small thing that takes minutes, for a large one a night. In the commands and files it is called a **round**.

## What happens

1. **Read**, if nothing was built yet or more than one part has to be built.
2. **Build** what [has to be built](../keeper/due.md#building).
3. **Try** what was built, by somebody who didn't build it.
4. **Sort** what came out wrong.
5. **Mend** what the pages say clearly, and try that again. This goes on until nothing of that kind is left, or the next turn wouldn't fit into the money.
6. **Look once more**, if something was mended and the money is enough: every line that was only carried over is tried once, all together. What that finds isn't mended in this round.
7. **Say how it stands**: the [first sentences](../keeper/standing.md#the-first-sentences) are written anew, and what is left for the owner goes onto [their list](decide.md).

Before it starts, the app says what it will do, in which order, what that usually costs, the most it can cost, and the longest it can take.

- What is in use stays in use until the round is over. Then the new parts take its place together, and one step puts the whole back.
- If the new whole is worse than the old one, it doesn't take its place by itself, and the owner chooses. 
  - Worse means that a line that matters most or is firm, was true before, has the same words and was tried now isn't true; that more lines went from true to not true than the other way round; or that one of the project's own tests fails that didn't before.
  - A line that turned only because [somebody looked harder](../keeper/lines.md#why-it-turned) doesn't count against it.
  - A line that nobody has tried yet doesn't either. It is said beside the result: "Better in 6 lines, and 20 weren't tried because the money was used up."
- A round never changes a page. With a [proposal](proposals.md), the pages are changed before it begins, by the owner's yes.
- It works with the pages as they were when it began, or when it went on after an answer. What has been changed since is the next step afterwards.
- One round at a time works on a project. A proposal that is agreed to meanwhile waits, says so, and begins by itself when the round is over. Its lines are written into the pages then.
- It can be stopped at any time. Then what was in use stays in use, and what is finished is kept, for somebody to put in use.
- It goes on when the window is closed and when the command that started it has ended, as long as the computer is on.
- One that was cut off keeps what is finished and what is left of its money. The next step is **Go on with it**, which begins at the piece that broke off and needs no new yes.
- Where the work ends with the window, as inside Harbour OS on a phone, the app says so before the yes: "Keep this open. It stops when the phone is locked." It offers a worker somewhere else, if there is one.
- When something fails for a reason that passes, such as a lost connection, or a subscription that has nothing left for this hour, it says so, waits and tries again, for six hours in all. That time isn't in the longest it can take. When it doesn't pass, it leaves that part as it was and goes on with the others.
- When it is over or needs somebody, the app says so with a message from the computer, if the person has allowed that: from the window if it is open, and otherwise with `osascript` on a Mac and `notify-send` on Linux. If there is neither, it is the first thing to be seen the next time.

Each of these steps can also be asked for alone: only reading, only building, only trying.

## Reading first

Somebody only reads all the pages. It costs little and finds most of the gaps.

- They list what contradicts itself, what a builder would have to guess, what can't work, and, if it isn't cut into parts yet, whether it is too large for one builder.
- They name the lines that [matter most](../keeper/standing.md#what-matters-most) and propose how much care the project needs.
- The round stops only for what is [the owner's](decide.md) and can't be changed afterwards without losing something. It keeps what is left of its money, and when the last of these is answered, the next step is to go on with it, without agreeing again.
- Everything else that they found becomes one [proposal](proposals.md), which waits, and goes to the builder as the reader's advice.
- If the thing has no parts yet and is too large for one builder, the round stops with a proposal: the parts, their pages, and the page about how they meet. The yes writes them, and `canon.json` too.
- What is cut into parts already isn't cut again by whoever reads. They aren't asked about it, and when they name its parts all the same, the round goes on. If one part seems too large to them, that goes along to the builders with the rest.

## Building

- Whether a part is [changed or made anew](../keeper/due.md#changed-or-made-anew) is said before, and why.
- Parts are built at the same time, as many as [the limit](money.md#limits) lets. One that needs another waits for it only when that one isn't there yet. One that is only being changed is there and stays in use meanwhile, and what the pages say about how the two meet is enough. So ten parts that are all there and use each other are changed side by side.
- A part can be built by several builders at once. Then each is tried, and the best one is taken.
- **Whoever changes a part hears all that was seen.** Beside the old and the new words they get every line of the part that isn't true, with what was seen there and by whom. That includes a line whose words have changed since, with the words that it had then, and what a check found that nobody has answered yet. What was seen at one line is never told as if it had been seen at another.
- If something that was seen is left out all the same, the app says before it asks which line that is and why. A line that the owner has accepted is left out without a word.

## Trying

- **What a program can try, a program tries.** The project's own tests run first, then the [tests from the pages](verifying.md). So do the [small programs](#small-programs-that-try-a-line) that earlier checkers left behind. None of them costs anything.
- **An AI tries the rest**, line by line, by using the thing as a person does.
- **Only a person can judge** some lines. These come to the owner, all together, with what to do for each.
- When a part was made anew, or was changed for lines that are new or read differently, it is tried first, then the lines of others that these [can touch](../keeper/lines.md#when-an-answer-still-counts), and then the whole.
- After a mend, also in a round that began with one, every line that the builder was given is tried, and with great care also those that matter most. The others are carried over.

### Who looks at it

Two who look in the same way find the same things. So what matters gets different eyes, and what doesn't gets one pair.

- **The lines.** Somebody goes down every line that [has to be tried](../keeper/due.md#trying). This is always done.
- **What was missed.** Somebody gets the list of what the others found, and looks only for [something else](../../process/messages.md#to-somebody-who-checks-after-somebody-else). This is done for the lines that matter most, as far as the project's [care](../keeper/standing.md#how-much-care) asks for it, and for everything before something is let out.
- **A wish.** Somebody who has seen no page gets the thing as a newcomer, with [three to five wishes](../../process/checking.md#somebody-with-a-wish). This is done when a part is new, or when more than ten of its lines have changed. The wishes come from the first page or from the owner, and are shown before.
- For everything that was found one sees who found it, and what each kind of looking cost. So after a few rounds it shows which one was worth it.
- The owner can choose who looks, for one check or for the project.

### Small programs that try a line

- A checker who can try a line with a small program, from outside and as somebody who uses the thing would, leaves that program behind.
- The app keeps it beside the answer, and from then on runs it whenever the line has to be tried. It costs nothing, and its answer counts like any other, with "tried by a program" beside it.
- It is only kept for a line that is true and firm, or that matters most, and only if it said "not true" at least once when the checker broke something on purpose, in a copy.
- When it says "not true", an AI looks at the line before anything is mended, because the program may be what is wrong.
- When the words of the line change, the program is thrown away.
- No builder gets one of them or hears of it.

## Mending

- What the pages say clearly is mended by [changing the part or making it anew](../keeper/due.md#changed-or-made-anew), by the rule there and no other.
- The worst comes first: what matters most, then what is firm.
- A line that was tried and is true isn't built for, whatever the sorter says about it.
- What came out wrong again after it was mended goes onto the owner's list, with what was seen both times and three answers: make the part anew, accept it, or change the line.

**Try again**, after something has failed, does again only what failed. If five lines were left, those five are tried by one checker, and nobody goes through the rest of the part.
