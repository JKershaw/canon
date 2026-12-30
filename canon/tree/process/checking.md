# Checking

How to know that what was built is what the description says.

The description is also the list of what to check. Somebody who didn't make the thing goes down the page from top to bottom, tries every line by using the thing, and gives one of three answers:

- **True**: they tried it, and it is so.
- **Not true**: they tried it, and it isn't so. They say what they did and what they saw.
- **Can't tell**: the line is too vague to try, or only a person can judge it.

Something that was only tried with a stand-in, such as a pretend account or a pretend phone, is "can't tell" too. They say what worked with the stand-in, and what its owner has to press to see the rest.

## How much is enough

Not every line counts the same, and trying all of them thoroughly costs more than building them. So decide first how much the thing needs.

- Mark the few lines that matter most: those where somebody could lose work, money or a secret if they weren't so, or without which much else is of no use. These are tried first, and by two people who look in different ways.
- A game for one evening needs little more than that, and somebody who plays it once. What keeps the only copy of somebody's work needs every line tried, and those few again after every change that could touch them.
- It is good enough when these few are true, nothing that would harm somebody is open, and the owner has decided what only they can decide. Something small that isn't true can stay, written down where people will find it.
- Then close the version: write down what one can do with it, what it cost, what is known to be wrong, and what nobody knows. What was open doesn't come back as work until somebody asks for it.

## Somebody with a wish

Going down the lines finds what is wrong with them. It doesn't find what nobody has written, and it doesn't show how something feels to somebody who only wants to get something done. A folder could be chosen in our app by looking through the folders, so the line was true. Its owner used it for a minute and found no way but typing.

So before the lines are checked, somebody who has seen no page gets the thing as a newcomer gets it, and three to five wishes in the words its owner would use.

- Getting it, coming back to it another day, and getting rid of it are always among them. So is every way in that needs an account.
- They have only what a person has: the screen, a pointer and a keyboard. No commands made for programs, and no look at the code.
- If people will use it on a phone too, somebody else has it on a phone, with a finger and no pointer. They find other things. What two people with a large screen had liked was windows lying over each other in a space of 390 by 844 for the third.
- They write down where they looked first, what they had to guess, and where they gave up. A wish that took a guess is a fault, even if every line is true. It goes to [Faults](faults.md) like any other, and usually it is a page that has to change.
- The [message](messages.md#to-somebody-who-has-never-seen-it) for them says no more about the thing than its name and where it is.

## More about it

- [Faults](faults.md) says what to do with a "not true", and [What to say](messages.md) has a message for the one who checks.
- "Can't tell" is about the page. Say it so that somebody can try it, or leave it to the owner.
- The one who checks sees the description and the thing, and not what its builder says about it. Another AI can do it.
- **One go finds what shows when somebody does what the line says.** It rarely finds what needs two things to happen at once, and a second one with the same task misses the same. We had 16 faults planted to see that.
- So where something must never be lost, or money or a password is at stake, somebody else goes after the first. They get the list of what is known, and look only for [what was missed](messages.md#to-somebody-who-checks-after-somebody-else).
- The builder goes by the same lines while it works, and writes down what it saw. That doesn't replace the check by somebody else.
- For what is firm, and for what has to go on working, write tests as well. Somebody who builds nothing writes them from the pages, before anything is built, and the builders don't see them. They cost nothing to run again. So whoever checks a line and can do that with a small program should leave it behind. What they found unclear is worth as much as the tests, because whoever writes a test has to ask exactly. So settle it before the building begins.
- **What follows from the pages, a program can work out.** "Every button has a name" is a test already, once for each button that there is. So a pack says it once, a program finds the buttons, and nobody writes tests that go out of date. On a small app this made 130 tests that take half a minute, and they noticed ten of ten planted faults.
- **A "no" can be a hole in the description.** Of 181 on a large app about 130 were rules that said too much, 12 mistakes of the program and 1 a fault of the app. The other 38 were things that its description had never said, so whoever built it had chosen. Ask the owner, and write the answer down.
- If something like it exists already, such as the program that yours takes the place of, run the tests on that first. A test that fails there is wrong. If two builds that were made separately fail the same test, look at the test and the page before you look at the builds.
- A test accepts everything that the page allows. When we first built something again from nothing, 22 of the 24 tests that failed had expected a word or a button of the earlier build.
- **After a mend, try what was mended, and the rest once at the end.** In 147 jobs on our own app, checking cost 140 of 200 dollars. After mends, 485 lines that had been true were tried again. 12 of them weren't true any more, nearly all because somebody looked harder and not because the mend had broken them. One look at everything before it is let out finds the same.
- One doesn't replace the other. A build of ours had passed nearly all of its several hundred tests, and going down the pages still showed that one line in thirteen wasn't true.
