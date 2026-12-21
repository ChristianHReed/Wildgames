# Triangle budgets and facet counts for this engine

Measured from what ships (`npm run asset -- <scene> list`, 2026-12-21). A model over its row's budget needs a reason.

| Thing | Ships at | Budget | Notes |
| --- | ---: | ---: | --- |
| Bench, fence segment, simple stool | 36–48 | 100 | boxes only |
| Street lamp, small fitting | 180 | 300 | lamp glass in `LAMP` colour |
| Crate, chest, small prop | 236 | 400 | carryable boxes live in game/props.ts |
| Jar, pot, bucket | 392 | 500 | lathe, 8 segments |
| Barrel | 740 | 800 | 12 staves, hoops are parts |
| Well, olive press, cart | 250–400 | 900 | |
| Bush | 308 | 400 | |
| Tree (olive, pine, cypress) | 860–1,300 | 1,500 | leaves in a sway colour |
| Birch (hero tree) | 1,500–4,000 | 4,000 | |
| Rowing boat, fishing boat | 2,550 | 3,000 | strakes, ribs, thwarts |
| Pier, jetty | 990–1,320 | 1,500 | |
| Windmill | 8,650 | 10,000 | |
| House (built: framing, stone courses, tiles) | 23,500 | 25,000 | most triangles are `hid` until broken |
| Church | 54,000 | 55,000 | |
| Player character (all parts) | ~6,500 | 8,000 | farm/character.ts, smooth-simplified |

On a phone the island is limited by its pixels, not its triangles (PERFORMANCE.md, "Phones"). A model's triangle count matters most for build time and for breaking, so keep within budget, but a few hundred extra triangles do not cost frame rate.

## Facet counts

| Feature | Sides / segments |
| --- | ---: |
| rivet, rope, peg, small ring | 6 |
| post, haft, handle, bucket, pot | 8 |
| well, dome, barrel, column | 10–12 |
| hero wheel, tower, fountain basin | 12–16 |
| curved hull or roof: strips across | 4–8 |

## Palettes in the code

Farm `C` (farm/farm-scene.ts) · island Mediterranean kit (island/med-kit.ts: plaster, stone courses, terracotta) · chain props `PR` (island/chain/props.ts) · game props `PK` (game/props.ts) · cozy grading in farm/style.ts. Reuse these colours before adding new ones.
