# Screens

A pack for whatever is looked at in a browser. With it, a command that verifies things can start any such app, look at its screens, press and type, and say what isn't as it should be. [The form](../app/verify/form.md) says how a pack is written. What always holds is in [Buttons](screens/buttons.md) and [Forms](screens/forms.md). What only one app does is told with [Stories](screens/stories.md).

The pack knows no app in particular. What it has to know about one stands in the project's `project`.

It carries finished code: `pack.mjs` and `in-page.mjs`, and [the sentences](screens/pack.md) of the two pages, written in the form. They were made from these pages with Canon, by the Canon authors, and have Canon's licence, MIT. They were tried with Playwright 1.66, on a Mac and on Linux, on December 30, 2026: with ten faults planted in a small app all ten were noticed, and of 23 things that it found in a large one 4 were its own mistake.

## Starting

`project` is `{ start, folder, env, address, places }`.

- `start` is a command, run in `folder`, which is seen from where the verifying command was started, unless it begins with `/`. In `start`, `env` and `address`, `{port}` stands for a free port and `{data}` for an empty folder of its own. Each start gets new ones.
- It waits until `address` answers, for up to 30 seconds. When the command ends before that or nobody answers, it says so with the last of what the command wrote.
- The browser itself is opened once and shared by the starts after it. Each start has a window of its own in it, with nothing left from before. Ending it ends the command, with everything that it has started, and removes the empty folder. That takes no longer than the app needs. One that has ended counts as ended, also when the computer still lists it.
- Playwright is taken from where the project has it, or from the folder that `PLAYWRIGHT_AT` names. When it is in neither, it says that, and the last line is `Get it: COMMAND`, with the command that gets it and its browser.
- Nothing is loaded from outside the app's own address, unless `project` has `"outside": true`.

## Places

- `places` is `{ NAME: [STEP] }`. The steps lead there from the address. A STEP is `press "NAME"`, `type "WORDS" into "NAME"`, `open "/PATH"` or `wait for "NAME"`, for something that comes only after a while and in place of something else, such as a page that takes the place of the terminal it was started in. That is waited for up to 40 seconds. Without `places` there is one, called `the first screen`. Where the way is another one on a phone, there are two lists: `{ "computer": [STEP], "phone": [STEP] }`. With only one of them, the place is only there.
- Every place is there twice: as it is on a computer, 1280 by 800, and as `NAME, on a phone`, 390 by 844, touched and not clicked.
- One is at a place when the screen has stopped changing: nothing has moved, come or gone for a fifth of a second, nothing is being fetched, and no movement is going on that ends by itself. Something that moves for ever, such as a clock, doesn't hold it up for more than 3 seconds.
- As long as there is nothing to press and nothing to type into, the app is still opening, whatever it shows meanwhile. That is waited for, up to 30 seconds. When nothing comes, the place couldn't be reached, and it says what was on the screen.
- A NAME in a step that ends with `…` stands for the one thing whose name begins like that.
- What changes on a screen by itself, such as a clock, is found out once for each place, and not before each press.
- A step waits up to 10 seconds for what it presses. One that doesn't work says which one it was.

## Time

Hundreds of tests are tried with this, so it never waits longer than it has to. In an app that answers at once, pressing a button takes less than half a second with all the looking before and after, and so does typing a few words. Promises that belong only to a phone say so with `fits`. What only looks says so with `looks`, also what is asked after a press, so that one press answers them all.

## Finding things

- Only what somebody can see and use counts. What is hidden, switched off or outside of what can be scrolled to doesn't.
- `button` is everything that is there to be pressed, whatever it is made of: buttons, links, tabs, boxes to tick, entries of a menu. `field` is everything that words are typed into.
- A thing has the name that a screen reader would say. One without is called `without a name, in the WHERE`, with where it is on the screen, so that somebody finds it.
- Things in frames of the same app are found as well.

## Faults

The pack brings faults that are planted in the app's page before it loads, without touching the app's own files. For every sentence of the pack there is at least one that this sentence notices.
