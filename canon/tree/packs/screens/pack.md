# Screens

Looks at an app that runs in a browser. It starts the app, goes to its places, finds the buttons and fields that a person can see and use, presses and types as a person would, and says what isn't as it should be. It was made with Node and Playwright, and uses the Chromium that Playwright brings.

## What a project says about itself

In `verify.json`, `project` is:

    {
      "start": "node server.js",
      "folder": "app",
      "env": { "PORT": "{port}", "DATA_DIR": "{data}" },
      "address": "http://127.0.0.1:{port}/",
      "places": { "the list": [], "settings": ["press \"Settings\""] }
    }

`start` is the command that starts the app. It is run in `folder`, seen from where you run the verifying command.

`{port}` is replaced by a free port and `{data}` by a new empty folder.

`address` is where the app answers. There are 30 seconds for that.

`places` names the screens to look at, with the steps that lead there: `press "NAME"`, `type "WORDS" into "NAME"`, `open "/PATH"` or `wait for "NAME"`. The last waits, for up to 40 seconds, until there is a button or a field of that name: for something that comes only after a while and in place of something else, such as a page that takes the place of the terminal it was started in. Without it there is one place, `the first screen`. Each place is looked at on a computer (1280 by 800) and, as `NAME, on a phone`, on a phone (390 by 844).

Where the way is another one on a phone, a place has two lists: `"settings": { "computer": ["press \"Settings\""], "phone": ["press \"Menu\"", "press \"Settings\""] }`. With only one of them, the place is only there.

The app is still opening as long as there is nothing to press and nothing to type into, whatever it shows meanwhile. That is waited for, up to 30 seconds. A step waits up to 10 seconds for what it presses. A name in a step that ends with `…` stands for the one thing whose name begins like that. All the steps to a place, with the opening of the app and the waiting, have 55 seconds. Where the next step is a `wait for`, there need be nothing to press yet.

What changes on a screen by itself, such as a clock, is found out once for each place and left out when a press is judged.

Nothing is loaded from other addresses than the app's own, unless there is `"outside": true`.

Playwright is taken from the project, or from the folder that the environment names in `PLAYWRIGHT_AT`. When it is in neither, or its browser isn't there, it says so, and the last line is `Get it: COMMAND`, with the command to run.

A **button** is anything that can be pressed: a button, a link, a tab, a box to tick, an entry of a menu, a list to choose from, a box that reacts to a click. A **field** is anything that words are typed into. Each is called what a screen reader would call it. If two have the same name, the second is `NAME (2)`.

## Buttons

- Every button has a name.

A button on a phone has to be 44 by 44 (this sentence, and the one about sideways below, give tests on a phone only), counting all that reacts to a touch around it. A link in the middle of a sentence is excused.

- Every button is large enough for a finger.
- Every button has nothing lying over it.

Pressing has to change something that can be seen, or bring a file, a question of the browser or a new tab. Having the focus is not enough. A button that shows already what it leads to is excused, such as the chosen tab or choice, however the app marks it for a screen reader: as current, selected, checked, or pressed among others that aren't. A switch that stands by itself isn't excused.

- Every button, when it is pressed, shows that it was felt.
- Every button, when it is pressed with the keyboard, shows that it was felt.

"With the keyboard" is tried on a computer only. It means: reached with the Tab key, and inside a group the arrow keys (tabs, a menu, a tree, or a list that is chosen from while the words stay in a field above it), then Enter, and if nothing comes of that, the space bar (in a field, only Enter). When something takes the Tab key for itself, such as a terminal, one button behind it says so, for all of them.

- Whatever is done, the app reports no error.
- Whatever is done, the screen can't be pushed sideways on a phone.

A table or a picture that moves sideways within its own frame is no fault, as long as the rest stays.

## Forms

- Every field has a name that says what belongs into it.

A field for a number, a date, a time or an address of some kind gets something of that kind in place of the words below.

- Every field, when it is typed into with "Blue heron by the pond", holds exactly that.
- Every field, when it is typed into with "<b>Tom & Ann</b>", holds exactly that.
- Every field, when it is typed into with "Ærøskøbing 東京 🙂", holds exactly that.

