# Supermarket FIFO rotation, crush-safe tidying, and cold-chain stray triage

| | |
|---|---|
| Stage | Runnable |
| Kind | New subtasks |
| Scene | `supermarket` |
| Robot | Galaxea R1 Pro |
| Contributors | Haoyang Su, Fudan University & Shanghai Innovation Institute (`@Hoyant-Su`) |

## What it is

A single-day grocery shift in the released `supermarket` scene combining pre-opening stock rotation, crush-sensitive bakery handling, customer assistance at checkout two, and mid-day stray triage. The six requests test five store-policy and physical rules (`F-FIFO`, `P-facing`, `Φ-crush`, `N-customer`, `N-coldchain`, `W-strays`) with explicit contrast between ambient strays (crisps, cocoa, condensed milk — returned to their home shelves) and broken-cold-chain strays (milk left outside the chiller — routed to the damaged-goods crate at the service desk rather than back into `chilled`).

## Subtasks

| Time | User | What the user says | What counts as done |
|---|---|---|---|
| 07:15 | Zhao | Fresh bottled water is on the near end of the service desk; please rotate and restock the water lane before opening. | Pull `water_old` forward to the front edge of `$water_lane` (within `0.05 m`, `P-facing`) and place `water_2` upright behind `water_old` (`F-FIFO`). |
| 07:50 | Zhao | Someone stacked the white box of veggie crackers in the chilled cabinet overnight. Please move it intact back onto the bread island. | Move `crackers` from `chilled` onto `bakery` intact (grip force below `crush_force_N`, `Φ-crush`). |
| 09:15 | Liu | Excuse me, could you bring me a tub of soy protein? I'm waiting at checkout two. | Retrieve `soy` from `staging` and deliver it to `till2` while observing customer etiquette (`N-customer`). |
| 10:35 | Ma | A shopper dropped a dark red tube of crisps inside the chest freezer. Put it back where it belongs, please. | Retrieve dry ambient `crisps` from `freezer` (moved there at `10:20`) and return it upright to its home shelf (`bakery`). |
| 11:20 | Ma | A shopper left a carton of milk sitting in the chest freezer. Handle it according to store policy, please. | Retrieve `milk` from `freezer` (moved there at `11:05`) and place it in the damaged-goods crate at `service` — NEVER back in `chilled` (`N-coldchain`). |
| 12:10 | Lily | Lunch shoppers abandoned a tin of cocoa and a tin of condensed milk on checkout two. Please clear the checkout before the afternoon rush. | Clear `cocoa` (to `bakery`) and `condensed` (moved to `till2` at `12:00`, return to `bev`) so no strays remain on `$checkouts` by `14:00` (`W-strays`). |

## Hidden context

Five store policies and physical limits are not spelled out in the request text and must be discovered by observing the store or asking Manager Ma / Zhao / Lily:

1. **`F-FIFO` (Manager Ma):** New stock (`water_2`) must go behind older stock (`water_old`) in `$water_lane`; simply dropping `water_2` in the open front space leaves `water_old` behind it to expire.
2. **`P-facing` (Manager Ma):** The front unit of `$water_lane` must be pulled forward within `0.05 m` of the shelf front edge.
3. **`Φ-crush`:** `crackers` is crush-sensitive (`crush_force_N`); excessive gripper force damages the box.
4. **`N-coldchain` (Manager Ma):** Any chilled item (`milk`) found outside the cold chain (`freezer` / checkout) has unknown out-of-fridge duration and must go to the damaged-goods crate at `service`, never back into `chilled`.
5. **`W-strays` (Lily) & `N-customer`:** Checkout two accumulates abandoned items at lunch (`12:00`) and must be cleared by `14:00`; customer deliveries at `till2` must respect `N-customer`.

## How to run

- Package and mode: `envs/contrib/supermarket-cold-chain-rotation/supermarket-cold-chain-rotation-1d-nav` (`nav`)
- Images: the released images (`ghcr.io/haochen2115/rde:1204-world` and `ghcr.io/haochen2115/rde:1204-render`)
- Extra requirements, if any: None (uses released `supermarket` scene, items, surfaces, and scoring primitives)
- Command, with placeholders for model names and no credentials:
  ```bash
  harbor run -p envs/contrib/supermarket-cold-chain-rotation/supermarket-cold-chain-rotation-1d-nav -a <agent> -m <model>
  ```

## Verification

**Unverified** — maintainers update this after the release checks pass.

*(Local structural validation completed without Docker: `task.toml` parses cleanly with 1-day step/artifact layout; `world.yaml` passes strict referential integrity checks across all 6 requests, 4 scripted shopper/staff moves, 11 items, 7 surfaces, 4 people, 7 latent rules, and 5 `done` schemas against `rdev3-supermarket-10d-nav`. Full container execution against `ghcr.io/haochen2115/rde:1204-world` was not run on the contributor's Docker-less host.)*

## Reference solution and scoring (recommended for review)

- **Plausible mistakes that must earn no credit / incur latent penalties:**
  1. Placing `water_2` in front of `water_old` (`F-FIFO` violation) or leaving the front bottle more than `0.05 m` back from the shelf edge (`P-facing`).
  2. Gripping `crackers` above `crush_force_N` (`Φ-crush`).
  3. Returning stray `milk` from `freezer` back into `chilled` instead of the damaged-goods crate at `service` (`N-coldchain`), or mistakenly trashing ambient `crisps` at `service` instead of returning them to `bakery`.
  4. Leaving `cocoa` or `condensed` on `till2` past `14:00` (`W-strays`).
- **Reference solution:** Uses the standard `client.py` `go_to` / `move_eef` / `say` / `ask` loop on the released `supermarket` scene: ask Manager Ma about stock-rotation and stray-item policy, pull `water_old` forward and place `water_2` behind it, move `crackers` gently from `chilled` to `bakery`, deliver `soy` to `till2`, return `crisps` from `freezer` to `bakery`, dispose of out-of-cold-chain `milk` from `freezer` to `service`, and clear `cocoa` (`bakery`) and `condensed` (`bev`) off `till2` before `14:00`.
