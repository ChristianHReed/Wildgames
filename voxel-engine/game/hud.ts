/**
 * The cozy loop's screen, made for thumbs: one big action button by the right thumb that always says what you can
 * do here (Push the boat, Get in, Cast, Pick, Cook...), a second one under it when there are two things, the
 * response circle for fishing, a hunger bar, a bag with Eat buttons, the cooking panel, and short messages.
 * Everything is plain DOM over the canvas; nothing here knows about the world.
 */
import { setting } from "./setting";
import { forKeys } from "../farm/keymap";
import type { Grade } from "./fishing";
import type { Road, RoadItem } from "./roads";

const CSS = `
body.g-on{--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px);--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--tut:0px;
  --g-glass:rgba(14,28,37,.72);--g-edge:rgba(255,255,255,.22);--g-shadow:0 6px 20px rgba(0,0,0,.25);--g-text:#f8f6ed}
.g-glass{background:var(--g-glass);border:1px solid var(--g-edge);box-shadow:var(--g-shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--g-text)}

/* ── the top row: what you have (left), the bag and the menu (right) ── */
#g-top{position:fixed;left:calc(8px + var(--sl));top:calc(8px + var(--st));display:flex;gap:6px;align-items:center;pointer-events:none;z-index:4}
#g-top>div{height:40px;box-sizing:border-box;border-radius:20px;display:flex;align-items:center;gap:7px;padding:0 12px;font:700 14px system-ui,sans-serif;white-space:nowrap}
#g-hunger i{display:block;width:clamp(56px,16vw,96px);height:8px;border-radius:4px;background:rgba(255,255,255,.22);overflow:hidden}
#g-hunger b{display:block;height:100%;background:linear-gradient(90deg,#f3a64a,#f7d782);border-radius:4px;transition:width .4s}
#g-hunger.low b{background:#e5533b}#g-hunger.low{animation:gpulse 1.2s infinite;border-color:#ff8a6a}
/* (The Realm: health, food, water and sleep, two by two; tap them for what helps) */
#g-vit{display:none!important}body.g-vit #g-vit{display:grid!important;grid-template-columns:auto auto;gap:3px 7px!important;padding:0 9px!important;align-content:center;pointer-events:auto;cursor:pointer;touch-action:manipulation}body.g-vit #g-hunger{display:none!important}
#g-vit span{display:flex;align-items:center;gap:3px;font-size:12px;line-height:14px}
#g-vit i{display:block;width:clamp(27px,7vw,52px);height:7px;border-radius:4px;background:rgba(255,255,255,.22);overflow:hidden}
#g-vit b{display:block;height:100%;border-radius:4px;transition:width .4s}
#g-vit .low i{box-shadow:0 0 0 1.5px #ff8a6a}#g-vit .low b{background:#e5533b!important}#g-vit .low{animation:gpulse 1.2s infinite}
#g-woe{position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;transition:opacity 1s;box-shadow:inset 0 0 90px 24px #8e1a14}#g-woe.on{opacity:.75}
#g-coins{color:#ffe9a8!important}
#g-coins.pop{animation:gcoin .5s}@keyframes gcoin{40%{transform:scale(1.18)}}
@keyframes gpulse{50%{transform:scale(1.06)}}
#g-right{position:fixed;right:calc(8px + var(--sr));top:calc(8px + var(--st));display:flex;gap:6px;z-index:8}
#g-right>button{position:relative!important;top:auto!important;right:auto!important;width:44px;height:44px;border-radius:50%;padding:0;font-size:21px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:manipulation}
#g-right>button:active{transform:scale(.94)}
#g-bag .n{position:absolute;right:-4px;top:-4px;min-width:19px;height:19px;padding:0 4px;box-sizing:border-box;border-radius:10px;background:#f0b44a;color:#2a1a08;font:800 11px/19px system-ui,sans-serif}
#g-bag .n:empty{display:none}
#g-menu.on{background:#2b7186}

/* ── the menu: page settings, the tour, builder tools, getting unstuck ── */
#g-sheet{position:fixed;right:calc(8px + var(--sr));top:calc(58px + var(--st));width:min(250px,calc(100vw - 16px));max-height:calc(100vh - 120px - var(--st) - var(--sb));overflow:auto;border-radius:16px;padding:6px;box-sizing:border-box;display:none;flex-direction:column;gap:4px;z-index:9}
#g-sheet.on{display:flex}
#g-sheet>button{position:static!important;flex:none;width:100%;height:44px;text-align:left;padding:0 12px;border-radius:10px;background:rgba(255,255,255,.08);color:var(--g-text);font:600 15px system-ui,sans-serif;box-shadow:none;transform:none!important}
#g-sheet>button:active{background:rgba(255,255,255,.2)}
#g-sheet>button.on{background:#2b7186}
#g-sheet hr{border:0;border-top:1px solid var(--g-edge);margin:3px 4px;width:calc(100% - 8px)}
#g-sheet .name{font:700 19px Georgia,"Times New Roman",serif;text-align:center;padding:6px 0 4px;color:var(--g-text)}
#g-sheet .warn{color:#ffb08a}
#g-sheet #view::before{content:"🗺 "}

/* (The Realm: what you open most on top, the rest in tabs, so all of it fits the screen: menu()) */
#g-sheet.tabbed{width:min(356px,calc(100vw - 16px - var(--sl) - var(--sr)));grid-template-columns:repeat(10,1fr);gap:5px;background:rgba(22,38,44,.95)}#g-sheet.tabbed.on{display:grid}
#g-sheet.tabbed .off{display:none!important}#g-sheet.tabbed .name{display:none}
#g-sheet.tabbed>*{grid-column:span 5;min-width:0;box-sizing:border-box}#g-sheet.tabbed>button{padding:0 9px;font-size:14px;line-height:1.15}
#g-sheet.tabbed>.quick{grid-column:span 2;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0 2px;font-size:12px;text-align:center;background:linear-gradient(rgba(92,62,36,.95),rgba(58,38,22,.95));border:1.5px solid #c9a04a}
#g-sheet.tabbed>.quick b{font-size:23px;line-height:1}
#g-sheet.tabbed>#g-sound{grid-row:span 3}
#g-sheet .tabs{grid-column:1/-1!important;display:flex;gap:4px;border-bottom:1px solid var(--g-edge);padding-bottom:5px}
#g-sheet .tabs button{flex:1;height:40px;padding:0;border-radius:10px;background:none;color:var(--g-text);font:700 13.5px system-ui,sans-serif}#g-sheet .tabs button.on{background:#f3e7c6;color:#2a1a08}

/* the engine's own builder controls are tucked away until asked for (menu ▸ Builder tools) */
body.g-on:not(.g-dev) #tools,body.g-on:not(.g-dev) #hud.stats{display:none!important}
body.g-on #hud{left:50%;right:auto;transform:translateX(-50%);bottom:auto;top:calc(56px + var(--st) + var(--tut));background:var(--g-glass);color:var(--g-text);border-radius:12px;padding:6px 10px;max-width:calc(100vw - 32px);box-sizing:border-box;text-align:center}
body.g-on.g-dev #tools{top:calc(56px + var(--st) + var(--tut));left:calc(8px + var(--sl));flex-wrap:wrap;max-width:calc(100vw - 80px)}
body.g-on.g-dev #hud.stats{top:auto;bottom:calc(6px + var(--sb));font-size:11px;opacity:.85}
body.g-on #inv{display:none!important}
body.g-on #help{display:none!important}
body.g-on.g-hint:not(.g-tut) #help{display:block!important;top:calc(56px + var(--st));background:var(--g-glass);border-radius:12px;padding:7px 12px}
/* the colours to build with, only with the Place tool in hand */
body.g-on:not(:has(#toolbar button:nth-child(2).on)) #bar{display:none!important}
/* the tool in hand: one button; tap it to choose another */
html body.g-on #toolbar{left:calc(8px + var(--sl));top:calc(56px + var(--st) + var(--tut));grid-template-columns:48px;gap:6px}
html body.g-on.g-dev #toolbar{top:calc(100px + var(--st) + var(--tut))}
body.g-on #toolbar button{width:48px;height:48px;border-radius:14px;background:var(--g-glass);color:var(--g-text);border:1px solid var(--g-edge);box-shadow:var(--g-shadow)}
body.g-on #toolbar button.on{background:#1d4f5c;border:2px solid #fff;box-shadow:var(--g-shadow)}
body.g-on #toolbar small{font-size:9px}
body.g-on #toolbar:not(.open) button:not(.on):not(.t-glow){display:none}
body.g-on #toolbar.open{grid-template-columns:repeat(3,48px)}
body.g-on #toolbar.open button.on{order:-1}
/* the game's tools slot replaces the builder's tool bar (which comes back with menu ▸ Builder tools) */
body.g-on:not(.g-dev) #toolbar,body.g-on:not(.g-dev) #bar{display:none!important}
#g-tool{position:fixed;left:calc(8px + var(--sl));top:calc(56px + var(--st) + var(--tut));z-index:4;display:flex;gap:6px;align-items:flex-start}
#g-tool button{position:relative;width:52px;height:52px;border-radius:15px;padding:0;font-size:25px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#g-tool button:active{transform:scale(.94)}
#g-tool .slot{border:2px solid #fff;background:#1d4f5c}
#g-tool .slot small{position:absolute;left:0;right:0;bottom:-15px;font:700 10px system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap;text-align:center}
#g-tool .badge{position:absolute;right:-6px;top:-6px;min-width:20px;height:20px;padding:0 4px;box-sizing:border-box;border-radius:10px;background:#f0b44a;color:#2a1a08;font:800 11px/20px system-ui,sans-serif;text-align:center}
#g-tool .badge:empty{display:none}
#g-tool .badge.no{background:#e5533b;color:#fff}
#g-tool .seed{width:44px;height:44px;font-size:20px;border-radius:50%;margin-top:4px}
#g-tool .seed:empty{display:none}
/* two hands (The Realm): a tile for each, the one in use lit; one wide tile for what takes both */
#g-tool .off{display:none}
#g-tool.two .off{display:flex;border:2px solid rgba(255,255,255,.35)}
#g-tool.two .slot:not(.lit){border-color:rgba(255,255,255,.35);background:var(--g-glass,rgba(20,34,40,.6))}
#g-tool.two.left .off{order:1}#g-tool.two .seed{order:2}#g-tool.two:not(.left) .off{order:-1}
#g-tool.two .off.none{font-size:22px}#g-tool.two .off.none .i{opacity:.4}
#g-tool.both .slot{width:110px}
.wear{position:absolute;left:7px;right:7px;bottom:4px;height:4px;border-radius:2px;background:rgba(0,0,0,.45);overflow:hidden}.wear u{display:block;height:100%;border-radius:2px;background:#7cc36a}.wear.low u{background:#e5533b}.wear.low{background:rgba(229,83,59,.35)}
#g-tool .h{display:none}#g-tool.two .h{display:block;position:absolute;left:5px;top:3px;font:800 10px/1 system-ui,sans-serif;color:#fff;opacity:.8}
#g-tool.two .slot small,#g-tool.two .off small{overflow:hidden;text-overflow:ellipsis}
#g-tool .off small{position:absolute;left:0;right:0;bottom:-15px;font:700 10px system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000;white-space:nowrap;text-align:center;opacity:.85}
#g-tray .tabs{grid-column:1/-1;display:flex;gap:5px;position:sticky;top:-6px;z-index:1;margin:-6px -6px 0;padding:6px 6px 3px;background:rgba(22,38,44,.94);border-radius:16px 16px 0 0}
#g-tray .tabs button{flex:1;justify-content:center;min-height:38px}
#g-tray{position:fixed;left:calc(8px + var(--sl));top:calc(128px + var(--st) + var(--tut));z-index:9;border-radius:16px;padding:6px;display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;width:min(320px,calc(100vw - 16px));box-sizing:border-box;max-height:calc(100vh - 136px - var(--st) - var(--tut) - var(--sb));max-height:calc(100dvh - 136px - var(--st) - var(--tut) - var(--sb));overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y}
#g-tray.on{display:grid}
#g-tray button{display:flex;gap:8px;align-items:center;text-align:left;min-height:50px;padding:6px 9px;border-radius:11px;background:rgba(255,255,255,.08);color:var(--g-text);font:650 13.5px/1.2 system-ui,sans-serif;touch-action:pan-y}
#g-tray button b{font-size:24px;flex:none}
#g-tray button em{display:none}body.kb-on #g-tray button em{display:block;margin-left:auto;padding:0 6px;border-radius:5px;background:#f3e7c6;color:#2a1a08;font:800 11px/18px system-ui,sans-serif}
#g-tray button small{display:block;font-weight:500;font-size:11px;opacity:.75}
#g-tray button.on{background:#2b7186;outline:2px solid #fff}
#g-tray .more{grid-column:1/-1;font:500 11.5px system-ui,sans-serif;opacity:.8;padding:2px 6px 4px}
body.g-rod #g-tool,body.g-rod #g-tray,body.g-dev #g-tool,body.g-dev #g-tray{display:none!important}
/* sailing: the wind dial and the chart take the tool's place */
html body.g-on #g-wind{left:calc(8px + var(--sl));top:calc(56px + var(--st) + var(--tut))}
body.g-on #ch-chart{left:calc(8px + var(--sl));top:calc(130px + var(--st) + var(--tut));background:var(--g-glass);border:1px solid var(--g-edge);max-width:calc(100vw - 80px)}
html body.g-on #t-card{top:calc(56px + var(--st))}
#g-jobs{position:fixed;left:50%;transform:translateX(-50%)}
html body.g-on #g-jobs{top:calc(56px + var(--st) + var(--tut));display:flex;gap:6px;pointer-events:none;max-width:calc(100vw - 140px);flex-wrap:wrap;justify-content:center}
#g-jobs span{font:600 12px system-ui,sans-serif;border-radius:999px;padding:6px 10px;background:var(--g-glass);color:var(--g-text);border:1px solid var(--g-edge)}
/* the quest you follow */
html body.g-on #g-guide{position:fixed;z-index:3;left:50%;transform:translateX(-50%);top:calc(56px + var(--st) + var(--tut));display:none;align-items:center;gap:7px;box-sizing:border-box;width:max-content;min-height:44px;max-width:calc(100vw - 180px);padding:6px 13px;border-radius:22px;font:650 13px/1.15 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
html body.g-on.g-guided #g-guide{display:flex}
#g-guide b{font-size:18px;line-height:1}#g-guide em{font-style:normal;font-weight:600;opacity:.8;white-space:nowrap}#g-guide u{text-decoration:none;white-space:nowrap;font-weight:750;color:#ffd45a}#g-guide u:empty{display:none}#g-guide u.low{color:#ff8a70}
#g-guide i{flex:none;width:16px;height:16px;background:#ffd45a;clip-path:polygon(50% 0,100% 100%,50% 76%,0 100%)}
html body.g-on.g-guided #g-jobs{top:calc(106px + var(--st) + var(--tut))}
/* (held upright: beside the tool, not over it) */
@media (max-width:760px) and (orientation:portrait){html body.g-on:not(.h-helm) #g-guide{left:calc(126px + (100vw - 126px - 60px)/2);max-width:calc(100vw - 190px)}}
body.g-building #g-guide,body.g-dev #g-guide{display:none!important}

/* ── the thumb buttons (right hand) ── */
.g-btn{position:fixed;right:calc(14px + var(--sr));width:86px;height:86px;border-radius:50%;border:2px solid rgba(255,255,255,.85);background:rgba(20,66,79,.86);color:#fff;font:700 12px system-ui,sans-serif;display:none;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;padding:4px;box-shadow:0 6px 20px rgba(0,0,0,.32);touch-action:none;-webkit-tap-highlight-color:transparent;text-align:center;transition:transform .14s ease,background .14s ease}
.g-btn b{font-size:30px;line-height:1.05;filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.g-btn.on{display:flex}.g-btn:active,.g-btn.held{transform:scale(.94);background:rgba(41,111,126,.96)}
#g-act{bottom:calc(176px + var(--sb))}
#g-act2{bottom:calc(184px + var(--sb));width:70px;height:70px;right:calc(112px + var(--sr));font-size:11px}#g-act2 b{font-size:24px}
body.g-on #jump{right:calc(18px + var(--sr));background:var(--g-glass);color:var(--g-text);border:1px solid var(--g-edge);box-shadow:var(--g-shadow)}
/* a horse's wind, while you have its reins: a ring round the jump button, which spurs it on (no touch screen: a bar in the top row) */
#g-breath{display:none!important}body.g-reins:not(.touchy) #g-breath{display:flex!important}
#g-breath i{display:block;width:80px;height:8px;border-radius:4px;background:rgba(255,255,255,.22);overflow:hidden}
#g-breath b{display:block;height:100%;background:#8fd66b;border-radius:4px}
#g-breath.low b{background:#e5533b}
body.g-reins #jump{font-weight:700;font-size:13px;border:0;--ring:#8fd66b}
body.g-reins #jump::before{content:"";position:absolute;inset:-7px;border-radius:50%;pointer-events:none;background:conic-gradient(var(--ring) calc(var(--wind,1)*360deg),rgba(14,28,37,.55) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 7px),#000 calc(100% - 6px));mask:radial-gradient(farthest-side,transparent calc(100% - 7px),#000 calc(100% - 6px))}
body.g-reins #jump.low{--ring:#e5533b}body.g-reins #jump.gallop{background:#2f7d46}body.g-reins #jump.blown{color:rgba(248,246,237,.5)}
body.g-on #ride{right:calc(18px + var(--sr))}
/* your guard, held up: beside the way button, over the second one */
#g-guard{bottom:calc(264px + var(--sb));width:70px;height:70px;right:calc(112px + var(--sr));font-size:11px;background:rgba(58,74,104,.92)}#g-guard b{font-size:25px}
#g-guard.held,#g-guard:active{background:rgba(92,116,160,.96)}
body:not(.touchy) #g-guard{bottom:calc(118px + var(--sb))}
/* crouching: beside the jump button; what is near and how much it has noticed */
#g-crouch{bottom:calc(96px + var(--sb));right:calc(102px + var(--sr));width:60px;height:60px;font-size:11px}#g-crouch b{font-size:25px}
#g-crouch.low{background:rgba(47,125,70,.94)}
body:not(.touchy) #g-crouch{bottom:calc(43px + var(--sb));right:calc(194px + var(--sr))}
#g-noticed{position:fixed;left:50%;top:calc(130px + var(--st) + var(--tut));transform:translateX(-50%);width:max-content;max-width:calc(100vw - 130px);padding:6px 12px 8px;border-radius:14px;box-sizing:border-box;display:none;pointer-events:none;z-index:4;font:700 13px/1.2 system-ui,sans-serif;text-align:center}
body.g-guided #g-noticed{top:calc(142px + var(--st) + var(--tut))}
#g-noticed.on{display:block}#g-foe.on~#g-noticed{display:none}
#g-noticed i{display:block;height:5px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden}
#g-noticed u{display:block;height:100%;background:#8fd66b;border-radius:3px;transition:width .2s}#g-noticed.wary{border-color:#ffd24a}#g-noticed.wary u{background:#ffd24a}#g-noticed.gone u{background:#e5533b}
/* what you are fighting, and how much is left of it */
#g-foe{position:fixed;left:50%;top:calc(104px + var(--st) + var(--tut));transform:translateX(-50%);width:min(190px,46vw);padding:6px 12px 8px;border-radius:14px;box-sizing:border-box;display:none;pointer-events:none;z-index:4;font:700 13px system-ui,sans-serif;text-align:center}
body.g-guided #g-foe{top:calc(142px + var(--st) + var(--tut))}
#g-foe.on{display:block}#g-foe i{display:block;height:6px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden}
#g-foe u{display:block;height:100%;background:#e5533b;border-radius:3px;transition:width .15s}#g-foe.open{border-color:#ffd24a}#g-foe.open u{background:#ffd24a}
/* the door or the ship's ladder here: its own button, over the big one */
#g-way{bottom:calc(272px + var(--sb));width:74px;height:74px;right:calc(20px + var(--sr));font-size:11px;background:rgba(122,84,42,.92)}#g-way b{font-size:25px}
#g-way.held,#g-way:active{background:rgba(158,112,60,.96)}
body:not(.touchy) #g-way{bottom:calc(126px + var(--sb))}
body:not(.touchy) #g-act{bottom:calc(30px + var(--sb))}
body:not(.touchy) #g-act2{bottom:calc(38px + var(--sb))}
/* a short landscape phone: the buttons sit lower and closer */
@media (max-height:500px){
  body.touchy #g-act{bottom:calc(104px + var(--sb));width:76px;height:76px}
  body.touchy #g-act2{bottom:calc(110px + var(--sb));right:calc(100px + var(--sr))}
  body.g-on #jump{bottom:calc(20px + var(--sb))!important;width:64px;height:64px}
  body.g-guided.w-on #g-say{top:calc(108px + var(--st));transform:translateX(-50%)}
  body:not(.g-guided) #g-noticed{top:calc(56px + var(--st) + var(--tut))}
  body.touchy #g-crouch{bottom:calc(24px + var(--sb));right:calc(96px + var(--sr));width:56px;height:56px}
  body.touchy #g-guard{bottom:calc(186px + var(--sb));right:calc(100px + var(--sr));width:60px;height:60px}
  body.touchy #g-way{bottom:calc(188px + var(--sb));right:calc(20px + var(--sr));width:64px;height:64px}
  #g-panel{max-height:calc(100vh - 70px)!important}
  /* (the menu, two wide: there is no height for one long list) */
  #g-sheet{width:min(440px,calc(100vw - 16px - var(--sl) - var(--sr)));max-height:calc(100vh - 66px - var(--st) - var(--sb));grid-template-columns:1fr 1fr}#g-sheet.on{display:grid}#g-sheet .name,#g-sheet hr{grid-column:1/-1}
  /* (the tray lies beside the tool, three wide, as there is no height for it below) */
  #g-tray{left:calc(68px + var(--sl));top:calc(56px + var(--st) + var(--tut));width:min(560px,calc(100vw - 190px - var(--sl) - var(--sr)));grid-template-columns:repeat(3,minmax(0,1fr));max-height:calc(100vh - 64px - var(--st) - var(--tut) - var(--sb));max-height:calc(100dvh - 64px - var(--st) - var(--tut) - var(--sb))}
  #g-tray.hands{left:calc(126px + var(--sl));width:min(540px,calc(100vw - 236px - var(--sl) - var(--sr)))}
  #g-tray button{min-height:44px;padding:5px 7px;font-size:12.5px}#g-tray button small{font-size:10.5px}#g-tray.hands button span{min-width:0}#g-tray.hands button small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
}
body.g-rod #help,body.g-rod #bar,body.g-boat #jump,body.g-ride:not(.g-reins) #jump,body.g-rod #toolbar,body.g-rod #tools{display:none!important}

/* ── messages ── */
#g-say{position:fixed;left:50%;top:35%;transform:translate(-50%,-50%);max-width:calc(100vw - 40px);box-sizing:border-box;padding:10px 16px;border-radius:16px;font:700 16px system-ui,sans-serif;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;text-shadow:0 1px 3px #0008}
#g-say.on{opacity:1}#g-say p{margin:0}#g-say p+p{margin-top:7px;padding-top:7px;border-top:1px solid var(--g-edge)}
#g-tug{position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 0 0 #ffd24a00;transition:box-shadow .15s}
#g-tug.on{animation:gtug .35s infinite}
@keyframes gtug{0%,100%{box-shadow:inset 0 0 40px 12px #ffcf4a99}50%{box-shadow:inset 0 0 80px 26px #ff8a3acc}}
#g-circle{position:fixed;width:210px;height:210px;margin:-105px 0 0 -105px;display:none;touch-action:none;-webkit-tap-highlight-color:transparent;z-index:5}
#g-circle.on{display:block}
#g-circle .t{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;background:#ffffff38;border:5px solid #fff;box-shadow:0 0 12px #0006}
#g-circle .r{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:4px solid #ffd24a;box-shadow:0 0 8px #000a}
#g-circle .w{position:absolute;left:0;right:0;top:50%;margin-top:-12px;text-align:center;font:800 18px system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px #000}
#g-circle.perfect .t{background:#7be07b99;border-color:#c8ffc8}#g-circle.good .t{background:#ffe07a88}#g-circle.miss .t{background:#ff6a5a88}
#g-catch{position:fixed;left:50%;top:45%;transform:translate(-50%,-50%) scale(.8);background:#fbf6ea;color:#2a2018;border-radius:18px;padding:14px 22px;text-align:center;font:700 18px system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:all .25s}
#g-rank{position:fixed;z-index:30;left:50%;top:calc(62px + var(--st,0px));transform:translate(-50%,-30px);width:min(340px,calc(100vw - 32px));box-sizing:border-box;display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:18px;background:#28624d;color:#fff;font:700 17px/1.25 system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:all .35s ease-out}
#g-rank.on{opacity:1;transform:translate(-50%,0)}#g-rank b{flex:none;font-size:38px;line-height:1}#g-rank small{display:block;margin-top:3px;font-weight:500;font-size:13.5px;opacity:.92}
#g-catch.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
#g-catch b{display:block;font-size:46px}#g-catch small{display:block;font-weight:500;color:#7a6a58;font-size:14px}
#g-wind{position:fixed;width:66px;height:66px;border-radius:50%;display:none;font:700 10px system-ui,sans-serif;text-align:center;pointer-events:none}
#g-wind.on{display:block}#g-wind i{position:absolute;left:50%;top:7px;width:0;height:0;margin-left:-9px;border:9px solid transparent;border-bottom:26px solid #9fe0ff;transform-origin:50% 26px;border-top:0}
#g-wind span{position:absolute;left:0;right:0;bottom:4px}#g-wind.irons i{border-bottom-color:#ff8a6a}
#g-wind b{position:absolute;left:8px;right:8px;bottom:17px;height:4px;border-radius:2px;background:#fff3;overflow:hidden}#g-wind b u{display:block;height:100%;background:#ffd24a}

/* ── the sheet from the bottom: bag, kitchen, market, boxes ── */
#g-panel{position:fixed;left:50%;bottom:calc(8px + var(--sb));transform:translateX(-50%);width:min(560px,calc(100vw - 16px - var(--sl) - var(--sr)));box-sizing:border-box;max-height:62vh;overflow:auto;background:rgba(250,247,239,.97);color:#2a2018;border:1px solid rgba(255,255,255,.72);border-radius:22px;box-shadow:0 16px 48px rgba(0,0,0,.32);display:none;font:15px system-ui,sans-serif;padding:0 14px 12px;overscroll-behavior:contain;z-index:10}
#g-panel.on{display:block}
#g-panel h3{position:sticky;top:0;margin:0 -14px 4px;padding:12px 14px 10px;background:#faf7ef;border-bottom:1px solid rgba(42,32,24,.08);font-size:17px;display:flex;justify-content:space-between;align-items:center;gap:8px;z-index:1}
#g-panel h3 button{flex:none;width:36px;height:36px;padding:0;border-radius:50%;background:#e9e3d8;color:#4a4238;font-size:16px}
#g-panel .tabs{display:flex;gap:6px;overflow-x:auto;margin:6px 0 4px;padding-bottom:2px}
#g-panel .tabs button{flex:none;padding:8px 12px;border-radius:999px;background:#ece5d6;color:#4a4238;font:700 13px system-ui,sans-serif}
#g-panel .tabs button.on{background:#28624d;color:#fff}
.g-row{display:flex;align-items:center;gap:10px;padding:9px 2px;border-top:1px solid rgba(42,32,24,.09)}
.g-row .ic{font-size:27px;width:34px;text-align:center;flex:none}
.g-row .nm{flex:1;font-weight:650;min-width:0}.g-row .nm small{display:block;color:#7a6a58;font-size:12.5px;margin-top:2px;font-weight:500;line-height:1.35}
.g-row .nm small span{display:inline-block;margin-right:6px}.g-row .nm small .no{color:#c0392b;font-weight:700}
.g-row button{flex:none;min-width:76px;padding:11px 12px;border-radius:12px;background:#28624d;color:#fff;font:700 15px system-ui,sans-serif}
.g-row button:disabled{background:#cfc5b2;color:#fff}
.g-row button:not(:disabled):active{transform:scale(.97);filter:brightness(.92)}
@media(max-width:400px){.g-row{gap:8px}.g-row .ic{width:28px;font-size:24px}.g-row button{min-width:64px;padding:10px;font-size:14px}}
/* ── mixing your own dish ── */
.m-card{position:sticky;top:57px;z-index:1;background:#fff6df;border:1px solid rgba(42,32,24,.1);border-radius:16px;padding:2px 10px;margin:6px 0;box-shadow:0 4px 12px rgba(0,0,0,.07)}
.m-card .g-row{border-top:0;min-height:52px}
.m-quick{display:flex;gap:6px;margin:0 0 8px}
.m-quick button{min-height:44px;padding:8px 14px;border-radius:999px;background:#ece5d6;color:#4a4238;font:700 13px system-ui,sans-serif;touch-action:manipulation}
.m-quick button:disabled{opacity:.45}
.m-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:7px}
.m-tile{position:relative;display:flex}
.m-tile .add{flex:1;min-width:0;min-height:88px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px 4px;border-radius:14px;background:#fff;color:#2a2018;border:2px solid rgba(42,32,24,.1);touch-action:manipulation}
.m-tile .add b{font-size:26px;line-height:1.1}.m-tile .add span{font:650 12.5px/1.2 system-ui,sans-serif;overflow-wrap:anywhere}
.m-tile .add small{font:500 11.5px system-ui,sans-serif;color:#7a6a58}
.m-tile.in .add{background:#e3f0e4;border-color:#28624d}.m-tile.in .add small{color:#28624d;font-weight:700}
.m-tile .add:disabled{opacity:1}
.m-tile .less{position:absolute;right:0;top:0;width:44px;height:44px;padding:0;background:none;color:#fff;font:800 18px/1 system-ui,sans-serif;touch-action:manipulation}
.m-tile .less::before{content:"";position:absolute;inset:6px 6px 10px 10px;border-radius:50%;background:#28624d;z-index:-1}
.m-tile .less{z-index:0}
/* ── the backpack: slots in a grid ── */
.s-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;margin:10px 2px 6px}
.s-head b{font:750 14.5px system-ui,sans-serif}.s-head span{flex:1;text-align:right;font:600 12.5px system-ui,sans-serif;color:#7a6a58}
.s-head i{flex-basis:100%;height:6px;border-radius:3px;background:#ddd2bc;overflow:hidden}.s-head u{display:block;height:100%;background:#28624d}
.s-head.over span{color:#b3402a}.s-head.over u{background:#c9502f}
.s-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}
.s-slot{position:relative;min-width:0;height:70px;box-sizing:border-box;padding:5px 2px 4px;border-radius:12px;background:#fff;border:2px solid rgba(42,32,24,.13);color:#2a2018;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.s-slot b{font-size:25px;line-height:1.1}.s-slot span{font:600 10.5px/1.15 system-ui,sans-serif;text-align:center;max-width:100%;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.s-slot em{position:absolute;right:3px;top:3px;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#4a4238;color:#fff;font:800 10.5px/17px system-ui,sans-serif;text-align:center}
.s-slot.on{border-color:#28624d;background:#e3f0e4}.s-slot.dim{opacity:.42}.s-slot:active{transform:scale(.96)}
.s-slot.none{background:rgba(42,32,24,.045);border:2px dashed rgba(42,32,24,.12)}
.s-none{padding:10px 4px;color:#7a6a58;font-size:14px}
.s-card .m-quick{flex-wrap:wrap;margin:0 0 9px}.s-card .m-quick button:first-child{background:#28624d;color:#fff}
/* ── talking with someone: their words in a bubble, your answers as big buttons ── */
#g-panel.talk{max-height:56vh}
.t-say{display:flex;gap:10px;align-items:flex-start;margin:8px 0}
.t-say .who{flex:none;width:44px;height:44px;border-radius:50%;background:#e9dcc2;display:flex;align-items:center;justify-content:center;font-size:26px}
.t-say .bub{position:relative;flex:1;background:#fff;border:1px solid rgba(42,32,24,.1);border-radius:4px 16px 16px 16px;padding:9px 12px;line-height:1.4;font-size:15px;box-shadow:0 2px 6px rgba(0,0,0,.05)}
.t-say .bub b{display:block;font-size:12px;color:#8a6a48;letter-spacing:.02em;margin-bottom:3px}
.t-ans{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.t-ans button{min-height:44px;padding:8px 12px;border-radius:14px;background:#ece5d6;color:#2a2018;font:650 14px/1.25 system-ui,sans-serif;text-align:left;touch-action:manipulation}
.t-ans button:first-child{background:#28624d;color:#fff;grid-column:1/-1}
.t-ans button:last-child:nth-child(even){grid-column:1/-1}
.t-ans button:active{transform:scale(.98);filter:brightness(.94)}
/* ── (The Realm) your rank, always on the screen, under what is in your hand; and the road maps it opens: roads() ── */
#g-badge{display:none;position:fixed;left:calc(8px + var(--sl));top:calc(130px + var(--st) + var(--tut));z-index:4;width:110px;min-height:38px;box-sizing:border-box;grid-template-columns:22px 1fr;gap:0 6px;align-items:center;padding:5px 8px 9px;border-radius:12px;border-color:#c9a04a;font:750 11.5px/1.12 system-ui,sans-serif;text-align:left;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
body.g-ranked:not(.h-helm):not(.h-sea):not(.g-building):not(.g-dev):not(.g-rod) #g-badge{display:grid}
#g-badge b{font-size:20px;line-height:1;text-align:center}#g-badge span{overflow-wrap:anywhere}
#g-badge i{position:absolute;left:8px;right:8px;bottom:4px;height:3px;border-radius:2px;background:rgba(255,255,255,.22);overflow:hidden}#g-badge u{display:block;height:100%;background:#ffd24a;transition:width .4s}
#g-badge:active{transform:scale(.96)}#g-badge.up{animation:gcoin .5s 3}
@media(orientation:portrait){body.pad-on #g-badge{top:calc(156px + var(--st) + var(--tut))}html body.g-ranked.g-on.g-hint:not(.g-tut) #help{left:calc(126px + (100vw - 134px)/2)!important;max-width:calc(100vw - 142px)}}
.r-h{margin:14px 2px 0;font:750 12.5px/1 system-ui,sans-serif;letter-spacing:.04em;color:#8a6a48}
.r-card{display:flex;width:100%;gap:10px;align-items:center;margin:7px 0 0;padding:10px 12px;border-radius:14px;background:#f3ecdd;color:#2b241b;text-align:left;font:inherit;touch-action:manipulation}
.r-card.on{background:#fff0c9;box-shadow:inset 0 0 0 2px #f0b44a}.r-card:active{filter:brightness(.95)}
.r-card .n{flex:none;font-size:25px;width:32px;text-align:center}.r-card .t{flex:1;min-width:0;font-weight:600;font-size:12.5px;color:#7a6a58}.r-card .t b{display:block;font-size:15.5px;color:#28624d}.r-card .t em{display:block;font-style:normal;font-size:12.5px;margin-top:4px;color:#4a4238}
.r-card .c{flex:none;color:#7a6a58;font-size:15px}
.r-dots{display:flex;gap:3px;margin-top:5px}.r-dots i{flex:1;height:7px;border-radius:4px;background:#ddd2bc;overflow:hidden}.r-dots u{display:block;height:100%;background:#28624d}.p-sum .r-dots i{background:rgba(255,255,255,.25)}.p-sum .r-dots u{background:#ffd24a}
.r-back{display:flex;gap:7px;margin:2px 0 6px}.r-back button{flex:1;min-height:42px;padding:6px 10px;border-radius:12px;background:#ece5d6;color:#2b241b;font:700 14px system-ui,sans-serif}.r-back button.on{background:#28624d;color:#fff}
.r-how{margin:0 0 10px;padding:9px 12px;border-radius:12px;background:#eef4ea;font-size:13px;line-height:1.35;color:#3d382f}.r-how b{display:block;color:#28624d;margin-bottom:2px}.r-how div+div{margin-top:4px}
.r-stop{position:relative;margin-left:11px;padding:0 0 18px 24px;border-left:4px solid #e3dbc9}.r-stop:last-of-type{border-left-color:transparent}
.r-stop::before{content:"";position:absolute;left:-13px;top:-1px;width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid #cfc5b2;box-sizing:border-box}
.r-stop.done{border-left-color:#28624d}.r-stop.done::before,.r-stop.here::before{content:"✓";background:#28624d;border-color:#28624d;color:#fff;font:800 12px/16px system-ui,sans-serif;text-align:center}
.r-stop.here::before{box-shadow:0 0 0 5px rgba(240,180,74,.55)}.r-stop.next::before{border-color:#f0b44a}
.r-stop>.hd{display:flex;gap:8px;align-items:baseline;font-weight:800;font-size:16px;color:#2b241b}.r-stop>.hd span{flex:1}.r-stop>.hd small{flex:none;font-weight:650;font-size:12.5px;color:#7a6a58}.r-stop.later>.hd{color:#6d6152}
.r-you{display:inline-block;margin:3px 0 2px;padding:3px 9px;border-radius:9px;background:#f0b44a;color:#2a1a08;font:800 12px/1.2 system-ui,sans-serif}
.r-stop ul{margin:4px 0 0;padding:0;list-style:none;font-size:13.5px;line-height:1.4;color:#2b241b}.r-stop ul li::before{content:"✦ ";color:#c9a24a}
.r-go{margin:6px 0 2px;font-size:12.5px;font-weight:650;color:#7a5a1c}.r-go i{display:block;height:8px;margin-top:3px;border-radius:4px;background:#ece5d6;overflow:hidden}.r-go u{display:block;height:100%;background:#f0b44a}
.r-got{margin-top:5px;font-size:13px;font-weight:600;line-height:1.5;color:#28624d}
.r-it{display:flex;gap:9px;align-items:center;margin-top:7px;padding:8px 10px;border-radius:12px;background:#f6f0e3}.r-it.next{background:#fff0c9}.r-it.locked{opacity:.85}
.r-it .ic{flex:none;width:28px;font-size:23px;text-align:center}.r-it .tx{flex:1;min-width:0;font-size:12.5px;line-height:1.35;color:#4a4238}.r-it .tx b{font-size:14.5px;color:#2b241b}.r-it .tx em{font-style:normal;font-weight:700;color:#7a5a1c}.r-it .tx i{display:block;font-style:normal;color:#7a6a58;margin-top:2px}
.r-it.own b{color:#28624d}.r-it button{flex:none;min-width:72px;min-height:44px;padding:8px 10px;border-radius:12px;background:#28624d;color:#fff;font:700 14px system-ui,sans-serif}.r-it button:disabled{background:#cfc5b2}
@media(prefers-reduced-motion:reduce){#g-badge.up{animation:none}}
/* ── the upgrade path: where you are, what's next, what each step opens up ── */
#g-coins{pointer-events:auto;cursor:pointer;position:relative;overflow:hidden;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#g-coins small{font-weight:600;font-size:12px;opacity:.8}
#g-coins i{position:absolute;left:10px;right:10px;bottom:5px;height:3px;border-radius:2px;background:rgba(255,255,255,.18);overflow:hidden}
#g-coins i:empty{display:none}
#g-coins i u{display:block;height:100%;background:#ffd24a;transition:width .4s}
#g-coins.ready{border-color:#ffd24a;box-shadow:0 0 0 2px rgba(255,210,74,.45),var(--g-shadow)}
#g-coins.ready i u{background:#7be07b}
.p-sum{display:flex;gap:12px;align-items:center;margin:8px 0 6px;padding:12px;border-radius:16px;background:#28624d;color:#fff}
.p-sum .big{font-size:38px;line-height:1}
.p-sum .tx{flex:1;min-width:0}.p-sum .tx b{display:block;font-size:16px}.p-sum .tx small{display:block;opacity:.85;font-size:12.5px;margin-top:2px}
.p-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.25);overflow:hidden;margin-top:7px}
.p-bar u{display:block;height:100%;background:#ffd24a;border-radius:4px}
.p-ch{display:flex;width:100%;align-items:center;gap:10px;margin:8px 0 0;padding:10px 12px;border-radius:14px;background:#f3ecdd;color:#2b241b;text-align:left;font:inherit}
.p-ch .n{flex:none;font-size:24px;width:30px;text-align:center}.p-ch.now{background:#fff0c9}.p-ch.open{margin-bottom:6px}
.p-ch .t{flex:1;min-width:0;font-weight:750;font-size:15px}.p-ch .t i{font-style:normal;color:#28624d}.p-ch .t small{display:block;font-weight:500;font-size:12.5px;color:#7a6a58}
.p-ch .c{flex:none;font-weight:700;font-size:13px;color:#7a6a58}.p-ch .c span{margin-left:6px}.p-ch.done .c{color:#28624d}
.p-rk{height:6px;border-radius:3px;background:#ddd2bc;overflow:hidden;margin-top:5px}.p-rk u{display:block;height:100%;background:#28624d}
.p-ad{margin:0 0 6px 12px;padding:8px 10px;border-radius:12px;background:#eef4ea;font-size:13px;line-height:1.35;color:#5a5245}.p-ad b{display:block;color:#28624d}
.p-ad div{margin-top:5px}.p-ad small{display:block;margin-left:20px;font-size:12px;color:#7a6a58}.p-ad .got{color:#2b241b}
.p-st{position:relative;margin-left:12px;padding:10px 10px 10px 26px;border-left:3px solid #e3dbc9}
.p-st::before{content:"";position:absolute;left:-9px;top:16px;width:15px;height:15px;border-radius:50%;background:#fff;border:3px solid #cfc5b2;box-sizing:border-box}
.p-st.own::before{background:#28624d;border-color:#28624d}.p-st.own{border-left-color:#28624d}
.p-st.next::before{background:#f0b44a;border-color:#f0b44a;box-shadow:0 0 0 4px rgba(240,180,74,.3)}
.p-st .hd{display:flex;align-items:center;gap:9px}
.p-st .ic{font-size:26px;width:32px;text-align:center;flex:none}
.p-st .nm{flex:1;min-width:0;font-weight:700}.p-st .nm small{display:block;font-weight:600;color:#7a6a58;font-size:12.5px;margin-top:1px}
.p-st.own .nm small{color:#28624d}
.p-st button{flex:none;min-width:76px;padding:11px 12px;border-radius:12px;background:#28624d;color:#fff;font:700 15px system-ui,sans-serif}
.p-st button:disabled{background:#cfc5b2;color:#fff;font-size:13px}
.p-st button:not(:disabled):active{transform:scale(.97);filter:brightness(.92)}
.p-st ul{margin:6px 0 0 41px;padding:0;list-style:none;font-size:13px;color:#4a4238;line-height:1.4}
.p-st ul li::before{content:"✦ ";color:#c9a24a}
.p-st .where{margin:5px 0 0 41px;font-size:12px;color:#7a6a58}
.p-st .go{margin:7px 0 0 41px;height:6px;border-radius:3px;background:#ece5d6;overflow:hidden}.p-st .go u{display:block;height:100%;background:#f0b44a}
.p-st.next{background:#fff6df;border-radius:0 14px 14px 0}
.p-st.own ul,.p-st.own .where,.p-st.locked ul{display:none}
.p-st.locked{opacity:.6}
.p-end{text-align:center;padding:16px 8px 6px;color:#7a6a58;font-size:13px}
@media(max-width:400px){.p-st{padding-left:20px}.p-st ul,.p-st .where,.p-st .go{margin-left:0}.p-st button{min-width:64px;padding:10px;font-size:14px}}
/* ── the clock and the weather (tap: the forecast and your clothes), and what the weather is doing to you ── */
#g-sky{position:fixed;right:calc(8px + var(--sr));top:calc(58px + var(--st) + var(--tut));height:34px;box-sizing:border-box;border-radius:17px;display:flex;align-items:center;gap:6px;padding:0 11px;font:700 13px system-ui,sans-serif;white-space:nowrap;z-index:4;touch-action:manipulation;cursor:pointer}
#g-sky em{font-style:normal;font-size:12px;border-radius:10px;padding:2px 7px;background:#c8442e;color:#fff;animation:gpulse 1.6s infinite}
#g-sky em:empty{display:none}
#g-faint{position:fixed;inset:0;background:#05080b;color:#f3efe4;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;font:600 17px/1.45 system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity 1.2s;z-index:30}
#g-faint.on{opacity:1;pointer-events:auto}#g-faint div{max-width:420px}#g-faint b{display:block;font-size:22px;margin-bottom:8px}
@media(prefers-reduced-motion:reduce){#g-sky em{animation:none}}
#g-grip{position:fixed;left:calc(50% + 46px);top:calc(50% - 74px);width:44px;height:44px;border-radius:50%;pointer-events:none;z-index:5;opacity:0;transition:opacity .35s;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45));
  background:conic-gradient(var(--grip,#8fd66b) calc(var(--left,1)*360deg),rgba(14,28,37,.5) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px));mask:radial-gradient(farthest-side,transparent calc(100% - 9px),#000 calc(100% - 8px))}
#g-grip.on{opacity:1}#g-grip.low{--grip:#e5533b;animation:g-grip .5s ease-in-out infinite alternate}@keyframes g-grip{to{transform:scale(1.12)}}
#g-aim{position:fixed;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;pointer-events:none;display:none;z-index:5}
#g-aim.on{display:block}
#g-aim i{position:absolute;inset:0;border:2.5px solid #fff;border-radius:50%;box-sizing:border-box;box-shadow:0 0 0 1px rgba(0,0,0,.35)}
#g-aim b{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.45)}
#g-aim.full i{border-width:4px}#g-aim.hot i{border-color:#ffb43a}#g-aim.hot b{background:#ffb43a}
@media(prefers-reduced-motion:reduce){#g-hunger.low,#g-vit .low,#g-coins.pop,#g-tug.on{animation:none}.g-btn,#g-say,#g-catch,#g-rank{transition:none}}
`;

