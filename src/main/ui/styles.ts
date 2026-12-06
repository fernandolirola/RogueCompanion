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
header{display:flex;align-items:center;justify-content:space-between;padding:10px 14px 6px;gap:8px;flex-wrap:wrap}
.logo{font-family:var(--pix);font-size:30px;line-height:1}.logo span{color:var(--gold)}
.seg{display:flex;border:1px solid var(--rule);border-radius:6px;overflow:hidden}
.seg button{all:unset;cursor:pointer;font-size:13px;padding:6px 12px;min-height:28px;color:var(--dust)}
.seg button[aria-pressed="true"]{background:var(--slate);color:var(--bone)}
nav{display:flex;gap:2px;padding:0 10px;border-bottom:2px solid var(--rule)}
nav button{all:unset;cursor:pointer;padding:8px 10px;font-size:13px;color:var(--dust);border-bottom:2px solid transparent;margin-bottom:-2px}
nav button[aria-selected="true"]{color:var(--bone);border-color:var(--gold)}
button:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.opts{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px 0;font-size:12px;color:var(--dust)}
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
.name{font-weight:700;display:flex;align-items:baseline;gap:6px}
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
.up{color:var(--good)}.up::before{content:"▲ "}
.dexcmp{margin-top:10px;border-top:1px dashed var(--rule);padding-top:8px}
.dexcmp .head{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--dust);margin-bottom:6px}
.verdict{font-weight:700;font-size:12px;padding:1px 7px;border-radius:4px}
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
@media (prefers-reduced-motion:reduce){.ic.bob,.flash,.enter{animation:none}.hp i,.switch input::after{transition:none}}
`;
