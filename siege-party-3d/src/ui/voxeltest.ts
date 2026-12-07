/**
 * The voxel test panel: a frame-rate readout and buttons that hurt or break the whole town at once,
 * to see what a lot of crumbling does to the speed. It changes the game being played, so it is for
 * trying things out only (the "voxel-test" branch), not for the real game.
 */
import { BUILDINGS, COLS, ROWS } from "../game/content";
import { maxHp, type Sim } from "../game/sim";

type Stats = { tris: number; calls: number; bits: number };

export function installVoxelTest(sim: Sim) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:6px;top:124px;z-index:50;width:176px;padding:6px;border-radius:8px;background:rgba(20,24,30,.82);color:#e8ecf0;font:11px/1.35 system-ui,sans-serif;display:none";
  box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><b>Voxel test</b><span id="vt-fold" style="cursor:pointer;padding:0 4px">–</span></div><div id="vt-body"><div id="vt-fps" style="margin:4px 0;font-variant-numeric:tabular-nums"></div></div>`;
  document.body.appendChild(box);
  const body = box.querySelector("#vt-body") as HTMLElement;
  const fps = box.querySelector("#vt-fps") as HTMLElement;
  (box.querySelector("#vt-fold") as HTMLElement).onclick = () => {
    body.style.display = body.style.display === "none" ? "" : "none";
  };
  const button = (label: string, run: () => string | void) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.style.cssText = "display:block;width:100%;margin:3px 0;padding:6px;border:0;border-radius:6px;background:#3b4a5c;color:#fff;font:inherit;cursor:pointer";
    b.onclick = (e) => {
      e.stopPropagation();
      const said = run();
      if (said) note.textContent = said;
    };
    body.appendChild(b);
  };
  const note = document.createElement("div");
  note.style.cssText = "margin-top:4px;opacity:.8";

  const mine = () => sim.buildings.filter((b) => !BUILDINGS[b.kind].bridge && b.kind !== "farm");
  const hurtTo = (f: number) => {
    let n = 0;
    for (const b of mine()) if (b.progress >= 1) { b.hp = Math.max(1, Math.round(maxHp(sim, b.owner, b.kind) * f)); n++; }
    return `${n} buildings at ${Math.round(f * 100)}%`;
  };
  const w = window as unknown as { __voxSmooth?: boolean };
  button("Switch smooth / voxel models", () => {
    w.__voxSmooth = !w.__voxSmooth;
    return w.__voxSmooth ? "smooth models (the old look)" : "voxel models";
  });
  button("Hurt all to 50%", () => hurtTo(0.5));
  button("Crumble all to 10%", () => hurtTo(0.1));
  button("Break everything", () => {
    // every building but the Halls goes, every resource is used up
    const before = sim.buildings.length;
    sim.buildings = sim.buildings.filter((b) => b.kind === "town" || BUILDINGS[b.kind].bridge || b.kind === "farm");
    let nodes = 0;
    for (const n of sim.nodes) if (!n.farm && !n.sea && !n.meat && n.amount > 0) { n.amount = 0; nodes++; }
    return `${before - sim.buildings.length} buildings, ${nodes} resources broken`;
  });
  button("Mend all", () => {
    let n = 0;
    for (const b of sim.buildings) if (b.progress >= 1) { b.hp = maxHp(sim, b.owner, b.kind); n++; }
    return `${n} buildings mended`;
  });
  button("+120 wall pieces", () => {
    const owner = sim.lead[0] ?? 0;
    const T = sim.buildings.find((b) => b.kind === "town" && b.owner === owner);
    if (!T) return "no Hall";
    const taken = new Set(sim.buildings.map((b) => b.ty * COLS + b.tx));
    let added = 0;
    for (const d of [6, 8, 10, 12]) {
      for (let k = -d; k <= d; k++) {
        for (const [x, y] of [[T.tx + 1 + k, T.ty + 1 - d], [T.tx + 1 + k, T.ty + 1 + d], [T.tx + 1 - d, T.ty + 1 + k], [T.tx + 1 + d, T.ty + 1 + k]] as const) {
          if (x < 1 || y < 1 || x >= COLS - 1 || y >= ROWS - 1 || taken.has(y * COLS + x) || added >= 120) continue;
          taken.add(y * COLS + x);
          const kind = (x + y) % 5 === 0 ? "palisade" : "wall";
          sim.buildings.push({ id: sim.nextId++, owner, kind, tx: x, ty: y, hp: maxHp(sim, owner, kind), progress: 1, queue: [], cd: 0, seen: 0xffff, work: 0, research: null } as never);
          added++;
        }
      }
    }
    sim.mapVer++;
    return `${added} wall pieces added`;
  });
  body.appendChild(note);

  // the frame rate over the last half second, and the load
  let frames = 0, t0 = performance.now();
  const tick = () => {
    frames++;
    const now = performance.now();
    if (now - t0 >= 500) {
      const st = (window as unknown as { __voxStats?: Stats }).__voxStats;
      fps.textContent = `${Math.round((frames * 1000) / (now - t0))} fps` + (st ? ` · ${Math.round(st.tris / 1000)}k tris · ${st.calls} calls · ${st.bits} cubes flying` : "");
      frames = 0;
      t0 = now;
      box.style.display = sim.phase === "play" || sim.phase === "pause" ? "" : "none";
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