After a press, the words are still on the screen, or they are there when one comes back. Words that a field hides, such as a password, are looked up in the field itself. A field to search is excused. What a search has hidden isn't pressed: there is no test for it. (A command that has made such a test is told that all is well, without anything being pressed.) A password or a key that has been saved, and isn't shown again, is not lost: saved means sent off, or kept in the browser.

- While words have been typed into a field, every button, when it is pressed, keeps the words.

A field that is there to search or to send something is excused from the next sentence. That is: a search or password field, or one beside a button such as Send, Search, Add or Log in. So is one whose words are only kept with a button to save them: the button of its form, or one such as Save or Apply in the same part of the page. One that keeps its words by itself has to do so while the cursor is still in it.

- Every field, when it is typed into with "Blue heron by the pond" before the page is loaded again, still holds that.

## For other packs and pages

A project can also say that something is never done, as an item of a list: `Never: the button "Delete everything", when it is pressed.` Without the action, nothing is done with it. A name that ends with `…` stands for every name that begins like that.

Situations: `words have been typed into a field`, `the network is gone`, `the page was loaded again`.

If a sentence is wrong for one thing in one project, the project takes it away, for example: `Not so: While words have been typed into a field, the button "Empty the list", when it is pressed, keeps the words.` Written like this in one of the project's pages, as an item of a list.

## Faults

For trying the sentences, `start` can plant one of these in the page: a button without a name, a tiny button, a covered button, a dead button, a button for the mouse only, an error nobody catches, a page too wide, a field named by its example only, a field that changes words, a button that loses words, a field that forgets. The app's files are not touched.

## Stories

What only one app does is told as a story, an item of a list in one of the project's pages: what somebody does, step by step, and what they see then. For example, for a list of notes with boxes to tick, where Enter begins the next box:

    Story: press "List"; type "Milk" into "Note"; press the key "Enter"; type "Eggs" into "Note". Then "☐ Milk" can be seen; "☐ Eggs" can be seen.

A NAME is what a button or a field is called, as above, also one that is hidden behind scrolling. One that ends with `…` stands for the one thing whose name begins like that. When there is no button or field of that name, it is the one text on the screen that says exactly this. When there are several, or none after 10 seconds, the step can't be done, and it says which names there are. What the next step or a sight finds is waited for until the screen is quiet.

The steps:

    press "NAME"                     press "NAME" twice          (a double click, or two taps)
    type "WORDS" into "NAME"         behind what is there, key by key; over what `choose` has just marked
    empty "NAME"
    choose "WORDS" in "NAME"         marks these words; in a list to choose from, takes that entry
    choose all in "NAME"
    press the key "KEY"              the names a browser gives keys: Enter, Escape, ArrowDown. Ctrl+Z is
                                     Cmd+Z on a Mac
    paste "WORDS"                    where the focus is
    wait "SECONDS" seconds           at most 30, and only for what comes with time
    load the page again
    close the page and open it again          at once, without waiting for the app
    open "/PATH"
    make the window "WIDTH" by "HEIGHT"
    take the network away            give the network back
    something else writes "WORDS" into the file "FILE"
    something else deletes the file "FILE"
    something else renames the file "FILE" to "OTHER"

The files are in the app's empty folder for its data (`{data}`), and never outside of it.

The sights:

    "WORDS" can be seen              also what is written in a field, not what is hidden
    "WORDS" can't be seen            "WORDS" can be seen once
    "WORDS" stands above "OTHER"     by where they are on the screen
    "NAME" is there                  "NAME" isn't there
    "NAME" holds "WORDS"             all that is in it     "NAME" holds "WORDS" among others
    "NAME" is empty
    "NAME" is ticked                 "NAME" isn't ticked
    "NAME" can't be pressed          it is there and switched off
    "NAME" has the focus
    the file "FILE" holds "WORDS"    the file "FILE" holds "WORDS" among others
    there is a file "FILE"           there is no file "FILE"        a * in FILE stands for any letters
    a file "NAME" was downloaded     a file "NAME" was downloaded that holds "WORDS"
    the app's title is "WORDS"

Any space and any new row count as one space, except in a file and in `holds`. What denies something, and `can be seen once`, has to be so twice, a second apart.
