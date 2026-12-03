---
"@stepperize/core": patch
---

A step that a changed answer skips is no longer complete. Going back and giving an answer that sends the flow another way used to leave the steps of the old way complete, so `onFinish` submitted them and a `linear` flow still let people jump to them. Now, when `next()` accepts the answer, the steps the flow no longer leads through become `pending` and leave `output`, but keep their data: changing the answer back leads to them again, filled in. The flow finds its way by following `next` from the first step on each step's output; a branching step without output yet (restored from a snapshot) leaves the steps after it as they are until the flow finishes.
