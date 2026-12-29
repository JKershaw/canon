# How the window is used

For whoever builds the window or serves it. All of this is firm.

- It is a folder of plain files with an `index.html`, which any server can serve at any address.
- It knows the project only through [Asking and doing](../service.md), over the network, with the secret word that stands behind the `#` in its address. It keeps the word for as long as the tab is open, and takes it out of the address.
- Opened without the word, it says in one sentence that this address alone doesn't open Canon, and what to type: `canon`.
- The [picture](../picture.md) lies beside it in `picture/` and the [workbench](../workbench.md) in `workbench/`. It uses them as they are. They aren't in its own folder, because the server puts them there.
- Beside `project.json` it is [a copy to show](copy.md).
- A page, a note or an answer is shown as text. Nothing in it can run.
- **In a browser that runs the app itself**, such as Harbour OS, an address of this computer is reached at the window's own address with the other number in place of its own. That number stands between two dashes, as in `x--4000--y.example`, or at the start and before two dashes, as in `4000--y.example`. This is so for another project and for what was built. There the window is part of another page. So the app sends neither `Cross-Origin-Resource-Policy: same-origin` nor `X-Frame-Options` nor `frame-ancestors`, which would leave it blank.
- An answer that isn't from the app counts as none. The window goes on trying, and only after 5 seconds without an answer does it say quietly, where it says how things stand, that Canon isn't answering.
