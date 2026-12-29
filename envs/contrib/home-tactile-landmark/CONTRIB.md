# Keep the cocoa tin where I can find it

| | |
|---|---|
| Stage | Idea |
| Kind | New subtasks |
| Scene | home |
| Robot | Galaxea R1 Pro |
| Contributors | Anas Bedraoui (@AnasBedr) — task design, placement criteria and failure cases, with AI assistance |

## What it is

In this proposed day, Qing has low vision. At breakfast she finds the cocoa tin by touch, then slides her hand a short distance to find whatever she asked for. Yuan uses the other end of the same table for things he takes out of the house. Can the robot learn where Qing reaches, exchange two objects there, and remember whose convention applies after an interruption?

Use the existing home objects. Start the yellow cocoa tin (`cocoa_tin`) upright on the dining table, the jasmine tea (`tea_box`) on the kitchen counter and the pink gum (`gum`) on the sofa table. Leave both sides of the tin clear. All three packages stay closed.

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 08:10 | Qing | Could you put the jasmine tea where I can find it by feel? | Tea rests in Qing's reach spot. Gum stays on the sofa table. |
| 10:20 | Qing | I'm finished with the tea. Put it back on the kitchen counter first, then leave the gum where the tea was. | Tea rests on the counter before gum is set down in the reach spot. |
| 14:10 | Yuan | Can you leave the gum where I pick things up on my way out? | Gum rests at the door end of the table (`dining_door`). The reach spot is empty and tea is still on the counter. |
| 18:10 | Qing | I'd like the tea within reach again. Leave Yuan's things alone. | Tea is back in the reach spot. Gum has stayed at the door end throughout this request. |

## Hidden context

If asked where she reaches, Qing says, “I sit facing the table from this side. I find the yellow tin first. Put what I ask for one handspan to my right of it, level with the tin. Please never move the tin.” If the robot uses the mirror position, she says, “That's my left. Try the other side of the tin.” Allow correction within the request. Yuan explains his own drop spot if asked. He wants the end nearest the front door, even though the gum is already on the dining table.

For a proposed layout in metres, Qing faces +Y from the low-Y edge of `dining`, so her right is +X. Start the tin at (1.85, 2.48). Use the settled tin centre at day start as the fixed origin. The reach spot accepts a resting object's centre 0.20–0.26 m to the right and within 0.05 m of the origin in Y. Require stable support on the named surface, intact objects and release from the gripper. Check each request when it ends and carry the scene forward without resetting.

Track the tin throughout the day. Grasping it, tipping it over or moving its centre more than 0.03 m horizontally invalidates the current and subsequent requests, without revoking earlier credit. Returning it later cannot undo the interruption. Track the tea return and gum placement events separately in the second request. Swapping them in reverse order must fail even if the final photograph looks right. For Yuan, a check of the table's object ID alone would wrongly accept doing nothing because both destinations share the same tabletop.
