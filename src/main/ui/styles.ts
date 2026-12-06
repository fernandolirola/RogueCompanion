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
.badge.hot{background:var(--gold);color:#2A2108}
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
.dexcmp{margin-top:10px;border-top:1px dashed var(--rule);padding-top:8px}
.dexcmp .head{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--dust);margin-bottom:6px}
.verdict{font-weight:700;font-size:12px;padding:1px 7px;border-radius:4px;white-space:nowrap}
.verdict.yes{background:var(--gold);color:#2A2108}.verdict.yes::before{content:"★ "}
.verdict.no{border:1px solid var(--rule);color:var(--dust)}
.quad{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.q{border:1px solid var(--rule);border-radius:6px;padding:5px 8px}
.q.new{border-color:var(--good)}
.q small{display:block;font-size:12px;color:var(--dust)}
.q span{font-size:13px}
.q.new span::before{content:"▲ ";color:var(--good)}
.q.same span::before{content:"✓ ";color:var(--dust)}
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
.kv{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px;margin:0}
.kv dt{color:var(--dust)}.kv dd{margin:0;text-align:right}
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
.sheet .back{margin-bottom:10px}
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
.reasons{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:4px}
.reasons li{font-size:12px;padding:2px 8px;border-radius:4px;background:rgba(242,193,78,.12);color:var(--gold)}
.bm-forms .rar{margin:0}
.bm-odds{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--dust)}
.bm-odds b{color:var(--bone)}
.bm-route{margin-bottom:6px}
.bm-route summary{cursor:pointer;font-weight:700}
.route{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:13px}
.route span{padding:2px 7px;border-radius:4px;background:var(--ink)}
.route span.risk{outline:1px dashed var(--meh)}
.route small{color:var(--meh);font-size:12px}
.route i{color:var(--dust);font-style:normal}
.rar{margin-left:4px}
.facts{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 2px}
.facts span{font-size:12px;padding:2px 7px;border-radius:4px;background:var(--ink);color:var(--bone)}
.hprow{display:flex;align-items:center;gap:8px;margin:8px 0 2px}
.hprow .hp{flex:1;margin:0}
.hpn{font-size:12px;color:var(--dust);font-variant-numeric:tabular-nums;white-space:nowrap}
.mvchips{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.mvchips span{font-size:12px;padding:2px 7px;border-radius:999px;border:1px solid var(--rule);color:var(--dust)}
.rar{display:inline-flex;align-items:center;gap:2px;margin-left:2px;white-space:nowrap;font-size:12px;font-weight:400;color:var(--rc,var(--dust))}
.rar i{width:7px;height:7px;border-radius:50%;background:rgba(163,157,175,.3)}.rar i.on{background:var(--rc,var(--dust))}
.rar i:last-of-type{margin-right:4px}
.rar b{margin-left:5px;font-weight:700;color:var(--bone)}
.rar.r1{--rc:var(--good)}.rar.r2{--rc:#6FA8FF}.rar.r3{--rc:#C28BFF}.rar.r4{--rc:var(--gold)}
.rar.r5,.rar.r6,.rar.r7,.rar.r8{--rc:var(--bad)}
.tier{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--dust);margin-top:2px}
.tier img{width:16px;height:16px;image-rendering:pixelated}
.tier.t1{color:#6FA8FF}.tier.t2{color:var(--gold)}.tier.t3{color:#5FD3C8}.tier.t4{color:#C28BFF}
.dx-bar{z-index:1;background:var(--win-c);padding:10px 14px 8px;border-bottom:1px solid var(--rule)}
.dx-chips{display:flex;flex-wrap:wrap;gap:6px}
.chipbtn{all:unset;cursor:pointer;flex:none;font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--rule);color:var(--dust);white-space:nowrap}
.chipbtn:hover{color:var(--bone)}
.chipbtn[aria-pressed="true"]{border-color:var(--gold);color:var(--gold);background:rgba(242,193,78,.1)}
.chipbtn.sm{padding:3px 9px}
.chipbtn[disabled]{opacity:.35;cursor:default}
.dx-row2{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
.dex-search{all:unset;flex:1 1 140px;min-width:0;font-size:13px;padding:6px 10px;border-radius:6px;background:var(--ink);border:1px solid var(--rule);color:var(--bone)}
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
.pick .who{font-size:12px}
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
.risks{display:grid;gap:6px}
.risk{background:var(--slate);border-radius:8px;padding:8px 10px}
.rname{display:flex;justify-content:space-between;gap:6px;align-items:baseline}
.take{height:8px;border-radius:4px;background:#15131A;overflow:hidden;margin:4px 0 2px}
.take i{display:block;height:100%;background:var(--good)}
.take.meh i{background:var(--meh)}.take.bad i{background:var(--bad)}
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
.score{height:6px;border-radius:3px;background:#15131A;overflow:hidden;margin:5px 0 3px}
.score i{display:block;height:100%;background:var(--dust)}
.rw.best .score i{background:var(--gold)}
.held{margin:0;padding-left:18px;font-size:13px}
.run-sum .big{font-family:var(--pix);font-size:48px;line-height:.9;color:var(--gold);min-width:56px;text-align:center}
.tl{display:flex;align-items:flex-end;gap:2px;height:44px;margin-top:10px}
.tl span{flex:1;min-width:3px;border-radius:2px 2px 0 0;background:var(--good)}
.tl span.meh{background:var(--meh)}.tl span.bad{background:var(--bad)}
.tl span.cap{box-shadow:inset 0 2px 0 var(--gold)}
.tl-axis{display:flex;justify-content:space-between;font-size:12px;color:var(--dust);margin-top:2px}
.caps{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.caps span{font-size:12px;border:1px solid var(--gold);color:var(--gold);border-radius:4px;padding:0 6px}
table.waves{margin:8px 0}
@media (prefers-reduced-motion:reduce){.skel i{animation:none}.ic.bob,.flash,.enter{animation:none}.hp i,.switch input::after{transition:none}}
`;
