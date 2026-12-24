/** What an inn or a kitchen serves at the table, eaten there and then: not for the bag. */
import type { PlaceCtx, Row } from "../game/places";
export type Dish = { icon: string; name: string; fills: number; cost: number };
export const served = (c: PlaceCtx, menu: readonly Dish[]): Row[] => menu.map((d): Row => ({ icon: d.icon, name: d.name, sub: `Eat it here: fills you by ${d.fills}, with a mug of small beer`, btn: `Order ${d.cost}`, ok: c.hunger < 98 && c.coins() >= d.cost, go: () => { if (c.pay(d.cost)) { c.feed(d.fills); c.drink?.(30); c.say(`${d.icon} That hit the spot`, 1.8); } } }));
