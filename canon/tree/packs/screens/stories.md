# Stories

What somebody does in a browser, step by step, and what they see then. With these words, a line such as "Enter begins the next box" can be tried as it stands: `Story: press "List"; type "Milk" into "Note"; press the key "Enter"; type "Eggs" into "Note". Then "☐ Milk" can be seen; "☐ Eggs" can be seen.`

NAME is found as [Screens](../screens.md#finding-things) says, among everything that is there at that moment, also what is hidden behind scrolling. One that ends with `…` stands for the one thing whose name begins like that. When there is no button or field of that name, it is the one text on the screen that says exactly this. When there are several, or none after 10 seconds, the step can't be done, and it says which names there are.

## Steps

- `press "NAME"`, and `press "NAME" twice`
- `type "WORDS" into "NAME"` puts them behind what is there, letter by letter, as a keyboard does.
- `empty "NAME"`
- `choose "WORDS" in "NAME"` marks these words, and `choose all in "NAME"` everything. For a list to choose from, it takes that entry.
- `press the key "KEY"`: with the names that a browser gives keys, and `Ctrl+Z` for several at once. `Ctrl` is `Cmd` on a Mac, as in the app itself.
- `paste "WORDS"` where the focus is
- `wait "SECONDS" seconds`, at most 30. For something that only comes with time. Nobody needs it to let the app finish, because each step waits until the screen is quiet.
- `load the page again`
- `close the page and open it again`, without waiting for anything
- `open "/PATH"`
- `make the window "WIDTH" by "HEIGHT"`
- `take the network away` and `give the network back`
- `something else writes "WORDS" into the file "FILE"`, `something else deletes the file "FILE"` and `something else renames the file "FILE" to "OTHER"`, each in the app's empty folder for its data, and never outside of it

## Sights

- `"WORDS" can be seen`, `"WORDS" can't be seen` and `"WORDS" can be seen once`. What is written in a field counts as seen, and what is hidden doesn't.
- `"WORDS" stands above "OTHER"`, by where they are on the screen
- `"NAME" is there` and `"NAME" isn't there`, for a button or a field
- `"NAME" holds "WORDS"`, which is all that is in it, `"NAME" holds "WORDS" among others`, and `"NAME" is empty`
- `"NAME" is ticked` and `"NAME" isn't ticked`
- `"NAME" can't be pressed`, when it is there and switched off
- `"NAME" has the focus`
- `the file "FILE" holds "WORDS"`, `the file "FILE" holds "WORDS" among others`, `there is a file "FILE"` and `there is no file "FILE"`, in the folder for its data. A `*` in FILE stands for any letters.
- `a file "NAME" was downloaded`, and `a file "NAME" was downloaded that holds "WORDS"`. Nothing is kept of it afterwards.
- `the app's title is "WORDS"`

A sight that denies something, and `can be seen once`, is `still`. In WORDS and in what is there, any space and any new row count as one space, except in a file and in `holds`.

What was seen instead is said so that somebody can go on from it: for words that aren't there, the words on the screen that come nearest, and for a file, what it holds.
