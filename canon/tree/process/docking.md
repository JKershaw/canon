# Docking

How to describe software that is in use, one part at a time, until somebody could build it again from the words alone, and how to know that it is so.

## The loop

One leads. Somebody else builds, and somebody else again compares.

1. **Describe** what the part does and why, and not how its code does it. Begin with what is stored, and with what passes between this part and the others. That is the largest gap in a first description.
2. **Build** it in an empty folder, from the description alone. The builder never sees the software that is in use, never hears that there is one, and isn't told what earlier builds got wrong.
3. **Compare** the two, both running on invented data. A script that asks both the same goes first, because it costs nothing. Then somebody with fresh eyes looks, who isn't told what was found before.
4. **Find the cause** of each difference that matters:
   - The words are silent, unclear or wrong: correct them.
   - The words are clear and the builder missed them: build again.
   - The software in use is at fault: note it, and describe what is better.
   - Either will do, or they differ on purpose: write down which, and why.
5. **Again**, until a fresh comparison finds nothing new that matters, and every earlier difference is settled or explained.
6. **Finish** with a new build from the final words, and somebody new who compares it. If that leads to a change that matters, it wasn't the last.

- What was built is never mended by hand. What was learned goes into the words.
- What can be asked by a script becomes a line in the script, in words that a person can read. The script has to notice a fault that somebody has planted on purpose, or its silence says nothing.
- A question of the script stands alone and leaves nothing behind that could change the answer to the next one.
- Before a difference is written down, ask whether the script itself has caused it, for example because the two began with different data.

## What each part leaves behind

- Its description, among the pages.
- What is known about the two, in [three files](../app/keeper/docked.md): where they differ and why, what both answered, what each generation found and cost, and what the owner is asked. It is written for the owner, who hasn't read the code.
- The script that asks both.
- The last build, so that the next part can be tried together with it.

## Who does what

- A cheaper AI was good enough to build and to compare. The more expensive one leads: it finds causes and writes the words.
- Somebody with fresh eyes looks from the first round on, and not only near the end.
- Only the owner decides whether the software in use is mended, what may be left behind, and whether the new one ever takes its place. Each such question says what every choice would mean and what is recommended, and the work goes on meanwhile.
- [Leading a round](leading.md) has what to say to an AI that does all of this by itself.
