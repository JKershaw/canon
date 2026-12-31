# Money

What work costs, who agrees to it, and how an amount is shared out. A price should help somebody decide, and never frighten them.

All of this is firm, except for the wording.

## Before

- Nothing that costs money starts before somebody has agreed to an amount. A budget is such an agreement too.
- **What it usually costs comes first**, and the most it can cost beside it in smaller words: "About $2. Never more than $25."
- What it usually costs is what the same kind of work cost last time on this part, or else what it cost for as many lines in this project, or else in Canon's own project, and it says which of the three. If none of these is known, as for a kind of work that Canon itself never had, the app says "Nobody has done this yet" and names only the most.
- For a part that was only ever made anew and is to be changed now, it says what making it cost, and that changing it should cost less. The other way round it says that making it anew should cost more.
- It says right there that this is what the worker reports, and that for somebody with a subscription it counts towards that and isn't charged.
- Before a check, what it costs to be sure of [what matters most](../keeper/standing.md#what-matters-most) stands by itself, beside the price of trying everything.

## Limits

- A limit is there to stop something that runs away, and not to make honest work cheaper. That is done by asking for less.
- Without a limit in `canon.json`, it is 30 dollars and 120 minutes for a part, and 3 workers at once. When the part has been built or checked before, it is then at least three times what that cost and took. A limit in `canon.json` holds as it stands, and if the same work took more than that the last time, the app says so before anybody agrees.
- For a round, the limit of a part holds for everything that is done to it together: building, trying, sorting and mending. The amount can be changed beside **Start** before one agrees, and the app says at once what would be left out for it.
- For a pile of tickets it is 2 dollars and 10 minutes, and 20 cents and one minute more for each ticket.
- For the light it is 4 dollars and 30 minutes for up to 12 pages, for everybody in it together.
- The [tests from the pages](verifying.md) cost nothing to try. Whoever turns lines into sentences has the same limit as whoever sorts, and is named in the offer by itself. When there isn't enough for all, that is the first to be left out, and never counts towards what a build or a check needs at least.
- For whoever reads, sorts, explains, looks for contradictions, or takes in what somebody said, it is 2 dollars and 10 minutes, and never more than for a part.
- The app doesn't limit a worker's memory.

## Sharing it out

When one amount has to do for several pieces of work:

- **Nobody is sent to work with too little to begin.** A build gets at least a dollar, or ten cents for each of its lines if that is more. A check gets at least 60 cents, or five cents for each line if that is more, and 40 for the sort after it. A sort, a read or a say gets at least 40, because getting to know a part costs about 40 cents before the first line is tried. When the same work was done before, the least is what its cheapest finished run cost.
- If the amount isn't enough for everybody's least, fewer are started, in the order of the parts. The app says before it asks which ones wait, and what amount would be enough for all.
- Each gets twice what the same work cost last time. One that was never done gets a share by the number of its lines, and never less than the least. If there is more, all of them get more, up to their limits.
- Before a build, enough is set aside to try and sort what it makes: what that cost last time and a quarter more. If there was no last time, it is five cents for each line and 40 for sorting, and never more than a third of the limit.
- What one doesn't use goes to those that come after it.
- **What is left over at the end of a check goes to the lines that nobody could tell only because the money or the time had run out.** They are tried in another go, and in one more, until none is left or the amount is used up. The app says how many it still couldn't get to.
- **What one uses beyond its share is taken from those that come after it**, before they start. So the whole only goes over the amount that was agreed to by what those still at work use beyond their own shares before they are stopped. The app says that where it says "at most".
- A piece that would get less than its least is left out and named, with what would be enough.
- Whoever [looks in another way](../../process/checking.md) does a check of their own with a limit of its own, and what is offered adds them up.
- What is shown for the single steps never adds up to more than the whole.

## While it runs, and afterwards

- One sees what it has cost so far, if the worker tells.
- When somebody's money was used up, the app says that, with the amount: "The 13 cents for it were used up."
- What a job in [Harbour](harbour.md) cost is what its receipt says, whatever the worker says itself. If the two are more than a tenth apart, the work shows both.
- A receipt can come after the work was taken in, and then the cost is written down afterwards, also for work that failed, was stopped or came too late.
- When nobody tells what something cost, the app says "not known" and never guesses. For what may still be spent, its whole limit counts, and the app says so there.
- A sum in which something isn't known says so, with how many: "About $116, without 3 that nobody knows." Such a sum tells what is known to be spent, and is never what a budget is measured by.
- Work that broke off is never the first thing that somebody hears about a project. It stands with the work, with what to do.
- **What it cost** lists every piece of work, the newest first, with its kind, its part, how many lines, how many of these had been tried before, how long and how much. Above them stand the sums: for building, for trying, for everything else, and for what was thrown away, because it failed or wasn't put in use.

## A budget

- `canon budget DOLLARS` says what may still be spent on this project. From then on everything that is started counts, and needs no other yes.
- What is left of it is also the most that anything started may cost: its limits are made smaller to fit. It is refused only if less is left than its [least](#sharing-it-out), and then the app says how much is missing.
- Without a terminal it can only be made smaller than what is left of it. A first or larger one needs `--yes`, so that an AI doesn't renew its own by accident. That stops nobody who does it on purpose. In the window it is the same: whoever sets a first or larger one there is asked once more, with the amount. It shows every budget, when it was set and whether from a terminal, and can end it.
- A person decides about money. An AI asks for one amount, sets it, and works within it.
