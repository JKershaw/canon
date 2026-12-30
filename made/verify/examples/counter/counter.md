# Counter

A command that keeps counts.

- Every count, when it is added to "3", grows by "3".
- Every count, when it is reset, shows "0".
- While the file is damaged, the count "apples", when it is added to "3", is refused with a reason.
- Whatever is done, the saved file can still be read.

- Not so: While the file is damaged, every count, when it is added to "3", the saved file can still be read.
- Not so: While the file is damaged, every count, when it is reset, the saved file can still be read.
