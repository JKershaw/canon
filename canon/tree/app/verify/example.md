# An example

This is only to show the form, and is about no real project. A small library lends its things. This is its pack about lending, in `pack.md`:

> - Every item has a place of its own.
> - Every item, when it is borrowed, is no longer on the shelf.
> - While the lights have gone out, every item, when it is borrowed, is written down.
> - Whatever is done, nothing is on two shelves.

And part of its `pack.mjs`:

    export const kinds = { item: { find: at => at.shelf.map(name => ({ name })) } }
    export const actions = { 'is borrowed': { of: 'item', do: (at, item) => at.lend(item.name) } }
    export const promises = {
      'is no longer on the shelf': { of: 'item', looks: true, kept: (at, item) => !at.shelf.includes(item.name) || `${item.name} is still there` },
    }

The library's own page says:

> - The big dictionary is never lent.

Written in the form, that is `Not so: The item "Big dictionary", when it is borrowed, is no longer on the shelf.`

With an atlas and the big dictionary, the list then has, among others:

    At here, the item "Atlas", when it is borrowed, is no longer on the shelf.
    At here, the item "Atlas", while the lights have gone out, when it is borrowed, is written down.

It has no such test for the big dictionary.
