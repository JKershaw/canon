# Packs in the app

Shows which [packs](../../packs.md) a project uses, finds others that fit, and keeps them all up to date.

- **The shelf** is every pack that this person has: Canon's own, which come with the app, those in the project's `canon/packs/`, and those taken from other places. Of two with the same name, the project's own counts.
- **A builder gets the whole shelf.** What the pages name, it follows. Where they name nothing, it takes what fits, also the packs that those lead to, and says which. If the first page says "Made only with", it gets only those.
- **After a build** the app shows which packs were used, and which of them the builder chose by itself.
- When a builder chose some that weren't there before, that is one question about all of them [to decide](../work/decide.md): "It was made with Storage and Calm page. Keep it like that?" Yes puts their names on the page and copies into `canon/packs/`, and from then on every builder uses them.
- A pack that somebody doesn't want is put on the page under "Made without".
- **A pack's own page** shows what it leads to, and which pages use it, here and in the other projects on the list. Before somebody changes it, the app says how many parts would then have to be built again.
- **A pack that can try things** has a `pack.mjs` beside its page. The app says so on the pack's own page, and uses it for the [tests from the pages](../work/verifying.md).
- **From elsewhere:** a page in another project can be taken as a pack, from a folder or from the address of a repository, with those that it leads to. The app shows it before it is used for the first time, because a pack tells an AI what to do on this computer.
- It is copied into `canon/packs/` when somebody keeps it for a part, and `canon.json` then remembers where it came from.
- **When the original has changed**, or Canon's own has with a new version of the app, the app says so and shows what is different. Taking it over is one press. If the original can't be reached any more, the app says that, and what is here stays.
- It never takes a new version over by itself, and doesn't touch what somebody has changed here.