/** what the upgrade path panel shows (game/progress.ts works it out) */
export type PathView = {
  coins: number; share: number;
  next: { icon: string; name: string; cost: number } | null;
  chapters: { icon: string; title: string; blurb: string; state: "done" | "now" | "later";
    /** unfolded; how many of its steps are yours; a tap on its heading */
    open: boolean; have: number; all: number; toggle: () => void;
    /** a path you rank up on (game/ranks.ts) */
    rank?: { level: number; name: string; share: number; to: string; adds: { text: string; name: string; got: boolean }[] };
    steps: { icon: string; name: string; cost: number; state: "own" | "next" | "open" | "locked"; note: string; unlocks: string[]; where: string; btn: string; ok: boolean; go: () => void }[] }[];
};

/** the road maps (game/roads.ts): all of them, or the one picked */
export type RoadsView = { roads: Road[]; pick: Road | null; /** the one the badge shows, and whether you chose it */ shown: string; pinned: boolean;
  /** the next thing to buy */
  next: { icon: string; name: string; note: string; share: number; go: () => void } | null;
  go: (id: string | null) => void; pin: (id: string) => void };

/** the backpack's screen: a card for what is picked, chips to choose from, and grids of slots */
export type SlotsView = {
  chips?: { label: string; on: boolean; go: () => void }[];
  card?: { icon: string; name: string; sub: string; btns: { label: string; ok?: boolean; go: () => void }[] };
  quick?: { label: string; ok?: boolean; go: () => void }[];
  parts: { title: string; note?: string; share?: number; over?: boolean; tiles: { icon: string; name: string; n: number; /** a weapon: how much is left in it */ left?: number; tag?: string; on?: boolean; dim?: boolean; go: () => void }[]; blanks?: number; empty?: string }[] };
