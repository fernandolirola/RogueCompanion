// CSS do painel (design, "Interface"). Texto nunca abaixo de 12 px.
export const CSS = `
:host{--ink:#1F1D26;--slate:#2C2936;--rule:#413C4E;--bone:#EDE6D6;--dust:#A39DAF;--gold:#F2C14E;--good:#6CC57C;--meh:#E3A33B;--bad:#E35D5B;
  --pix:"emerald",system-ui,sans-serif;--body:"Atkinson Hyperlegible",system-ui,sans-serif;
  --win-img:none;--win-e:#C73625;--win-i:#7A3033;--win-c:#362D3E;all:initial}
*{box-sizing:border-box}
.rc{position:fixed;z-index:99999;top:0;right:0;height:100vh;width:340px;background:var(--win-c);border-left:2px solid var(--rule);color:var(--bone);
  font:14px/1.45 var(--body);overflow:auto;container-type:inline-size;scrollbar-color:var(--win-e) var(--win-c)}
.rc.float{top:16px;right:16px;height:560px;width:380px;border:2px solid var(--rule);border-radius:10px;resize:both;min-width:300px;min-height:220px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
.rc.float header{cursor:move}
.rc::-webkit-scrollbar{width:14px}
.rc::-webkit-scrollbar-track{background:var(--win-c);border-left:2px solid var(--win-i)}
.rc::-webkit-scrollbar-thumb{background:var(--win-e);border:3px solid var(--win-c);box-shadow:inset 0 0 0 2px var(--win-i)}
.rc::-webkit-scrollbar-button{display:none}
.grip{position:absolute;left:0;top:0;bottom:0;width:6px;cursor:ew-resize}
.rc.float .grip{display:none}
.top{position:sticky;top:0;z-index:3;background:var(--win-c);border-bottom:2px solid var(--rule)}
header{display:flex;align-items:center;gap:6px;padding:8px 10px 4px;min-width:0}
.logo{font-family:var(--pix);font-size:22px;white-space:nowrap;line-height:1}.logo span{color:var(--gold)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--dust);flex:none}
.dot.on{background:var(--good)}.dot.daily{background:var(--bad)}
.tools{margin-left:auto;display:flex;gap:6px;align-items:center}
.gear{all:unset;cursor:pointer;font-size:16px;width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:var(--dust);border:1px solid var(--rule)}
.gear[aria-expanded="true"]{color:var(--gold);border-color:var(--gold)}
.badge{margin-left:5px;font-size:12px;padding:0 5px;border-radius:999px;background:var(--rule);color:var(--bone)}
.seg{display:flex;border:1px solid var(--rule);border-radius:6px;overflow:hidden}
.seg button{all:unset;cursor:pointer;font-size:14px;width:30px;height:26px;display:grid;place-items:center;color:var(--dust)}
.seg button[aria-pressed="true"]{background:var(--slate);color:var(--bone)}
nav{display:flex;gap:0;padding:0 6px;min-width:0}
nav button{all:unset;cursor:pointer;white-space:nowrap;padding:8px 8px;font-size:13px;color:var(--dust);border-bottom:2px solid transparent;margin-bottom:-2px}
nav button[aria-selected="true"]{color:var(--bone);border-color:var(--gold)}
button:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.opts{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 12px 8px;font-size:12px;color:var(--dust)}
.opts[hidden]{display:none}
.switch{display:flex;align-items:center;gap:8px;cursor:pointer}
.switch input{appearance:none;width:32px;height:18px;border-radius:9px;background:var(--rule);position:relative;cursor:pointer;margin:0}
.switch input::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dust);transition:transform .15s}
.switch input:checked{background:var(--good)}.switch input:checked::after{transform:translateX(14px);background:var(--bone)}
.chip{font-size:12px;padding:2px 8px;border-radius:999px;background:var(--slate);color:var(--dust);display:inline-flex;align-items:center}
.chip::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:var(--dust)}
.chip.on{color:var(--bone)}.chip.on::before{background:var(--good)}
.chip.off::before{background:var(--dust)}.chip.daily::before{background:var(--bad)}
.status{display:flex;flex-wrap:wrap;gap:6px;padding:10px 14px 0}
.dialog{position:absolute;inset:0;background:rgba(15,13,20,.78);display:flex;align-items:center;justify-content:center;padding:16px;z-index:2}
.dialog[hidden]{display:none}
.dialog .box{background:var(--slate);border:2px solid var(--meh);border-radius:8px;padding:14px;max-width:320px}
.dialog h3{margin:0 0 8px;font-size:15px}
.dialog p{margin:0 0 12px;font-size:13px;color:var(--bone)}
.dialog .acts{display:flex;gap:8px;justify-content:flex-end}
.dialog button{all:unset;cursor:pointer;padding:6px 12px;border-radius:6px;font-size:13px;border:1px solid var(--rule)}
.dialog button[data-act=accept]{background:var(--meh);color:#2A2108;border-color:var(--meh)}
section{padding:12px 14px}
h2{font-size:12px;font-weight:700;color:var(--dust);margin:0 0 8px}
.grid{display:grid;grid-template-columns:1fr;gap:8px}
@container (min-width:560px){.grid{grid-template-columns:1fr 1fr}}
.card{background:var(--slate);border-radius:8px;padding:10px 12px}
.frame{border:16px solid transparent;border-image:var(--win-img) 8 fill / 16px round;image-rendering:pixelated;padding:2px 4px}
.who,.meta,.why,.moves,.swap{font-size:12px;color:var(--dust)}
.why b{color:var(--good)}
.move{font-family:var(--pix);font-size:36px;line-height:.9;margin:4px 0 2px}
.name{font-weight:700;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px}
.lv{font-family:var(--pix);color:var(--dust);font-size:22px;font-weight:400;line-height:1}
.types{display:flex;gap:4px;margin:4px 0 6px}
.type{font-size:12px;padding:1px 7px;border-radius:4px;color:#141218;font-weight:700}
.tbadge{image-rendering:pixelated;height:28px;width:64px}
.row{display:flex;align-items:center;gap:10px}
.ic{image-rendering:pixelated;width:42px;height:auto;max-height:57px;object-fit:contain;flex:none}
.ic.sm{width:28px;max-height:38px}
.ic.bob{animation:bob .6s steps(1) infinite}
@keyframes bob{50%{transform:translateY(-2px)}}
.ivs{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-top:8px}
.iv{display:flex;flex-direction:column;align-items:center}
.bar{position:relative;width:100%;height:30px;display:flex;align-items:flex-end}
.bar i{display:block;width:100%;background:var(--dust);border-radius:2px 2px 0 0;min-height:3px}
.bar i.hi{background:var(--good)}.bar i.lo{background:var(--bad)}
.bar em{position:absolute;left:12%;right:12%;height:2px;background:var(--bone)}
.iv b{font-family:var(--pix);font-weight:400;font-size:24px;line-height:1;margin-top:3px}
.iv span{font-size:12px;color:var(--dust)}
.up{color:var(--good)}.up::before{content:"▲";font-size:.5em;vertical-align:.45em;margin-right:2px}
.iv b{white-space:nowrap}
.dexcmp{margin-top:8px;display:grid;gap:3px}.dexcmp .head{display:flex;gap:4px;margin-bottom:2px}.dr{display:flex;align-items:center;gap:6px;background:var(--ink);border-radius:4px;padding:3px 8px;min-height:24px}.dr small{font-size:12px;color:var(--dust);width:68px;flex:none}.dv{font-family:var(--pix);font-size:17px;line-height:1;color:var(--bone);flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 5px}.dv i{font-style:normal;font-family:inherit;font-size:13px}.dv .nup{color:var(--good)}.dv .ndn{color:var(--bad)}.tag{font-family:var(--pix);font-size:13px;line-height:1;padding:2px 5px;border-radius:3px;white-space:nowrap}.tag.new{background:var(--gold);color:#2A2108}.tag.have{color:var(--dust)}.grade{display:inline-flex;gap:2px}.grade i{width:6px;height:10px;background:rgba(163,157,175,.25)}.grade i.on{background:var(--dust)}.grade.g i.on{background:var(--good)}.grade.b i.on{background:var(--bad)}.iv b.perf{color:var(--gold)}.iv b.perf::before{content:"★";font-size:.5em;vertical-align:.45em;margin-right:1px}.duo .dr small{width:auto;flex-basis:100%}.duo .dr{flex-wrap:wrap;row-gap:2px}.duo .dv{flex-basis:100%}.duo .dr .grade{margin-right:auto}
.verdict{font-weight:700;font-size:12px;padding:1px 7px;border-radius:4px;white-space:nowrap}
.verdict.yes{background:var(--gold);color:#2A2108}.verdict.yes::before{content:"★ "}
table{width:100%;border-collapse:separate;border-spacing:3px}
th{font-size:12px;color:var(--dust);font-weight:400;text-align:left;padding:0 4px}
th img{vertical-align:middle;margin-right:4px}
td{padding:4px 6px;border-radius:4px;font-size:13px}
td.m{text-align:center;font-family:var(--pix);font-size:24px;line-height:1;width:70px}
td .u{font-size:12px;color:var(--dust);display:block}
.x2{background:rgba(108,197,124,.22);color:var(--good)}.x1{background:var(--slate);color:var(--dust)}
.xq{background:rgba(227,163,59,.2);color:var(--meh)}.x0{background:rgba(227,93,91,.22);color:var(--bad)}
.hp{height:6px;background:#15131A;border-radius:3px;margin:4px 0 8px;overflow:hidden}
.hp i{display:block;height:100%;transition:width .6s ease-out,background-color .6s}
.bad{color:var(--bad)}
.empty,.msg{padding:24px 14px;color:var(--dust)}
.msg{color:var(--meh)}
.btn{all:unset;cursor:pointer;font-size:13px;padding:5px 10px;border:1px solid var(--rule);border-radius:6px;color:var(--bone)}
.btn[aria-pressed="true"]{background:var(--slate)}
.flash{animation:flash .9s ease-out 1}
@keyframes flash{0%{filter:brightness(1.8)}100%{filter:none}}
.enter{animation:enter .35s ease-out both}
@keyframes enter{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}
.foe-top{display:flex;align-items:baseline;gap:6px;min-width:0}
.foe-top .nm{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.foe-top .verdict{margin-left:auto;align-self:center}
.foe .types{flex-wrap:wrap;align-items:center;margin:5px 0 0}
.foe .dx[data-root]{cursor:pointer}.dx[data-root]:hover{outline:1px solid var(--rule)}
.dx[data-root]:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
.sheet{padding:10px 12px}
.sh-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.hunt-btn[aria-pressed="true"]{color:var(--good);border-color:var(--good)}
.hunt-star{color:var(--good);margin-right:4px}
.sh-head{display:flex;gap:12px;align-items:center;margin-bottom:6px}
.sh-head .ic{width:56px;max-height:72px}
.sh-pct{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px;color:var(--dust)}
.sh-pct .dx-prog{flex:1;height:6px}
.sheet h3{font-size:12px;font-weight:700;color:var(--bone);margin:10px 0 4px}
.ck-group h3{margin-top:12px}
.ck{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.ck li{display:flex;gap:8px;align-items:flex-start;font-size:13px}
.ck .mark{width:16px;flex:none;text-align:center}
.ck li.ok{color:var(--dust)}.ck li.ok .mark{color:var(--good)}
.ck li.no .mark{color:var(--meh)}
.ck small{display:block;font-size:12px;color:var(--dust)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.bm-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.bm-forms{display:flex;flex-wrap:wrap;gap:4px 10px;margin:4px 0}
.reroll{margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--line,#444);font-size:13px}.reroll.yes{border-color:#3fa66b}.reroll.no{opacity:.85}.alert{margin:0 0 10px;padding:8px 12px;border-radius:6px;font-weight:700;font-size:13px}
.alert.shiny{background:rgba(242,193,78,.18);color:var(--gold);border:1px solid var(--gold);animation:glow 1.6s ease-in-out infinite}
.alert.hunt{background:rgba(108,197,124,.15);color:var(--good);border:1px solid var(--good)}
@keyframes glow{50%{box-shadow:0 0 0 3px rgba(242,193,78,.25)}}
@media (prefers-reduced-motion:reduce){.alert.shiny{animation:none}}
.hits{display:flex;gap:14px;font-size:12px;color:var(--dust);margin-top:4px}
.hits b{color:var(--bone)}
.balls{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:8px;font-size:12px;color:var(--bone)}
.ball{display:inline-flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}
.ball img{width:16px;height:16px;image-rendering:pixelated}
.ball.none{opacity:.45}
.tm-h{font-size:12px;font-weight:700;color:var(--bone);margin:0 0 6px}
.tm-h + *{margin-bottom:10px}
.tm-row{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dust);margin-bottom:4px}
.tm-types{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}
.nb.hunt{outline:1px solid var(--good)}
.nb .lv{font-family:inherit;font-size:12px;margin-left:auto}
.reasons{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:4px}
.reasons li{font-size:12px;padding:2px 8px;border-radius:4px;background:rgba(242,193,78,.12);color:var(--gold)}
.bm-forms 
.bm-odds{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--dust)}
.bm-odds b{color:var(--bone)}
.bm-route{margin-bottom:6px}
.bm-route summary{cursor:pointer;font-weight:700}
.route{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:13px}
.route span{padding:2px 7px;border-radius:4px;background:var(--ink)}
.route span.risk{outline:1px dashed var(--meh)}
.route small{color:var(--meh);font-size:12px}
.route i{color:var(--dust);font-style:normal}
.hprow{display:flex;align-items:center;gap:8px;margin:8px 0 2px}
.hprow .hp{flex:1;margin:0}
.hpn{font-size:12px;color:var(--dust);font-variant-numeric:tabular-nums;white-space:nowrap}
.catch{margin-top:8px;padding-top:8px;border-top:1px solid var(--rule)}.catch .reasons{margin-top:0}details.fold{margin:0;border-top:0;padding:6px 14px}details.fold>summary{font-size:13px;font-weight:600;color:var(--bone);padding:6px 0}details.fold>.grid,details.fold>.card{margin-top:6px}.status.end{padding:16px 14px 18px;opacity:.8}
.rar{display:inline-flex;align-items:center;gap:2px;margin-left:2px;white-space:nowrap;font-size:12px;font-weight:400;color:var(--rc,var(--dust))}
.rar i{width:7px;height:7px;border-radius:50%;background:rgba(163,157,175,.3)}.rar i.on{background:var(--rc,var(--dust))}
.rar i:last-of-type{margin-right:4px}
.rar em{font-style:normal}.foes.duo{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:start}.duo .foe{padding:8px}.duo .foe .row{gap:6px;align-items:flex-start}.duo .foe .ic{width:30px;max-height:40px}.duo .foe-top{flex-wrap:nowrap}.duo .foe .lv{font-size:18px}.duo .tbadge{height:18px;width:41px}.duo .foe .types{gap:3px}.duo .rar em{display:none}.duo .rar b{margin-left:2px}.duo .balls{gap:2px 8px}.duo .catch .reasons li{padding:2px 6px}.duo .ivs{gap:2px}.duo .iv b{font-size:15px}.duo details.more summary{line-height:1.3}.rar b{margin-left:5px;font-weight:700;color:var(--bone)}
.rar.r1{--rc:var(--good)}.rar.r2{--rc:#6FA8FF}.rar.r3{--rc:#C28BFF}.rar.r4{--rc:var(--gold)}
.rar.r5,.rar.r6,.rar.r7,.rar.r8{--rc:var(--bad)}
.tier{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--dust);margin-top:2px}
.tier img{width:16px;height:16px;image-rendering:pixelated}
.tier.t1{color:#6FA8FF}.tier.t2{color:var(--gold)}.tier.t3{color:#5FD3C8}.tier.t4{color:#C28BFF}
.dx-bar{z-index:1;background:var(--win-c);padding:10px 14px 8px;border-bottom:1px solid var(--rule)}
.chipbtn{all:unset;cursor:pointer;flex:none;font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--rule);color:var(--dust);white-space:nowrap}
.chipbtn:hover{color:var(--bone)}
.chipbtn[aria-pressed="true"]{border-color:var(--gold);color:var(--gold);background:rgba(242,193,78,.1)}
.chipbtn.sm{padding:3px 9px}
.chipbtn[disabled]{opacity:.35;cursor:default}
.dx-row2{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.dex-filter{font:inherit;font-size:13px;padding:5px 8px;border-radius:6px;background:var(--ink);border:1px solid var(--rule);color:var(--bone);flex:0 1 auto;width:auto;max-width:48%}.dex-filter:focus{border-color:var(--gold);outline:none}
.dex-search{all:unset;flex:1 1 100px;min-width:0;font-size:13px;padding:6px 10px;border-radius:6px;background:var(--ink);border:1px solid var(--rule);color:var(--bone)}
.dex-search::placeholder{color:var(--dust)}
.dex-search:focus{border-color:var(--gold)}
.dx-sort{display:flex;flex-wrap:wrap;gap:4px}
.dx-pager{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;font-size:12px;color:var(--dust)}
.dx-list{list-style:none;margin:0;padding:0 10px 4px;display:grid;gap:6px}
.dx{display:flex;gap:10px;align-items:center;background:var(--slate);border-radius:8px;padding:8px 10px}
.dx .ic{width:40px;height:30px;object-fit:contain;image-rendering:pixelated;flex:none}
.dx-un{opacity:.6}
.dx-un .ic{filter:brightness(0) opacity(.5)}
.dx-main{flex:1;min-width:0}
.dx-name{display:flex;align-items:baseline;gap:6px}
.dx-name strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dx-no{font-family:var(--pix);font-size:16px;color:var(--dust)}
.dx-ivs{display:grid;grid-template-columns:repeat(6,1fr);gap:2px;margin:4px 0}
.dx-ivs span{display:flex;flex-direction:column;align-items:center;border-radius:4px;background:rgba(0,0,0,.18);padding:1px 0}
.dx-ivs b{font-family:var(--pix);font-weight:400;font-size:20px;line-height:1}
.dx-ivs small{font-size:12px;color:var(--dust);line-height:1.1}
.dx-ivs .max b{color:var(--gold)}.dx-ivs .hi b{color:var(--good)}.dx-ivs .lo b{color:var(--dust)}
.dx-tags{display:flex;flex-wrap:wrap;gap:4px}
.dx-tags span{font-size:12px;color:var(--dust);border:1px solid var(--rule);border-radius:4px;padding:0 6px}
.dx-tags .sh{color:var(--gold);border-color:var(--gold)}
.dx-side{flex:none;width:78px;display:flex;flex-direction:column;align-items:flex-end;gap:3px;text-align:right}
.dx-side.muted{font-size:12px;color:var(--dust)}
.dx-candy{display:flex;align-items:center;gap:2px;font-family:var(--pix);font-size:20px;line-height:1}
.dx-candy img{width:20px;height:20px;image-rendering:pixelated}
.dx-candy small{font-size:16px;color:var(--dust)}
.dx-prog{width:100%;height:5px;border-radius:3px;background:var(--ink);overflow:hidden}
.dx-prog i{display:block;height:100%;background:var(--dust)}
.dx-prog.ready i{background:var(--good)}
.dx-cap{font-size:12px;color:var(--dust);line-height:1.2}
.dx-prog.ready + .dx-cap{color:var(--good)}
.dx-done{font-size:12px;color:var(--good)}.dx-done::before{content:"✓ "}
@container (min-width:560px){.dx-list{grid-template-columns:1fr 1fr}}
.grow{flex:1;min-width:0}
.pick .who{font-size:12px}.picks .frame{border-width:10px;border-image-width:10px;padding:2px}.pk{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"ic who mult" "ic mv mult";align-items:center;column-gap:8px}.pk .ic{grid-area:ic;width:34px;max-height:44px}.pk .who{grid-area:who;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pk .move{grid-area:mv;font-size:26px;margin:2px 0 0;overflow-wrap:anywhere}.pk .mult{grid-area:mult;font-size:20px}.picks .dmg{height:8px;margin:6px 0 3px}.picks .hits{margin-top:2px}.picks.duo{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}.duo .pk{grid-template-columns:auto 1fr auto;grid-template-areas:"ic who who" "mv mv mult";column-gap:6px}.duo .pk .ic{width:26px;max-height:34px}.duo .pk .who{white-space:normal;line-height:1.2}.duo .pk .move{font-size:19px;line-height:1}.duo .pk .mult{font-size:16px;padding:1px 5px}.duo .hits{display:block}
.mult{font-family:var(--pix);font-size:26px;line-height:1;padding:2px 8px;border-radius:6px}
.dmg{display:flex;height:10px;border-radius:5px;background:#15131A;overflow:hidden;margin:8px 0 4px}
.dmg i{display:block;height:100%}
.dmg .left{background:var(--good)}
.dmg .range{background:repeating-linear-gradient(135deg,var(--gold) 0 4px,#8a6d22 4px 8px)}
.dmg .sure{background:var(--bad)}
.ko{color:var(--bad)}.ko.maybe{color:var(--meh)}
.name .verdict{margin-left:auto}
details.more{margin-top:8px;border-top:1px dashed var(--rule);padding-top:6px}
details.more summary{cursor:pointer;font-size:12px;color:var(--dust);list-style:none}
details.more summary::before{content:"▸ ";color:var(--gold)}
details.more[open] summary::before{content:"▾ "}
.mvlist{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}
.mvlist li{display:flex;align-items:center;justify-content:space-between;gap:6px}
.mvname{font-family:var(--pix);font-size:20px;line-height:1}
.effs{display:flex;gap:4px}
.eff{display:inline-flex;align-items:center;gap:2px;font-family:var(--pix);font-size:20px;line-height:1;padding:1px 6px;border-radius:4px}
.ic.xs{width:20px;max-height:20px}
.h-env{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.envs{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}.env{font-weight:400;font-size:12px;color:var(--bone);background:var(--ink);border-radius:999px;padding:1px 8px}.spd{margin-right:4px;font-size:12px}.stg{font-size:12px;font-weight:700;padding:1px 6px;border-radius:4px}.stg.sup{background:rgba(111,207,151,.18);color:var(--good)}.stg.sdn{background:rgba(232,92,92,.18);color:var(--bad)}.rname{align-items:center;flex-wrap:wrap;justify-content:flex-start}.rname strong{margin-right:2px}.weak{display:inline-flex;align-items:center;gap:2px;font-size:12px;color:var(--bad)}.weak .tbadge{height:16px;width:36px}.weak .type{font-size:12px;padding:0 5px}.dmgn{margin-left:auto;font-family:var(--pix);font-size:16px;color:var(--bad)}.dmgn.ko{background:var(--bad);color:#1A0E10;padding:0 5px;border-radius:3px}.hp2{display:flex;height:8px;border-radius:4px;background:#15131A;overflow:hidden;margin-top:5px}.hp2 i{display:block;height:100%}.hp2 .keep{background:var(--good)}.hp2 .hit{background:repeating-linear-gradient(135deg,var(--bad) 0 3px,#9b3a3a 3px 6px)}.ball small{font-size:12px;color:var(--dust);margin-left:2px}.ball.best{outline:2px solid var(--gold);outline-offset:1px;border-radius:4px;padding:0 3px}.rseg{display:flex;gap:3px;margin:5px 0 3px}.rseg i{flex:1;max-width:28px;height:7px;border-radius:2px;background:#15131A}.rseg i.on{background:var(--gold)}.wstrip{display:grid;grid-template-columns:repeat(auto-fill,minmax(30px,1fr));gap:3px;margin-top:10px}.wt{position:relative;height:30px;border-radius:4px;display:flex;align-items:flex-start;justify-content:flex-start;padding:2px 3px;background:var(--ink);border-bottom:4px solid var(--good)}.wt.meh{border-bottom-color:var(--meh)}.wt.bad{border-bottom-color:var(--bad)}.wt.boss{box-shadow:inset 0 0 0 1px var(--gold)}.wt b{font-family:var(--pix);font-weight:400;font-size:13px;line-height:1;color:var(--dust)}.wt img{position:absolute;right:1px;bottom:1px;width:14px;height:14px;image-rendering:pixelated}.wt .cap{position:absolute;right:3px;bottom:1px;font-style:normal;color:var(--bad);font-size:12px}.wt .gift{position:absolute;left:3px;bottom:0;font-style:normal;color:var(--gold);font-size:12px}.wlegend{margin:6px 0 10px}.mult.swp{background:rgba(111,168,255,.18);color:#9CC2FF}.swapc .move{font-size:22px}.duo .swapc .move{font-size:17px}.swapc .hp2{margin:6px 0 3px}.alt{font-size:12px;color:var(--dust);margin-top:3px}.alt b{color:var(--bone)}.pp{color:var(--bad);font-weight:700}.tballs{margin-left:auto;display:inline-flex;gap:3px}.tballs i{width:9px;height:9px;border-radius:50%;border:1px solid var(--dust);background:none}.tballs i.on{background:var(--bad);border-color:var(--bad)}.hp{position:relative}.hp .tick{position:absolute;top:0;bottom:0;width:2px;background:var(--ink)}.shield{color:#9CC2FF}.st{font-size:12px;font-weight:700;padding:1px 6px;border-radius:4px;color:#1A1420}.st.st1,.st.st2{background:#B07BD6}.st.st3{background:#E8C64A}.st.st4{background:#9AA0B4}.st.st5{background:#8FD3F0}.st.st6{background:#F08A5D}.rname .st{padding:0 5px}.rc[hidden]{display:none!important}.bk{display:flex;gap:6px;flex-wrap:wrap}.opts .meta{font-size:12px}.rh{display:flex;align-items:flex-end;gap:3px;height:70px;margin:4px 0 4px;padding:4px;background:var(--ink);border-radius:6px}.rh span{flex:1;max-width:18px;background:var(--dust);border-radius:2px 2px 0 0;opacity:.6}.rh span.best{background:var(--gold);opacity:1}.rh span.cur{background:#6FA8FF;opacity:1}.rec{margin-top:2px}.rec.up{color:var(--gold);font-weight:700}.tm-row.evo{display:flex;flex-wrap:wrap;gap:2px 6px;align-items:baseline;font-size:13px}.tm-row.evo .left{margin-left:auto;color:var(--gold);font-size:12px}.evo-n{font-weight:400;font-size:12px;color:var(--gold);margin-left:6px}.egglist{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.egg{font-size:12px;background:var(--ink);border-radius:999px;padding:2px 8px;border-left:4px solid var(--dust)}.egg.t1{border-left-color:#6FA8FF}.egg.t2{border-left-color:#C28BFF}.egg.t3{border-left-color:var(--gold)}.egg.t4{border-left-color:var(--bad)}.foe{min-width:0}.foe-info{font-size:12px;color:var(--dust);margin-top:6px;overflow-wrap:anywhere}.foe-info b{color:var(--bone);font-weight:600}.foe .mvs{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-top:6px}.foe .mvs .mv{font-size:12px;padding:2px 6px;border-radius:4px;border:1px solid var(--rule);border-left:4px solid var(--tc,var(--rule));color:var(--bone);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.foe .mvs .mv.danger{background:rgba(232,92,92,.18);color:#FFB3B3}.foe .chips{display:flex;flex-wrap:wrap;gap:3px;margin-top:6px}.vstar{flex:none;align-self:center;margin-left:auto;font-size:12px;font-weight:700;line-height:1;padding:3px 5px;border-radius:4px;background:var(--gold);color:#2A2108}.vstar.later{background:none;color:var(--gold);border:1px solid var(--gold)}.foes-note{font-size:12px;color:var(--dust);margin:-4px 0 8px}.duo .foe .mvs{grid-template-columns:1fr}.duo .catch{margin-top:6px;padding-top:6px}.mk{white-space:nowrap;font-family:inherit;font-size:13px;color:var(--dust);margin-left:5px;vertical-align:middle}.plan{font-size:12px;color:#9CC2FF;margin-top:4px;padding:3px 6px;border-radius:4px;background:rgba(111,168,255,.12)}.plan b{color:var(--bone)}.alt.power{color:#9CC2FF}.learn .lm{display:flex;align-items:center;gap:6px;font-size:13px;padding:3px 0}.learn .lm b{flex:1;min-width:0}.learn .lm .rseg{flex:none;width:90px;margin:0}.learn .lm.new b{color:var(--gold)}.learn .lm.out{text-decoration:line-through;opacity:.7}.risks{display:grid;gap:0}
.risk{padding:4px 2px;border-bottom:1px solid var(--rule)}.risks .ic.sm{width:22px;max-height:30px}.risk .row{gap:6px}.risk .rname{font-size:13px}.risk .hp2{height:5px;margin-top:3px}.cov{flex-wrap:wrap}.cv{display:inline-flex;align-items:center;gap:2px}.tm-row .tbadge,.tm-types .tbadge,.cv .tbadge{height:18px;width:41px}.tm-types{gap:3px}.cv b{color:var(--bone)}
.rname{display:flex;justify-content:space-between;gap:6px;align-items:baseline}
.meta.bad{color:var(--bad)}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}
.empty p{margin:0;max-width:260px}
.empty-ic{width:48px;height:48px;image-rendering:pixelated;opacity:.85}
.skel{padding:16px 14px;display:grid;gap:10px}
.skel i{display:block;height:14px;border-radius:4px;background:linear-gradient(90deg,var(--slate) 0%,var(--rule) 50%,var(--slate) 100%);background-size:200% 100%;animation:skel 1.2s linear infinite}
.skel i.short{width:60%}
@keyframes skel{to{background-position:-200% 0}}
.rw-list{display:grid;gap:8px}
.rw-ic{width:32px;height:32px;image-rendering:pixelated;flex:none}
.held{margin:0;padding-left:18px;font-size:13px}
.run-sum .big{font-family:var(--pix);font-size:48px;line-height:.9;color:var(--gold);min-width:56px;text-align:center}
.tl{display:flex;align-items:flex-end;gap:2px;height:44px;margin-top:10px}
.tl span{flex:1;min-width:3px;border-radius:2px 2px 0 0;background:var(--good)}
.tl span.meh{background:var(--meh)}.tl span.bad{background:var(--bad)}
.tl span.cap{box-shadow:inset 0 2px 0 var(--gold)}
.tl-axis{display:flex;justify-content:space-between;font-size:12px;color:var(--dust);margin-top:2px}
.caps{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.caps span{font-size:12px;border:1px solid var(--gold);color:var(--gold);border-radius:4px;padding:0 6px}
@media (prefers-reduced-motion:reduce){.skel i{animation:none}.ic.bob,.flash,.enter{animation:none}.hp i,.switch input::after{transition:none}}
`;