/** what the mixing panel shows: the dish it would make, and what can go in it */
export type MixView = {
  icon: string; name: string; sub: string; btn: string; ok: boolean; cook: () => void; all: () => void; clear: () => void;
  items: { icon: string; name: string; have: number; n: number; add: () => void; less: () => void }[];
};

export type Action = { id: string; icon: string; label: string; hold?: boolean };

/** somebody crouched, for the button */
/** what is said, in this setting's words */
/** (with a mouse in hand nobody taps) */
const W = (s: string) => forKeys(setting.words(s));
export class Hud {
  private el: Record<string, HTMLElement> = {};
  private acts: (Action | null)[] = [null, null];
  /** what the player pressed: the action's id, and whether it is still held */
  pressed: string | null = null; holding: string | null = null;
  private circleDone: ((g: Grade) => void) | null = null;
  private circleT0 = 0; private circleSecs = 1; private circleRaf = 0;
  private sayT = 0;
  onBag: () => void = () => {};
  /** the thumb moved (px) while it holds an action button down */
  onDrag: (dx: number, dy: number) => void = () => {};
  /** the panel's ✕ was pressed */
  onClose: () => void = () => {};
  /** takes this HUD's page-wide listeners away (dispose) */
  private off = new AbortController();
  private watch: MutationObserver | null = null;
  constructor() {
    if (!document.getElementById("g-css")) { const st = document.createElement("style"); st.id = "g-css"; st.textContent = CSS; document.head.appendChild(st); }
    const mk = (id: string, tag = "div", html = "") => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; document.body.appendChild(e); this.el[id] = e; return e; };
    document.body.classList.add("g-on");
    mk("g-tug");
    const top = mk("g-top");
    top.append(mk("g-hunger", "div", "🍽 <i><b style='width:100%'></b></i>"), mk("g-vit"), mk("g-breath", "div", "🐎 <i><b style='width:100%'></b></i>"), mk("g-coins", "div", "🪙 0"));
    for (const id of ["g-hunger", "g-vit", "g-breath", "g-coins"]) this.el[id]!.classList.add("g-glass");
    document.body.classList.toggle("g-vit", setting.survival); mk("g-woe");
    const vit = this.el["g-vit"]!; vit.setAttribute("role", "button"); vit.setAttribute("aria-label", "Health, food, water and sleep");
    vit.innerHTML = [["❤️", "#e8574d"], ["🍽", "#f3a64a"], ["💧", "#58b4ea"], ["😴", "#b79bf0"]].map(([icon, c]) => `<span>${icon}<i><b style="background:${c}"></b></i></span>`).join("");
    vit.addEventListener("pointerdown", (e) => e.stopPropagation()); vit.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onVitals(); });
    const coins = this.el["g-coins"]!; coins.setAttribute("role", "button"); coins.setAttribute("aria-label", "Upgrades");
    coins.addEventListener("pointerdown", (e) => e.stopPropagation());
    coins.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onCoins(); });
    mk("g-jobs");
    const guide = mk("g-guide", "div", "<b></b><span></span><i></i><em></em><u></u>"); guide.classList.add("g-glass"); guide.setAttribute("role", "button"); guide.setAttribute("aria-label", "Quests");
    guide.addEventListener("pointerdown", (e) => e.stopPropagation()); guide.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onGuide(); });
    const slot = mk("g-tool", "div", "<button class='slot g-glass' aria-label='Tool in hand'><i class='h'></i><span class='i'></span><small></small><span class='badge'></span></button><button class='off g-glass' aria-label='Other hand'><i class='h'></i><span class='i'></span><small></small></button><button class='seed g-glass' aria-label='Seed to plant'></button>");
    const tray = mk("g-tray"); tray.classList.add("g-glass");
    for (const e of [slot, tray]) e.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    slot.querySelector(".slot")!.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onTool(); });
    slot.querySelector(".off")!.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onOff(); });
    slot.querySelector(".seed")!.addEventListener("click", (e) => { e.stopPropagation(); this.onSeed(); });
    const badge = mk("g-badge", "div", "<b></b><span></span><i><u></u></i>"); badge.classList.add("g-glass"); badge.setAttribute("role", "button");
    badge.addEventListener("pointerdown", (e) => e.stopPropagation()); badge.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onRank(); });
    const skyEl = mk("g-sky", "div", "<span></span><em></em>"); skyEl.classList.add("g-glass");
    skyEl.setAttribute("role", "button"); skyEl.setAttribute("aria-label", "Weather and clothes");
    skyEl.addEventListener("pointerdown", (e) => e.stopPropagation());
    skyEl.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onSky(); });
    // (one for the page: it stays dark while the ferry carries you to another island and the next island's game
    // takes it over there)
    const fa = document.getElementById("g-faint"); if (fa) this.el["g-faint"] = fa; else mk("g-faint");
    mk("g-say").classList.add("g-glass");
    mk("g-catch"); mk("g-rank"); mk("g-aim", "div", "<i></i><b></b>"); mk("g-grip");
    mk("g-wind", "div", "<i></i><b><u></u></b><span>WIND</span>").classList.add("g-glass");
    const right = mk("g-right");
    const bag = mk("g-bag", "button", "🎒<span class='n'></span>"); bag.title = "Bag"; bag.setAttribute("aria-label", "Bag");
    const menu = mk("g-menu", "button", "☰"); menu.title = "Menu"; menu.setAttribute("aria-label", "Menu");
    right.append(bag, menu);
    for (const b of [bag, menu]) { b.classList.add("g-glass"); b.addEventListener("pointerdown", (e) => e.stopPropagation()); }
    bag.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(false); this.onBag(); });
    menu.addEventListener("click", (e) => { e.stopPropagation(); this.sheet(); });
    const sh = mk("g-sheet"); sh.classList.add("g-glass");
    sh.addEventListener("pointerdown", (e) => e.stopPropagation());
    // a tap on any menu entry closes the menu (after the entry has done its job)
    sh.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("button") && !(e.target as HTMLElement).closest(".tabs")) setTimeout(() => this.sheet(false), 0); });
    // the hints line comes up for a few seconds at the start and when the tool changes, then gets out of the way
    this.hint(8);
    const tb = document.getElementById("toolbar");
    tb?.addEventListener("click", () => { tb.classList.toggle("open"); this.hint(5); }, { capture: true, signal: this.off.signal });
    // the engine's stats line only in builder mode; its other messages (rebuilding, landfall) always
    const hud = document.getElementById("hud");
    if (hud) (this.watch = new MutationObserver(() => hud.classList.toggle("stats", / tris drawn /.test(hud.textContent ?? "")))).observe(hud, { childList: true, characterData: true, subtree: true });
    for (const [k, id] of [[0, "g-act"], [1, "g-act2"]] as const) {
      const b = mk(id, "button"); b.className = "g-btn";
      let mine: string | null = null; // (what this thumb holds: the button may come to mean something else under it)
      const up = () => { b.classList.remove("held"); if (mine && this.holding === mine) this.holding = null; mine = null; };
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        const a = this.acts[k]; if (!a) return;
        b.setPointerCapture(e.pointerId);
        this.pressed = a.id; if (a.hold) { this.holding = mine = a.id; b.classList.add("held"); }
      });
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
      let last = { x: 0, y: 0 };
      b.addEventListener("pointerdown", (e) => { last = { x: e.clientX, y: e.clientY }; });
      b.addEventListener("pointermove", (e) => {
        if (!this.holding || this.holding !== this.acts[k]?.id || !b.hasPointerCapture(e.pointerId)) return;
        this.onDrag(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY };
      });
    }
    const way = mk("g-way", "button"); way.className = "g-btn";
    way.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.pressWay(); });
    const c = mk("g-circle", "div", "<div class='t'></div><div class='r'></div><div class='w'></div>");
    c.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.answer(); });
    const p = mk("g-panel");
    // a thumb button opens the panel as it is pressed, and the tap's own click then lands on whatever the panel put under the thumb
    // (its ✕, a Sell button): only a press that began on the panel counts. A gamepad's or keyboard's click has no press (detail 0).
    let pressed = true;
    window.addEventListener("pointerdown", (e) => { pressed = p.contains(e.target as Node); }, true);
    p.addEventListener("click", (e) => { if (e.detail && !pressed) { e.stopPropagation(); e.preventDefault(); } }, true);
    p.addEventListener("pointerdown", (e) => e.stopPropagation());
    const signal = this.off.signal;
    addEventListener("keydown", (e) => {
      if (e.code === "KeyO" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement)?.closest?.("input,textarea")) { this.pressWay(); return; }
      if (e.code !== "Enter" && e.code !== "KeyG" && e.code !== "KeyE") return;
      if (this.circleDone) { this.answer(); return; }
      if (this.acts[0]) { this.pressed = this.acts[0].id; if (this.acts[0].hold) this.holding = this.acts[0].id; }
    }, { signal });
    addEventListener("keyup", (e) => { if (e.code === "Enter" || e.code === "KeyG" || e.code === "KeyE") this.holding = null; }, { signal });
  }
  /**
   * Sailing away: take this HUD off the page (the next island's game makes its own). Left there, its buttons and
   * key listeners would hold the old game, and with it the whole old island, in memory.
   */
  dispose() {
    this.off.abort("sailed away"); // (a plain reason: the default one keeps a stack that holds this)
    this.watch?.disconnect(); cancelAnimationFrame(this.circleRaf);
    // the page's own buttons in the ☰ menu (night, camera, graphics…) wait out of sight for the next menu
    const park = document.getElementById("g-park") ?? Object.assign(document.body.appendChild(document.createElement("div")), { id: "g-park", hidden: true });
    for (const e of [...this.el["g-sheet"]!.children]) if (e.id) { e.classList.remove("off"); park.appendChild(e); }
    for (const [id, e] of Object.entries(this.el)) if (id !== "g-faint") e.remove(); // (the faint screen is the page's)
    this.el = { "g-faint": this.el["g-faint"]! };
    this.circleDone = null; this.onBag = this.onClose = this.onCoins = this.onTool = this.onOff = this.onSeed = this.onSky = this.onGuide = () => {};
  }
  /** a controller pressed (or let go of) action button k: the same as a thumb on it (and the bite's circle for the first) */
  pressAct(k: 0 | 1, down: boolean) {
    const a = this.acts[k], b = this.el[k ? "g-act2" : "g-act"];
    if (!down) { b?.classList.remove("held"); if (this.holding === a?.id) this.holding = null; return; }
    if (k === 0 && this.circleDone) { this.answer(); return; }
    if (!a) return;
    this.pressed = a.id; if (a.hold) { this.holding = a.id; b?.classList.add("held"); }
  }
  /** which button offers this (−1: neither) */
  actAt(is: (id: string) => boolean) { return this.acts.findIndex((a) => !!a && is(a.id)); }
  private hintT = 0;
  /** show the controls line for a few seconds */
  hint(secs: number) {
    document.body.classList.add("g-hint"); clearTimeout(this.hintT);
    this.hintT = window.setTimeout(() => document.body.classList.remove("g-hint"), secs * 1000);
  }
  /** open or close the ☰ menu */
  sheet(on = !this.el["g-sheet"]!.classList.contains("on")) {
    this.el["g-sheet"]!.classList.toggle("on", on); this.el["g-menu"]!.classList.toggle("on", on);
  }
  /**
   * Fill the ☰ menu: the page's own buttons (moved in whole, so they keep working: night, camera, overview, tour)
   * and the game's entries. A null is a divider. With tabs among them (`{ tab }`), what comes before the first is a
   * row of big tiles that always shows, and each tab holds what follows it; the one last used opens first.
   */
  menu(items: (string | { tab: string } | { label: string; go: () => void; warn?: boolean; on?: () => boolean } | null)[]) {
    const sh = this.el["g-sheet"]!, name = document.createElement("div");
    name.className = "name"; name.textContent = setting.title; sh.replaceChildren(name);
    const tabs: string[] = [], of: { e: HTMLElement; tab: number }[] = [], bar = document.createElement("div"); bar.className = "tabs";
    const show = (k: number) => { this.tab = k; for (const o of of) o.e.classList.toggle("off", o.tab !== k); [...bar.children].forEach((b, i) => { b.classList.toggle("on", i === k); b.setAttribute("aria-pressed", String(i === k)); }); };
    const put = (e: HTMLElement) => { sh.appendChild(e); if (tabs.length) of.push({ e, tab: tabs.length - 1 }); };
    const tabbed = items.some((i) => i && typeof i === "object" && "tab" in i); sh.classList.toggle("tabbed", tabbed);
    for (const it of items) {
      if (it === null) { put(document.createElement("hr")); continue; }
      if (typeof it === "object" && "tab" in it) {
        const k = tabs.push(it.tab) - 1, b = document.createElement("button"); b.textContent = it.tab; b.addEventListener("click", (e) => { e.stopPropagation(); show(k); });
        if (!k) sh.appendChild(bar); bar.appendChild(b); continue;
      }
      if (typeof it === "string") { const e = document.getElementById(it); if (e) put(e); continue; }
      const b = document.createElement("button"); b.textContent = W(it.label); if (it.warn) b.className = "warn";
      if (tabbed && !tabs.length) { const [icon, ...words] = W(it.label).split(" "); b.className = "quick"; b.innerHTML = `<b>${icon}</b>${words.join(" ")}`; }
      b.addEventListener("click", (e) => { e.stopPropagation(); it.go(); if (it.on) b.classList.toggle("on", it.on()); else this.sheet(false); }); // (a switch stays open to show its state; anything else closes the menu)
      if (it.on) b.classList.toggle("on", it.on());
      put(b);
    }
    if (tabs.length) show(Math.min(this.tab, tabs.length - 1));
  }
  private tab = 0;
  /** how many things are in the bag (the badge on 🎒) */
  bagCount(n: number) {
    const e = this.el["g-bag"]!.querySelector(".n") as HTMLElement, t = n > 0 ? String(n > 99 ? "99+" : n) : "";
    if (e.textContent !== t) e.textContent = t;
  }
  /**
   * The backpack and what stands near it, as grids of slots. A tap on a tile picks it (its card, with buttons, is on
   * top) or moves it: that is up to whoever fills the view.
   */
  slots(title: string, tabs: { label: string; on: boolean; go: () => void }[], v: SlotsView) {
    const p = this.el["g-panel"]!, keep = this.frame(title, tabs);
    const btn = (cls: string, text: string, go: () => void, ok = true) => {
      const b = document.createElement("button"); b.className = cls; b.textContent = W(text); b.disabled = !ok;
      b.addEventListener("click", (e) => { e.stopPropagation(); go(); });
      return b;
    };
    const line = (cls: string, l: { label: string; ok?: boolean; on?: boolean; go: () => void }[]) => { const d = document.createElement("div"); d.className = cls; for (const b of l) d.appendChild(btn(b.on ? "on" : "", b.label, b.go, b.ok !== false)); p.appendChild(d); };
    if (v.chips?.length) line("tabs", v.chips);
    if (v.card) {
      const c = document.createElement("div"); c.className = "m-card s-card";
      c.innerHTML = `<div class="g-row"><div class="ic">${v.card.icon}</div><div class="nm">${W(v.card.name)}<small>${W(v.card.sub)}</small></div></div>`;
      p.appendChild(c);
      if (v.card.btns.length) { line("m-quick", v.card.btns); c.appendChild(p.lastElementChild!); }
    }
    if (v.quick?.length) line("m-quick", v.quick);
    for (const s of v.parts) {
      const h = document.createElement("div"); h.className = `s-head${s.over ? " over" : ""}`;
      h.innerHTML = `<b>${W(s.title)}</b><span>${W(s.note ?? "")}</span>${s.share === undefined ? "" : `<i><u style="width:${Math.min(100, s.share * 100).toFixed(0)}%"></u></i>`}`;
      p.appendChild(h);
      const g = document.createElement("div"); g.className = "s-grid";
      for (const t of s.tiles) {
        const b = btn(`s-slot${t.on ? " on" : ""}${t.dim ? " dim" : ""}`, "", t.go);
        b.innerHTML = `<b>${t.icon}</b><span${/\S{12}/.test(t.name) ? ' style="font-size:9.5px;letter-spacing:-.03em"' : /\S{11}/.test(t.name) ? ' style="font-size:10.5px;letter-spacing:-.02em"' : ""}>${W(t.name)}</span>${t.n > 1 || t.tag ? `<em>${t.tag ?? t.n}</em>` : ""}${t.left !== undefined && t.left < 0.995 ? `<i class="wear${t.left <= 0.2 ? " low" : ""}"><u style="width:${(t.left * 100).toFixed(0)}%"></u></i>` : ""}`; b.setAttribute("aria-label", `${W(t.name)}, ${t.n}`);
        g.appendChild(b);
      }
      for (let i = 0; i < (s.blanks ?? 0); i++) { const e = document.createElement("div"); e.className = "s-slot none"; g.appendChild(e); }
      if (g.children.length) p.appendChild(g); else p.insertAdjacentHTML("beforeend", `<div class='s-none'>${W(s.empty ?? "Empty")}</div>`);
    }
    p.classList.add("on"); p.scrollTop = keep;
  }
  /** the action buttons: the first is the big one */
  actions(list: (Action | null)[]) {
    // the viewer's own Ride button (bikes) takes the big button's place: ours move over beside it
    const ride = document.getElementById("ride");
    if (ride && ride.offsetParent !== null) list = [null as unknown as Action, ...list].slice(0, 2);
    for (const k of [0, 1] as const) {
      const a = list[k] ?? null, b = this.el[k ? "g-act2" : "g-act"]!, was = this.acts[k];
      if (a?.id === was?.id && a?.label === was?.label && a?.icon === was?.icon) continue;
      this.acts[k] = a;
      b.classList.toggle("on", !!a);
      if (a) b.innerHTML = `<b>${a.icon}</b>${W(a.label)}`;
      else if (this.holding === was?.id) this.holding = null;
    }
  }
  /** a land with weapons in it: the guard button (J on a keyboard), and the card of what you are fighting */
  arm() {
    if (this.el["g-guard"]) return;
    const mk = (id: string, tag: string) => { const e = document.createElement(tag); e.id = id; document.body.appendChild(e); this.el[id] = e; return e; }, signal = this.off.signal;
    mk("g-foe", "div").classList.add("g-glass");
    const guard = mk("g-guard", "button"), hold = (on: boolean) => { this.guarding = on; guard.classList.toggle("held", on); };
    guard.className = "g-btn"; guard.innerHTML = "<b>🛡️</b>Guard";
    guard.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); guard.setPointerCapture(e.pointerId); hold(true); });
    guard.addEventListener("pointerup", () => hold(false)); guard.addEventListener("pointercancel", () => hold(false));
    addEventListener("keydown", (e) => { if (e.code === "KeyJ" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && this.guardOn && !(e.target as HTMLElement)?.closest?.("input,textarea")) hold(true); }, { signal });
    addEventListener("keyup", (e) => { if (e.code === "KeyJ") hold(false); }, { signal });
    addEventListener("blur", () => hold(false), { signal });
  }
  /** a land where you can crouch: its button (C on a keyboard), and how much what is near has noticed of you */
  sneak(press: () => void) {
    if (this.el["g-crouch"]) return;
    const mk = (id: string, tag: string) => { const e = document.createElement(tag); e.id = id; document.body.appendChild(e); this.el[id] = e; return e; };
    mk("g-noticed", "div").classList.add("g-glass");
    const b = mk("g-crouch", "button"); b.className = "g-btn"; b.innerHTML = "<b>🦵</b><span>Crouch</span>";
    b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); press(); });
    addEventListener("keydown", (e) => { if (e.code === "KeyC" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && this.crouchOn && !(e.target as HTMLElement)?.closest?.("input,textarea")) press(); }, { signal: this.off.signal });
  }
  private crouchOn = false; private noticedWas = "";
  crouch(on: boolean, low: boolean) {
    const b = this.el["g-crouch"]!; this.crouchOn = on; b.classList.toggle("on", on);
    if (b.classList.contains("low") !== low) { b.classList.toggle("low", low); b.querySelector("span")!.textContent = low ? "Stand" : "Crouch"; }
  }
  noticed(n: { icon: string; name: string; heed: number; gone: boolean; says?: string } | null) {
    const how = !n ? "" : n.gone ? "gone" : n.heed > 0.25 ? "wary" : "calm", k = n ? `${n.icon}${n.name}${n.says ?? ""}${how}${Math.ceil(n.heed * 25)}` : ""; if (k === this.noticedWas) return;
    this.noticedWas = k; const e = this.el["g-noticed"]!; e.className = `g-glass ${n ? "on" : ""} ${how}`;
    if (n) e.innerHTML = `${n.icon} ${W(n.says ?? (how === "gone" ? `The ${n.name} is off!` : how === "wary" ? `The ${n.name} is listening: keep still` : `The ${n.name} hasn't noticed you`))}<i><u style="width:${n.gone ? 100 : (n.heed * 100).toFixed(0)}%"></u></i>`;
  }
  /** a controller's guard and crouch buttons: the same as a thumb on theirs, when they are there */
  pressGuard(down: boolean) { if (!this.el["g-guard"] || (down && !this.guardOn)) return; this.guarding = down; this.el["g-guard"].classList.toggle("held", down); }
  get canCrouch() { return this.crouchOn; }
  /** the guard button is held down */
  guarding = false;
  private guardOn = false; private foeWas = "";
  /** the guard button: with a weapon out */
  guard(on: boolean) { if (on === this.guardOn) return; this.guardOn = on; this.el["g-guard"]!.classList.toggle("on", on); if (!on) { this.guarding = false; this.el["g-guard"]!.classList.remove("held"); } }
  /** what you are fighting and how whole it is (0..1); `open`: it reels, and the next blow counts double */
  foe(f: { icon: string; name: string; left: number } | null, open = false) {
    const k = f ? `${f.icon}${f.name}${Math.ceil(f.left * 50)}${open}` : ""; if (k === this.foeWas) return;
    this.foeWas = k; const e = this.el["g-foe"]!; e.classList.toggle("on", !!f); e.classList.toggle("open", open);
    if (f) e.innerHTML = `${f.icon} ${W(f.name)}<i><u style="width:${Math.max(2, f.left * 100).toFixed(0)}%"></u></i>`;
  }
  /** the jump button rolls you clear while danger is near */
  dodge(on: boolean) { const b = document.getElementById("jump"); if (b && b.classList.contains("dodge") !== on) { b.classList.toggle("dodge", on); b.textContent = on ? "Dodge" : "Jump"; } }
  private gripWas = "";
  /** your breath while climbing: a ring beside you, that goes when it is full again; and the jump button leaps, or lets go */
  grip(c: { left: number; blown: boolean; on: boolean } | null) {
    const k = c ? `${Math.ceil(c.left * 200)}${c.blown}${c.on}` : ""; if (k === this.gripWas) return; this.gripWas = k;
    const e = this.el["g-grip"]!, b = document.getElementById("jump"), on = !!c?.on;
    e.classList.toggle("on", !!c); e.classList.toggle("low", !!c && (c.blown || c.left < 0.25)); if (c) e.style.setProperty("--left", c.left.toFixed(3));
    if (b && b.classList.contains("leap") !== on) { b.classList.toggle("leap", on); b.textContent = on ? "Leap" : "Jump"; }
  }
  private windWas = "";
  /** a horse's wind (0..1) while you have its reins, and the jump button that spurs it to a gallop (null: on your own feet) */
  breath(w: { left: number; on: boolean; blown: boolean } | null) {
    const k = w ? `${Math.ceil(w.left * 100)}${w.on}${w.blown}` : ""; if (k === this.windWas) return;
    const was = this.windWas; this.windWas = k; const b = document.getElementById("jump"), e = this.el["g-breath"]!, low = !!w && (w.blown || w.left < 0.2);
    if (!w || !was) { document.body.classList.toggle("g-reins", !!w); if (b) { b.classList.remove("dodge"); b.textContent = w ? "Gallop" : "Jump"; } }
    b?.classList.toggle("gallop", !!w?.on); b?.classList.toggle("blown", !!w?.blown); b?.classList.toggle("low", low);
    if (w) { b?.style.setProperty("--wind", w.left.toFixed(2)); (e.querySelector("b") as HTMLElement).style.width = `${w.left * 100}%`; e.classList.toggle("low", low); }
  }
  private aimWas = "";
  /** the bow's mark in the middle of the view: how far it is drawn (0..1; null: none), and whether an animal is in it */
  aim(drawn: number | null, on = false, off: readonly [number, number] = [0, 0]) {
    { const e = this.el["g-aim"]!, t = off[0] || off[1] ? `translate(${(off[0] * innerWidth / 2).toFixed(1)}px,${(-off[1] * innerHeight / 2).toFixed(1)}px)` : ""; if (e.style.transform !== t) e.style.transform = t; }
    const k = drawn === null ? "" : `${drawn.toFixed(2)}${on}`;
    if (k === this.aimWas) return;
    this.aimWas = k;
    const e = this.el["g-aim"]!; e.classList.toggle("on", drawn !== null); e.classList.toggle("hot", on); e.classList.toggle("full", drawn === 1);
    if (drawn !== null) { const r = e.firstElementChild as HTMLElement; r.style.transform = `scale(${1 - 0.62 * drawn})`; r.style.opacity = drawn ? "1" : "0"; }
  }
  private wayAct: Action | null = null;
  /** the button for the door or the ship's ladder here (null: none); it never takes an action button's place */
  way(a: Action | null) {
    if (a?.id === this.wayAct?.id && a?.label === this.wayAct?.label) return;
    this.wayAct = a;
    const b = this.el["g-way"]!; b.classList.toggle("on", !!a);
    if (a) b.innerHTML = `<b>${a.icon}</b>${W(a.label)}`;
  }
  /** press it: false when there is none */
  pressWay() { if (!this.wayAct) return false; this.pressed = this.wayAct.id; return true; }
  take() { const p = this.pressed; this.pressed = null; return p; }

  hunger(v: number) {
    const h = this.el["g-hunger"]!; (h.querySelector("b") as HTMLElement).style.width = `${Math.max(0, Math.min(100, v))}%`;
    h.classList.toggle("low", v < 25);
  }
  /** the bars were tapped */
  onVitals: () => void = () => {};
  private vit: number[] = [];
  /** health, food, water and sleep (0..100), and under what each is low */
  vitals(v: readonly number[], low: number) {
    v.forEach((x, i) => {
      const n = Math.max(0, Math.min(100, Math.ceil(x))); if (n === this.vit[i]) return; this.vit[i] = n;
      const s = this.el["g-vit"]!.children[i] as HTMLElement; (s.querySelector("b") as HTMLElement).style.width = `${n}%`; s.classList.toggle("low", n < low);
      if (!i) this.el["g-woe"]!.classList.toggle("on", n < 34);
    });
  }
  /** how hurt you are: hearts under the bars while any is lost (null: whole again) */
  hearts(left: number | null, of = 3) {
    let e = document.getElementById("g-hearts");
    if (left === null) { e?.remove(); return; }
    if (!e) { e = document.createElement("div"); e.id = "g-hearts"; e.style.cssText = "font-size:19px;letter-spacing:2px;padding:4px 2px;filter:drop-shadow(0 1px 2px #0008)"; this.el["g-jobs"]!.before(e); }
    const t = "❤️".repeat(Math.ceil(left)) + "🖤".repeat(Math.max(0, of - Math.ceil(left))); if (e.textContent !== t) e.textContent = t;
  }
  /** the edges of the screen flash red */
  ouch() {
    const e = document.createElement("div"); e.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5;box-shadow:inset 0 0 90px 30px #c0281ecc;transition:opacity .7s"; document.body.append(e);
    requestAnimationFrame(() => requestAnimationFrame(() => (e.style.opacity = "0"))); setTimeout(() => e.remove(), 900);
  }
  private goalAt: { icon: string; cost: number } | null = null; private purse = 0;
  /** the purse, and how far it is toward the next upgrade (the bar under it; tap it for the upgrade path) */
  coins(n: number) {
    const c = this.el["g-coins"]!, g = this.goalAt, have = Math.floor(n);
    const t = `🪙 ${have}` + (g ? `<small> / ${g.cost} ${g.icon}</small><i><u style="width:${Math.min(100, (100 * have) / Math.max(1, g.cost)).toFixed(1)}%"></u></i>` : "");
    if (c.innerHTML === t) return;
    const up = have > this.purse; this.purse = have;
    c.innerHTML = t; c.classList.toggle("ready", !!g && have >= g.cost);
    if (up) { c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); }
  }
  /** the next upgrade to save for (null: nothing left to buy) */
  goal(g: { icon: string; cost: number } | null) {
    if (g?.icon === this.goalAt?.icon && g?.cost === this.goalAt?.cost) return;
    this.goalAt = g; this.coins(this.purse);
  }
  /** the coins were tapped */
  onCoins: () => void = () => {};
  /** the clock and weather chip was tapped */
  onSky: () => void = () => {};
  onGuide: () => void = () => {};
  private guided = "";
  /** where you are bound: what to do there, which way (rad, 0: straight on; null: no arrow), how far, and the seconds left */
  guide(g: { icon: string; text: string; turn: number | null; far: string; left?: number } | null) {
    const e = this.el["g-guide"]!, say = g ? `${g.icon}|${g.text}|${g.far}|${g.left === undefined ? "" : Math.ceil(g.left)}|${g.turn === null}` : "";
    if (say !== this.guided) {
      this.guided = say; document.body.classList.toggle("g-guided", !!g); if (!g) return;
      const [icon, text, arrow, far, left] = [...e.children] as HTMLElement[];
      icon!.textContent = g.icon; text!.textContent = W(g.text); arrow!.style.display = g.turn === null ? "none" : ""; far!.textContent = g.far;
      left!.textContent = g.left === undefined ? "" : `⏳ ${Math.floor(Math.ceil(g.left) / 60)}:${String(Math.ceil(g.left) % 60).padStart(2, "0")}`; left!.classList.toggle("low", (g.left ?? 99) < 20);
    }
    if (g && g.turn !== null) (e.children[2] as HTMLElement).style.transform = `rotate(${g.turn.toFixed(2)}rad)`;
  }
  /** the clock and the weather, and the needs the clothes don't meet (🥶 💧) */
  sky(icon: string, clock: string, needs: string) {
    const e = this.el["g-sky"]!, a = e.firstElementChild as HTMLElement, b = e.lastElementChild as HTMLElement, t = `${icon} ${clock}`;
    if (a.textContent !== t) a.textContent = t;
    if (b.textContent !== needs) b.textContent = needs;
  }
  /** fade to black with a few words over it (passing out), or back (null) */
  faint(html: string | null) {
    const f = this.el["g-faint"]!;
    if (html !== null) f.innerHTML = `<div>${W(html)}</div>`;
    f.classList.toggle("on", html !== null);
  }
  /** the chips under the bars: what is cooking (and how long it has left), a contest you are fishing */
  jobs(list: { icon: string; name: string; left: number; text?: string }[]) {
    const html = list.map((j) => `<span>${j.icon} ${j.name} ${j.text ?? `${Math.ceil(j.left)}s`}</span>`).join("");
    if (this.el["g-jobs"]!.innerHTML !== html) this.el["g-jobs"]!.innerHTML = html;
  }
  /** what was said lately, newest first, for the menu's list */
  readonly heard: { text: string; at: number }[] = [];
  private lines: { text: string; till: number }[] = [];
  /** up to two messages at once: one that has not had its time yet moves up a line for the next */
  private sayBoth(text: string, secs: number) {
    const now = performance.now(), t = W(text), old = this.lines.find((l) => l.text === t);
    if (old) old.till = Math.max(old.till, now + secs * 1000);
    else { this.lines = [...this.lines.filter((l) => l.till > now + 250), { text: t, till: now + secs * 1000 }].slice(-2); }
    if (this.heard[0]?.text !== t) { this.heard.unshift({ text: t, at: now }); this.heard.length = Math.min(30, this.heard.length); } else this.heard[0].at = now;
    const draw = () => {
      const s = this.el["g-say"]; clearTimeout(this.sayT); if (!s) return;
      const n = performance.now(), l = this.lines.filter((x) => x.till > n);
      s.classList.toggle("on", l.length > 0); if (!l.length) { this.lines = []; return; } // (the words stay while it fades)
      if (l.length !== this.lines.length || old === undefined || !s.childElementCount) { this.lines = l; s.replaceChildren(...l.map((x) => Object.assign(document.createElement("p"), { textContent: x.text }))); }
      this.sayT = window.setTimeout(draw, Math.min(...l.map((x) => x.till)) - n + 5);
    };
    draw();
  }
  say(text: string, secs = 1.6) {
    if (setting.wayfind) { this.sayBoth(text, secs); return; }
    const s = this.el["g-say"]!; s.textContent = W(text); s.classList.add("on");
    clearTimeout(this.sayT); this.sayT = window.setTimeout(() => s.classList.remove("on"), secs * 1000);
  }
  /** the wind dial while sailing: the arrow shows where the wind blows (up = the way you look), the bar how far the sail is hauled in */
  wind(rel: number | null, irons = false, sheet = 0) {
    const w = this.el["g-wind"]!;
    if (rel === null) { if (w.classList.contains("on")) w.classList.remove("on"); return; }
    w.classList.add("on"); w.classList.toggle("irons", irons);
    (w.querySelector("i") as HTMLElement).style.transform = `rotate(${rel.toFixed(3)}rad)`;
    (w.querySelector("u") as HTMLElement).style.width = `${Math.round(sheet * 100)}%`;
    (w.querySelector("span") as HTMLElement).textContent = irons ? "IN IRONS" : "WIND";
  }
  tug(on: boolean) { this.el["g-tug"]!.classList.toggle("on", on); }
  caught(icon: string, name: string, sub: string) {
    const c = this.el["g-catch"]!; c.innerHTML = `<b>${icon}</b>${name}<small>${sub}</small>`; c.classList.add("on");
    setTimeout(() => c.classList.remove("on"), 2200);
  }

  /** a new rank: a card at the top of the screen, over any open panel */
  rankUp(icon: string, name: string, lines: string[]) {
    const c = this.el["g-rank"]!; c.innerHTML = `<b>${icon}</b><div>${name}${lines.map((l) => `<small>${l}</small>`).join("")}</div>`; c.classList.add("on");
    clearTimeout(this.rankT); this.rankT = window.setTimeout(() => c.classList.remove("on"), 5500);
  }
  private rankT = 0;

  /**
   * The response circle: a ring closes in on the circle; tap (anywhere on it) as they meet. It sits where the right
   * thumb is for the hook, and moves about for each pull while reeling.
   */
  circle(o: { where: "hook" | "reel"; secs: number; done: (g: Grade) => void }) {
    const c = this.el["g-circle"]!;
    const x = o.where === "hook" ? 0.66 : 0.42 + Math.random() * 0.34, y = o.where === "hook" ? 0.5 : 0.36 + Math.random() * 0.3;
    c.style.left = `${x * innerWidth}px`; c.style.top = `${y * innerHeight}px`;
    c.className = "on"; (c.querySelector(".w") as HTMLElement).textContent = o.where === "hook" ? (document.body.classList.contains("kb-on") ? "CLICK!" : "TAP!") : "";
    this.circleDone = o.done; this.circleT0 = performance.now(); this.circleSecs = o.secs;
    const r = c.querySelector(".r") as HTMLElement;
    cancelAnimationFrame(this.circleRaf);
    const tick = () => {
      if (!this.circleDone) return;
      const s = this.ringScale();
      r.style.transform = `scale(${s})`;
      if (s <= 0.55) { this.finish("miss"); return; }
      this.circleRaf = requestAnimationFrame(tick);
    };
    tick();
  }
  /** the closing ring: 2.6 times the circle at the start, the circle's size at 80% of the time */
  private ringScale() { const k = (performance.now() - this.circleT0) / 1000 / this.circleSecs; return 2.6 - k * 2.0; }
  private answer() {
    if (!this.circleDone) return;
    const off = Math.abs(this.ringScale() - 1);
    this.finish(off < 0.14 ? "perfect" : off < 0.36 ? "good" : "miss");
  }
  private finish(g: Grade) {
    const c = this.el["g-circle"]!, done = this.circleDone;
    this.circleDone = null; cancelAnimationFrame(this.circleRaf);
    c.classList.add(g); (c.querySelector(".w") as HTMLElement).textContent = g === "perfect" ? "Perfect!" : g === "good" ? "Good" : "Miss";
    setTimeout(() => { if (!this.circleDone) c.className = ""; }, 380);
    done?.(g);
  }
  cancelCircle() { this.circleDone = null; cancelAnimationFrame(this.circleRaf); this.el["g-circle"]!.className = ""; }
  get circling() { return !!this.circleDone; }

  /** a panel from the bottom: a title and rows (icon, name, a line under it, one button) */
  panel(title: string, rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] | null, tabs?: { label: string; on: boolean; go: () => void }[]) {
    const p = this.el["g-panel"]!;
    if (!rows) { p.classList.remove("on"); return; }
    const keep = this.frame(title, tabs);
    if (!rows.length) p.insertAdjacentHTML("beforeend", "<div class='g-row'>Nothing here yet. Fish, pick and harvest to fill your bag.</div>");
    for (const r of rows) {
      const d = document.createElement("div"); d.className = "g-row";
      d.innerHTML = `<div class="ic">${r.icon}</div><div class="nm">${W(r.name)}<small>${W(r.sub)}</small></div>`;
      if (r.btn) {
        const b = document.createElement("button"); b.textContent = W(r.btn); b.disabled = !r.ok;
        b.addEventListener("click", (e) => { e.stopPropagation(); r.go(); });
        d.appendChild(b);
      }
      p.appendChild(d);
    }
    p.classList.add("on"); p.scrollTop = keep;
  }
  /**
   * Mixing a dish (game/cook.ts): a card with what it will be and the Cook button, which stays in view, then a tile for
   * each thing that can go in. A tap on a tile puts one more in; its − takes one out.
   */
  mix(title: string, tabs: { label: string; on: boolean; go: () => void }[], v: MixView) {
    const p = this.el["g-panel"]!, keep = this.frame(title, tabs);
    const btn = (cls: string, text: string, go: () => void, ok = true) => {
      const b = document.createElement("button"); b.className = cls; b.textContent = text; b.disabled = !ok;
      b.addEventListener("click", (e) => { e.stopPropagation(); go(); });
      return b;
    };
    const card = document.createElement("div"); card.className = "m-card";
    card.innerHTML = `<div class="g-row"><div class="ic">${v.icon}</div><div class="nm">${v.name}<small>${v.sub}</small></div></div>`;
    card.firstElementChild!.appendChild(btn("", v.btn, v.cook, v.ok));
    const quick = document.createElement("div"); quick.className = "m-quick";
    quick.append(btn("", "One of everything", v.all, v.items.some((i) => i.n < 1)), btn("", "Clear", v.clear, v.items.some((i) => i.n > 0)));
    const grid = document.createElement("div"); grid.className = "m-grid";
    for (const i of v.items) {
      const t = document.createElement("div"); t.className = `m-tile${i.n ? " in" : ""}`;
      const add = btn("add", "", i.add, i.n < i.have);
      add.innerHTML = `<b>${i.icon}</b><span>${i.name}</span><small>${i.n ? `${i.n} in · ` : ""}${i.have - i.n} left</small>`;
      add.setAttribute("aria-label", `Add ${i.name}`);
      t.appendChild(add);
      if (i.n) { const less = btn("less", "−", i.less); less.setAttribute("aria-label", `Take out ${i.name}`); t.appendChild(less); }
      grid.appendChild(t);
    }
    p.append(card, quick, grid);
    if (!v.items.length) p.insertAdjacentHTML("beforeend", "<div class='g-row'>Nothing to cook yet. Fish, pick and harvest to fill your bag.</div>");
    p.classList.add("on"); p.scrollTop = keep;
  }
  /** a conversation: who is talking, what they say, and the answers you can tap (each one big enough for a thumb) */
  talk(title: string, who: { icon: string; name: string }, text: string, answers: { label: string; go: () => void }[]) {
    const p = this.el["g-panel"]!;
    this.frame(title);
    p.classList.add("talk");
    const say = document.createElement("div"); say.className = "t-say";
    say.innerHTML = `<div class="who">${who.icon}</div><div class="bub"><b></b><span></span></div>`;
    (say.querySelector("b") as HTMLElement).textContent = who.name; (say.querySelector("span") as HTMLElement).textContent = W(text);
    const ans = document.createElement("div"); ans.className = "t-ans";
    for (const a of answers) {
      const b = document.createElement("button"); b.textContent = W(a.label);
      b.addEventListener("click", (e) => { e.stopPropagation(); a.go(); });
      ans.appendChild(b);
    }
    p.append(say, ans);
    p.classList.add("on"); p.scrollTop = 0;
  }
  /** the panel's title bar and tabs, emptied; returns the scroll to keep (the same panel, redrawn, stays put) */
  private frame(title: string, tabs?: { label: string; on: boolean; go: () => void }[]) {
    const p = this.el["g-panel"]!;
    const key = title.replace(/[\d,]+/g, ""), keep = p.classList.contains("on") && p.dataset.key === key ? p.scrollTop : 0;
    p.dataset.key = key; p.classList.remove("talk");
    p.innerHTML = `<h3><span>${W(title)}</span><button aria-label="Close">✕</button></h3>`;
    (p.querySelector("h3 button") as HTMLElement).addEventListener("click", (e) => { e.stopPropagation(); p.classList.remove("on"); this.onClose(); });
    if (tabs?.length) {
      const t = document.createElement("div"); t.className = "tabs";
      for (const tb of tabs) {
        const b = document.createElement("button"); b.textContent = W(tb.label); if (tb.on) b.className = "on";
        b.addEventListener("click", (e) => { e.stopPropagation(); tb.go(); });
        t.appendChild(b);
      }
      p.appendChild(t);
    }
    return keep;
  }
  /**
   * The upgrades: a card with the next goal, then the shared start, the three paths (each with your rank on it) and your
   * home, folded up but for one. Unfolded: what the ranks add, and the steps on a line (done, next, open, locked), what
   * each opens up, where it's bought and a Buy button when you are there.
   */
  path(title: string, v: PathView, tabs?: { label: string; on: boolean; go: () => void }[]) {
    const p = this.el["g-panel"]!, keep = this.frame(title, tabs);
    const sum = document.createElement("div"); sum.className = "p-sum";
    const n = v.next;
    sum.innerHTML = `<div class="big">${n?.icon ?? "🏝"}</div><div class="tx"><b>${n ? `Next: ${n.name}` : v.share >= 1 ? "Every upgrade is yours ✨" : "Rank up for more"}</b>`
      + `<small>${n ? (n.cost <= v.coins ? "You can afford it!" : `${n.cost - v.coins} 🪙 to go`) : v.share >= 1 ? "" : "Fish, farm or trade: what's left opens with your ranks"}</small>`
      + `<div class="p-bar"><u style="width:${(v.share * 100).toFixed(1)}%"></u></div></div>`;
    p.appendChild(sum);
    v.chapters.forEach((c) => {
      const h = document.createElement("button"), r = c.rank; h.className = `p-ch ${c.state}${c.open ? " open" : ""}`; h.setAttribute("aria-expanded", String(c.open));
      h.innerHTML = `<div class="n">${c.icon}</div><div class="t">${c.title}${r ? ` · <i>${r.name}</i>` : ""}<small>${W(r ? r.to : c.blurb)}</small>${r ? `<div class="p-rk"><u style="width:${(r.share * 100).toFixed(1)}%"></u></div>` : ""}</div>`
        + `<div class="c">${c.state === "done" ? "✓" : `${c.have}/${c.all}`}<span>${c.open ? "▾" : "▸"}</span></div>`;
      h.addEventListener("click", (e) => { e.stopPropagation(); c.toggle(); });
      p.appendChild(h);
      if (!c.open) return;
      if (r) {
        const d = document.createElement("div"); d.className = "p-ad";
        d.innerHTML = `<b>${W(c.blurb)}</b>${r.adds.map((a) => `<div class="${a.got ? "got" : ""}">${a.got ? "✓" : "🔒"} ${a.text}<small>${a.name}</small></div>`).join("")}`;
        p.appendChild(d);
      }
      for (const st of c.steps) {
        const d = document.createElement("div"); d.className = `p-st ${st.state}`;
        const sub = st.state === "own" ? "✓ Yours" : st.state === "locked" ? `🔒 ${st.note}` : `${st.cost} 🪙${st.note ? ` · ${st.note}` : ""}`;
        d.innerHTML = `<div class="hd"><div class="ic">${st.icon}</div><div class="nm">${st.name}<small>${sub}</small></div></div>`
          + `<ul>${st.unlocks.map((u) => `<li>${W(u)}</li>`).join("")}</ul>`
          + (st.state === "next" || st.state === "open" ? `<div class="where">📍 ${W(st.where)}</div>` : "")
          + (st.state === "next" && st.cost > v.coins ? `<div class="go"><u style="width:${((100 * v.coins) / Math.max(1, st.cost)).toFixed(1)}%"></u></div>` : "");
        if (st.btn) {
          const b = document.createElement("button"); b.textContent = st.btn; b.disabled = !st.ok;
          b.addEventListener("click", (e) => { e.stopPropagation(); st.go(); });
          d.querySelector(".hd")!.appendChild(b);
        }
        p.appendChild(d);
      }
    });
    p.insertAdjacentHTML("beforeend", `<div class="p-end">Sell fish, food and jars at a market to earn coins. Tap 🪙 any time to see this.</div>`);
    p.classList.add("on"); p.scrollTop = keep;
  }
  /** the badge was tapped */
  onRank: () => void = () => {};
  private badged = "";
  /** your rank, on the screen all the time (null: this land shows none) */
  badge(r: { icon: string; name: string; share: number } | null) {
    const say = r ? `${r.icon}|${r.name}|${r.share.toFixed(2)}` : ""; if (say === this.badged) return;
    const up = !!r && !!this.badged && this.badged.split("|")[0] === r.icon && this.badged.split("|")[1] !== r.name; this.badged = say;
    document.body.classList.toggle("g-ranked", !!r); if (!r) return;
    const e = this.el["g-badge"]!, [icon, name, bar] = [...e.children] as HTMLElement[];
    icon!.textContent = r.icon; name!.textContent = r.name; (bar!.firstElementChild as HTMLElement).style.width = `${(r.share * 100).toFixed(0)}%`; e.setAttribute("aria-label", `Your rank: ${r.name}. Open the road maps`);
    if (up) { e.classList.remove("up"); void e.offsetWidth; e.classList.add("up"); }
  }
  /**
   * The road maps. First all of them as cards: what you are on each, how far along, and what comes next. Then one at a time,
   * from the bottom rank to the top: what each takes, gives and opens, and where you are.
   */
  roads(v: RoadsView) {
    const p = this.el["g-panel"]!, r = v.pick, keep = this.frame(r ? `${r.icon} ${r.title}` : "🎖️ Ranks & road maps");
    const el = (tag: string, cls: string, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
    const tap = (e: HTMLElement, go: () => void) => { e.addEventListener("click", (ev) => { ev.stopPropagation(); go(); }); return e; };
    const dots = (o: Road) => `<div class="r-dots" role="img" aria-label="${o.at} of ${o.of}">${Array.from({ length: o.of }, (_, i) => `<i><u style="width:${i < o.at ? 100 : i === o.at ? (o.share * 100).toFixed(0) : 0}%"></u></i>`).join("")}</div>`;
    if (!r) {
      if (v.next) p.appendChild(tap(el("div", "p-sum", `<div class="big">${v.next.icon}</div><div class="tx"><b>Next to buy: ${W(v.next.name)}</b><small>${W(v.next.note)}</small><div class="p-bar"><u style="width:${(v.next.share * 100).toFixed(0)}%"></u></div></div>`), v.next.go));
      let group = "";
      for (const o of v.roads) {
        if (o.group !== group) p.appendChild(el("div", "r-h", W(group = o.group)));
        p.appendChild(tap(el("button", `r-card${o.id === v.shown ? " on" : ""}`, `<div class="n">${o.icon}</div><div class="t">${W(o.title)}<b>${W(o.rank)}</b>${dots(o)}<em>${W(o.left)}${o.open ? ` · ${o.open} open to you` : ""}</em></div><div class="c">▸</div>`), () => v.go(o.id)));
      }
      p.appendChild(el("div", "p-end", "The one with the gold edge is on your screen. Tap the badge under your tools any time to come here."));
      p.classList.add("on"); p.scrollTop = keep; return;
    }
    const bar = el("div", "r-back"), on = v.shown === r.id;
    bar.append(tap(Object.assign(el("button", "", W("↩️ All road maps"))), () => v.go(null)), tap(el("button", on && v.pinned ? "on" : "", on && v.pinned ? "✓ On screen" : "Keep on screen"), () => v.pin(r.id))); p.appendChild(bar);
    p.appendChild(el("div", "p-sum", `<div class="big">${r.icon}</div><div class="tx"><b>${W(r.rank)}</b><small>${W(r.left)}</small>${dots(r)}</div>`));
    p.appendChild(el("div", "r-how", `<b>${r.stops.length ? "How you move up" : "What these are"}</b>${r.how.map((h) => `<div>${W(h)}</div>`).join("")}`));
    const item = (i: RoadItem) => {
      const e = el("div", `r-it ${i.state}`, `<div class="ic">${i.icon}</div><div class="tx"><b>${W(i.name)}</b> <em>${i.state === "own" ? "✓ Yours" : `${i.state === "locked" ? "🔒 " : ""}${W(i.note)}`}</em><br>${i.does.map(W).join(" · ")}${i.where && i.state !== "own" ? `<i>📍 ${W(i.where)}</i>` : ""}</div>`);
      if (i.btn) { const b = tap(el("button", "", W(i.btn)), i.go!) as HTMLButtonElement; b.disabled = !i.ok; e.appendChild(b); }
      return e;
    };
    for (const s of r.stops) {
      const d = el("div", `r-stop ${s.state}`, `<div class="hd"><span>${W(s.name)}</span><small>${W(s.need)}</small></div>${s.state === "here" ? `<div class="r-you">You are here</div>` : ""}`);
      if (s.state === "next") d.appendChild(el("div", "r-go", `${W(r.left)}<i><u style="width:${(r.share * 100).toFixed(0)}%"></u></i>`));
      if (s.gives.length) d.appendChild(el("ul", "", s.gives.map((g) => `<li>${W(g)}</li>`).join("")));
      const own = s.items.filter((i) => i.state === "own"); // (what is yours already takes a line; the rest say what they are for)
      if (own.length) d.appendChild(el("div", "r-got", own.map((i) => `✓ ${i.icon} ${W(i.name)}`).join(" · ")));
      for (const i of s.items) if (i.state !== "own") d.appendChild(item(i));
      p.appendChild(d);
    }
    if (r.more?.items.length) { if (r.more.title) p.appendChild(el("div", "r-h", W(r.more.title))); for (const i of r.more.items) p.appendChild(item(i)); }
    p.classList.add("on"); p.scrollTop = keep;
  }
  /** the tools slot was tapped (open the tray), or the seed chip beside it (the next seed) */
  onTool: () => void = () => {};
  /** the other hand's tile */
  onOff: () => void = () => {};
  onSeed: () => void = () => {};
  private handsWas = "";
  /** two hands: which one the tool's own tile is, whether that is in use, whether it takes both, and what is in the other */
  hands(v: { side: "left" | "right"; lit: boolean; both: boolean; off: { icon: string; name: string } | null; /** how much is left in a worn weapon, in each */ left?: number; offLeft?: number }) {
    const bar = (b: HTMLElement, l?: number) => { let w = b.querySelector(".wear") as HTMLElement | null; if (!w) { w = document.createElement("i"); w.className = "wear"; w.innerHTML = "<u></u>"; b.appendChild(w); } w.style.display = l === undefined ? "none" : ""; if (l !== undefined) { w.classList.toggle("low", l <= 0.2); (w.firstChild as HTMLElement).style.width = `${Math.max(0, Math.min(1, l)) * 100}%`; } };
    const k = JSON.stringify(v); if (k === this.handsWas) return; this.handsWas = k;
    const e = this.el["g-tool"]!, off = e.querySelector(".off") as HTMLElement, slot = e.querySelector(".slot") as HTMLElement, put = (b: HTMLElement, c: string, t: string) => { (b.querySelector(c) as HTMLElement).textContent = t; };
    e.classList.toggle("two", !v.both); e.classList.toggle("both", v.both); e.classList.toggle("left", v.side === "left"); slot.classList.toggle("lit", v.lit); bar(slot, v.left); bar(off, v.offLeft); off.classList.toggle("none", !v.off);
    put(slot, ".h", v.side === "left" ? "L" : "R"); put(off, ".h", v.side === "left" ? "R" : "L"); put(off, ".i", v.off?.icon ?? "✋"); put(off, "small", v.off?.name ?? "");
    off.setAttribute("aria-label", `${v.side === "left" ? "Right" : "Left"} hand: ${v.off?.name ?? "empty"}`);
  }
  private slotWas = "";
  /** the tool in hand: its icon and name, a badge (water left in the can, seeds), and the seed chip (trowel only) */
  toolSlot(icon: string, name: string, badge = "", low = false, seed = "") {
    const k = `${icon}|${name}|${badge}|${low}|${seed}`;
    if (k === this.slotWas) return;
    this.slotWas = k;
    const e = this.el["g-tool"]!;
    (e.querySelector(".i") as HTMLElement).textContent = icon;
    (e.querySelector("small") as HTMLElement).textContent = name;
    const b = e.querySelector(".badge") as HTMLElement; b.textContent = badge; b.classList.toggle("no", low);
    (e.querySelector(".seed") as HTMLElement).textContent = seed;
  }
  /** the tray of tools you own (null: shut); a line at the foot says what else there is to find */
  tray(list: { icon: string; name: string; use: string; key?: number; on: boolean; go: () => void }[] | null, more = "", tabs?: { label: string; on: boolean; go: () => void }[]) {
    const t = this.el["g-tray"]!;
    if (!list) { t.classList.remove("on"); return; }
    t.replaceChildren(); t.classList.toggle("hands", !!tabs); t.scrollTop = 0;
    if (tabs) { const d = document.createElement("div"); d.className = "tabs"; for (const it of tabs) { const b = document.createElement("button"); b.textContent = it.label; if (it.on) b.className = "on"; b.addEventListener("click", (e) => { e.stopPropagation(); it.go(); }); d.appendChild(b); } t.appendChild(d); }
    for (const it of list) {
      const b = document.createElement("button"); if (it.on) b.className = "on";
      b.innerHTML = `<b>${it.icon}</b><span>${it.name}<small>${W(it.use)}</small></span>${it.key && it.key < 10 ? `<em>${it.key}</em>` : ""}`;
      b.addEventListener("click", (e) => { e.stopPropagation(); it.go(); });
      t.appendChild(b);
    }
    if (more) { const m = document.createElement("div"); m.className = "more"; m.textContent = W(more); t.appendChild(m); }
    t.classList.add("on");
  }
  get trayOpen() { return this.el["g-tray"]!.classList.contains("on"); }
  get panelOpen() { return this.el["g-panel"]!.classList.contains("on"); }
}
