// CSS do painel (design, "Interface"). Texto nunca abaixo de 13 px, menos o ✓ das listas.
import { STRIP_HEIGHT } from "./layout";

export const CSS = `
:host{--ink:#1F1D26;--slate:#2C2936;--rule:#413C4E;--bone:#EDE6D6;--dust:#A39DAF;--gold:#F2C14E;--good:#6CC57C;--meh:#E3A33B;--bad:#F07572;--blue:#6FA8FF;--violet:#C28BFF;--sky:#9CC2FF;--hit:#A83C3B;--soft:#C9C2D4;--warn:#FFB45C;--call:#F5DFA3;--callbg:#4A3F24;--on:#4A4457;--edge:#6B6478;--pk:#F29BE2;
  --pix:"emerald",system-ui,sans-serif;--body:"Atkinson Hyperlegible",system-ui,sans-serif;
  --win-img:none;--win-e:#C73625;--win-i:#7A3033;--win-c:#362D3E;all:initial}
*{box-sizing:border-box}
.rc{position:fixed;z-index:99999;top:0;right:0;height:100vh;width:340px;background:var(--win-c);border-left:2px solid var(--rule);color:var(--bone);
  font:14px/1.45 var(--body);font-variant-numeric:tabular-nums;overflow:auto;container-type:inline-size;scrollbar-color:var(--win-e) var(--win-c)}
.rc ::selection{background:rgba(242,193,78,.35);color:var(--bone)}
.rc input,.rc select{caret-color:var(--gold)}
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
.dot{width:8px;height:8px;border-radius:50%;background:var(--dust);flex:none}.health{color:var(--bad);font-size:14px;cursor:help;flex:none}.health[hidden],.health-note[hidden]{display:none}.health-note{margin:0;padding:6px 12px;font-size:13px;line-height:1.35;color:var(--bone);border-top:1px solid var(--bad)}
.dot.on{background:var(--good)}.dot.daily{background:var(--bad)}
.tools{margin-left:auto;display:flex;gap:6px;align-items:center}
.gear{all:unset;cursor:pointer;font-size:16px;width:28px;height:28px;display:grid;place-items:center;border-radius:6px;color:var(--dust);border:1px solid var(--rule)}
.gear[aria-expanded="true"]{color:var(--gold);border-color:var(--gold)}
.badge{margin-left:5px;font-family:var(--body);font-size:13px;padding:0 5px;border-radius:999px;background:var(--rule);color:var(--bone)}
.seg{display:flex;border:1px solid var(--rule);border-radius:6px;overflow:hidden}
.seg button{all:unset;cursor:pointer;font-size:14px;width:30px;height:26px;display:grid;place-items:center;color:var(--dust)}
.seg button[aria-pressed="true"]{background:var(--slate);color:var(--bone)}
nav{display:flex;gap:0;padding:0 6px;min-width:0}
nav button{all:unset;cursor:pointer;white-space:nowrap;padding:7px 8px;font-family:var(--pix);font-size:18px;line-height:1;color:var(--dust);border-bottom:2px solid transparent;margin-bottom:-2px}
nav button[aria-selected="true"]{color:var(--bone);border-color:var(--gold)}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.opts{display:grid;gap:8px;padding:8px 10px 12px;font-size:14px;color:var(--bone);max-height:70vh;overflow:auto}
.og{background:var(--slate);border-radius:8px;padding:8px 10px}.og h3,.dl h3{margin:0 0 4px;font-size:13px;font-weight:600;color:var(--dust)}
.or{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:32px;padding:2px 0}.og .or+.or{border-top:1px solid var(--rule)}.or small{display:block;font-size:13px;color:var(--dust)}.or small.on{color:var(--good)}.or .seg button{width:auto;padding:0 10px;font-size:14px}.or .btn{flex:none}
.ob{display:flex;flex-wrap:wrap;gap:6px}.ok{display:flex;flex-wrap:wrap;gap:4px 14px;padding:0 4px;font-size:13px;color:var(--dust)}.ok kbd{font-family:var(--body);font-size:13px;color:var(--bone);background:var(--ink);border:1px solid var(--rule);border-radius:4px;padding:0 5px}
.opts[hidden]{display:none}
.switch{display:flex;align-items:center;gap:8px;cursor:pointer}
.switch input{appearance:none;width:32px;height:18px;border-radius:9px;background:var(--rule);position:relative;cursor:pointer;margin:0}
.switch input::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dust);transition:transform .15s}
.switch input:checked{background:var(--good)}.switch input:checked::after{transform:translateX(14px);background:var(--bone)}
.chip{font-size:13px;padding:2px 8px;border-radius:999px;background:var(--slate);color:var(--dust);display:inline-flex;align-items:center}
.chip::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:var(--dust)}
.chip.on{color:var(--bone)}.chip.on::before{background:var(--good)}
.chip.off::before{background:var(--dust)}.chip.daily::before{background:var(--bad)}
.dialog{position:absolute;inset:0;background:rgba(15,13,20,.78);display:flex;align-items:center;justify-content:center;padding:16px;z-index:2}
.dialog[hidden]{display:none}
.dialog .box{background:var(--slate);border:2px solid var(--meh);border-radius:8px;padding:14px;max-width:320px}
.dialog h3{margin:0 0 8px;font-size:15px}
.dialog p{margin:0 0 12px;font-size:14px;color:var(--bone)}
.dialog .acts{display:flex;gap:8px;justify-content:flex-end}
.dialog button{all:unset;cursor:pointer;padding:6px 12px;border-radius:6px;font-size:14px;border:1px solid var(--rule)}
.dialog button[data-act=accept]{background:var(--meh);color:#2A2108;border-color:var(--meh)}
section{padding:12px 14px}
h2{font-family:var(--pix);font-size:19px;font-weight:400;line-height:1;letter-spacing:.02em;color:var(--dust);margin:0 0 8px}
.grid{display:grid;grid-template-columns:1fr;gap:8px}
@container (min-width:560px){.grid{grid-template-columns:1fr 1fr}}
.card{background:var(--slate);border:2px solid color-mix(in srgb,var(--win-i) 45%,var(--rule));border-radius:6px;padding:10px 12px}
.frame{border:16px solid transparent;border-image:var(--win-img) 8 fill / 16px round;image-rendering:pixelated;padding:2px 4px}
.who,.meta,.why,.moves{font-size:13px;color:var(--dust)}
.why b{color:var(--good)}
.why.evo{color:var(--gold)}
.lm-v{font-size:13px;color:var(--dust);white-space:nowrap}.lm-v.hi{color:var(--good)}.lm-v.mid{color:var(--bone)}.lm-v.evol{color:var(--gold)}
.move{font-family:var(--pix);font-size:36px;line-height:.9;margin:4px 0 2px}
.name{font-weight:700;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 6px}
.lv{font-family:var(--pix);color:var(--dust);font-size:22px;font-weight:400;line-height:1}
.types{display:flex;gap:4px;margin:4px 0 6px}
.type{font-size:13px;padding:1px 7px;border-radius:4px;color:#141218;font-weight:700}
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
.iv span{font-size:13px;color:var(--dust)}
.up{color:var(--good)}
.iv b{white-space:nowrap}
.dexcmp{margin-top:8px;display:grid;gap:3px}.dexcmp .head{display:flex;gap:4px;margin-bottom:2px}.dr{display:flex;align-items:center;gap:6px;background:var(--ink);border-radius:4px;padding:3px 8px;min-height:24px}.dr small{font-size:13px;color:var(--dust);width:68px;flex:none}.dv{font-family:var(--pix);font-size:17px;line-height:1;color:var(--bone);flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 5px}.dv i{font-style:normal;font-family:inherit;font-size:14px}.dv .nup{color:var(--good)}.dv .ndn{color:var(--bad)}.tag{font-family:var(--pix);font-size:14px;line-height:1;padding:2px 5px;border-radius:3px;white-space:nowrap}.tag.new{background:var(--gold);color:#2A2108}.tag.have{color:var(--dust)}.grade{display:inline-flex;gap:2px}.grade i{width:6px;height:10px;background:rgba(163,157,175,.25)}.grade i.on{background:var(--dust)}.grade.g i.on{background:var(--good)}.grade.b i.on{background:var(--bad)}.iv b.perf{color:var(--gold)}.iv b.perf::before{content:"★";font-size:.5em;vertical-align:.45em;margin-right:1px}
.verdict{font-weight:700;font-size:13px;padding:1px 7px;border-radius:4px;white-space:nowrap}
.verdict.yes{background:var(--gold);color:#2A2108}.verdict.yes::before{content:"★ "}
.x2{background:rgba(108,197,124,.22);color:var(--good)}.x1{background:var(--slate);color:var(--dust)}
.xq{background:rgba(227,163,59,.2);color:var(--meh)}.x0{background:rgba(227,93,91,.22);color:var(--bad)}
.hp{height:6px;background:#15131A;border-radius:3px;margin:4px 0 8px;overflow:hidden}
.hp i{display:block;height:100%;transition:width .6s ease-out,background-color .6s}
.bad{color:var(--bad)}.luck.good{color:var(--good)}
.empty,.msg{padding:24px 14px;color:var(--dust)}
.msg{color:var(--meh)}
.btn{all:unset;cursor:pointer;font-size:14px;padding:5px 10px;border:1px solid var(--rule);border-radius:6px;color:var(--bone)}
.btn[aria-pressed="true"]{background:var(--slate)}
.btn.upd{background:var(--gold);border-color:var(--gold);color:#2A2108;font-weight:700}.btn[hidden]{display:none}.upd-steps{font-size:14px;color:var(--bone)}.upd-steps ol{margin:4px 0;padding-left:20px}.upd-steps li{margin:4px 0}
.gear.new{position:relative}.gear.new::after{content:"";position:absolute;top:-3px;right:-3px;width:9px;height:9px;border-radius:50%;background:var(--gold)}
.flash{animation:flash .9s ease-out 1}
@keyframes flash{0%{filter:brightness(1.8)}100%{filter:none}}
.enter{animation:enter .35s ease-out both}
@keyframes enter{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}
.foe-top{display:flex;align-items:baseline;gap:6px;min-width:0}
.foe-top .nm{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.foe-top .verdict{margin-left:auto;align-self:center}
.foe .types{flex-wrap:wrap;align-items:center;margin:5px 0 0}
.dx[data-root]:hover{outline:1px solid var(--rule)}
.dx[data-root]:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
.sheet{padding:10px 12px}.sheet>section{padding:0;margin:0 0 18px}.sheet>section>h2{margin:0 0 8px}
.sh-bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.hunt-btn[aria-pressed="true"]{color:var(--good);border-color:var(--good)}
.hunt-star{color:var(--good);margin-right:4px}
.hunt-box{display:grid;gap:6px;margin:0 0 12px}.hunt-top{display:flex;align-items:center;justify-content:space-between}.sheet .hunt-top h2{margin:0}.hunt-box .meta,.hunt-q{margin:0}.hunt-q{font-size:14px;color:var(--soft)}.hunt-seg button{flex:1;width:auto;height:30px;font-size:14px}.hunt-seg.tiers button{height:26px;display:flex;align-items:center;justify-content:center;gap:3px}.hunt-seg button+button{border-left:1px solid var(--rule)}
.hunt-seg button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}.hunt-seg button.done{color:var(--good)}.hunt-seg i{font-style:normal}.hunt-seg .s1{color:var(--gold)}.hunt-seg .s2{color:var(--blue)}.hunt-seg .s3{color:var(--bad)}
.hunt-way{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--rule);border-radius:8px}.hunt-way.best{border-color:var(--good)}.hunt-way>div{flex:1;min-width:0}.hunt-way small{display:block;font-size:13px;color:var(--dust)}.hunt-way strong{white-space:nowrap}.hw-i{font-size:20px}.hunt-ok{color:var(--good);margin:0;font-size:14px}
.pkrs{font-family:var(--pix);font-size:14px;line-height:1.2;letter-spacing:.06em;color:#fff;background:#b0389a;border-radius:3px;padding:0 4px;margin-left:6px;vertical-align:middle}
.mtier{display:inline-block;min-width:14px;margin-left:6px;font-family:var(--pix);font-size:15px;line-height:1.1;text-align:center;border-radius:3px;padding:0 3px;color:#111;vertical-align:middle}
.mtier.tS{background:#f2aa3c}.mtier.tA{background:#8fcf6a}.mtier.tB{background:#6aa8cf}.mtier.tC{background:#9a9aa8}.mtier.tD{background:transparent;color:var(--dust);border:1px solid var(--rule)}
.starters{display:grid;gap:8px}
.st-ctl{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:-2px 0 8px}
.st-ctl .seg button{width:24px;height:22px;font-family:var(--pix);font-size:16px}
.st-type{background:var(--ink);color:var(--bone);border:1px solid var(--rule);border-radius:4px;font:inherit;font-size:13px;padding:2px 4px}
.st-ok{color:var(--good);margin-right:4px}.st-row.lock{opacity:.85}
.st-th{margin-top:12px}.st-row.st-tl{align-items:center;padding-bottom:4px}.st-tl .mtier{margin:0;min-width:18px}
.st-row.nofit{opacity:.5}.st-side.st-inline{display:flex;gap:8px;align-items:center}
.tbadge.sm{height:18px;width:41px}.st-w{display:inline-flex;align-items:center;gap:2px;margin-right:6px}
.st-pts{margin-left:auto;font-family:var(--pix);font-weight:400;font-size:18px;line-height:1;color:var(--gold)}
.st-row{display:flex;gap:8px;align-items:flex-start;padding-bottom:8px;border-bottom:1px solid var(--rule)}
.st-main{flex:1;min-width:0;display:grid;gap:3px}.st-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.st-side{flex:none}.starters{min-width:0;overflow:hidden}
.st-name small{color:var(--dust);margin-left:6px}.st-types{display:flex;gap:4px;flex-wrap:wrap}
.st-tags{display:flex;flex-wrap:wrap;gap:3px}.st-tags span{font-size:13px;color:var(--dust);border:1px solid var(--rule);border-radius:4px;padding:0 5px}.st-alt{font-size:13px;color:var(--dust);font-style:italic}
.st-side{display:grid;gap:4px;justify-items:end}
.st-cost{font-family:var(--pix);font-size:16px;line-height:1.1;border:1px solid var(--rule);border-radius:4px;padding:0 6px}
.st-score{font-family:var(--pix);font-size:26px;line-height:1;color:var(--gold)}
.st-name b{font-family:var(--pix);font-weight:400;font-size:22px;line-height:1}
.st-togs{display:flex;flex-wrap:wrap;gap:4px;margin:-4px 0 8px}.st-role{color:var(--sky)!important;border-color:rgba(111,168,255,.4)!important}.st-miss{color:var(--meh)}
.sw-arrow{color:var(--dust)}
.st-foot{font-size:14px;display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.st-act{display:flex;gap:2px}.st-act button,.st-next,.st-unban{all:unset;cursor:pointer;font-size:13px;line-height:1;padding:2px 4px;border:1px solid var(--rule);border-radius:4px;color:var(--dust)}
.st-act button{opacity:.7}.st-row:hover .st-act button,.st-act button[aria-pressed="true"]{opacity:1}.st-act button[aria-pressed="true"]{background:var(--slate);color:var(--bone)}
.st-next{font-size:13px;padding:0 7px;height:22px;display:inline-flex;align-items:center;gap:2px}.st-next small{font-size:14px;color:var(--gold)}
.st-unban{align-self:flex-start;width:max-content}.starters .st-row{flex-wrap:wrap}.st-why{font-size:14px;line-height:1.35;color:var(--soft)}.st-num{justify-items:end;gap:1px;white-space:nowrap;font-size:14px}.st-num b{font-weight:600}.st-num small{font-size:13px;color:var(--soft)}.st-act.words{flex:0 0 100%;gap:6px}.st-act.words button{opacity:1;font-size:13px;padding:5px 9px;color:var(--soft)}.st-act.words button:hover{color:var(--bone);background:var(--slate)}.st-act button:focus-visible,.st-next:focus-visible,.st-unban:focus-visible{outline:2px solid var(--gold);outline-offset:1px}.st-max{font-size:13px;color:var(--soft);white-space:nowrap}.st-ctl .st-type{margin-left:auto}.st-why,.starters .st-alt{flex:0 0 100%}.st-inline .st-num{display:grid}.st-tl .ic{height:32px;object-fit:contain}
.pkrs-strip{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 14px;border-bottom:1px solid var(--rule)}
.pkrs-strip .pkrs{margin-left:0}.pkrs-cap{font-size:13px;color:var(--dust)}
.pkrs-mon{display:inline-flex;align-items:center;gap:2px;font:inherit;font-size:14px;color:inherit;background:none;border:1px solid var(--rule);border-radius:4px;padding:0 6px 0 0;cursor:pointer}
.pkrs-mon img{width:32px;height:24px;object-fit:cover;object-position:center 30%}.pkrs-mon.un{opacity:.6}
.sh-head{display:flex;gap:12px;align-items:center;margin-bottom:6px}
.sh-head .ic{width:56px;max-height:72px}.sheet>.sh-head{border:12px solid transparent;border-image:var(--win-img) 8 fill / 12px round;image-rendering:pixelated;padding:2px 4px;margin-bottom:10px}.sh-head .name{font-family:var(--pix);font-weight:400;font-size:28px;line-height:1;align-items:baseline}.sh-head .dx-no{font-size:16px}.sh-pct span{font-variant-numeric:tabular-nums}
.sh-pct{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px;color:var(--dust)}
.sh-pct .dx-prog{flex:1;height:6px}
.evo-tree,.evo-tree ul{list-style:none;margin:0;padding:0}.evo-tree ul{margin-left:16px;padding-left:12px;border-left:1px solid var(--rule)}
.evo{display:flex;align-items:center;gap:8px;min-height:36px;padding:2px 0}.evo .ic{width:36px;max-height:36px}.evo-t{flex:1;min-width:0}.evo-t strong{display:block;font-family:var(--pix);font-weight:400;font-size:20px;line-height:1}.evo-t small{color:var(--dust);font-size:13px}
.evo-c{font-style:normal;font-size:13px;color:var(--good)}.evo.un .evo-c{color:var(--dust)}.evo.un .ic{filter:grayscale(1) brightness(.6)}
.dx-evo{font-size:13px;color:var(--gold);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sheet h3{font-size:13px;font-weight:700;color:var(--bone);margin:10px 0 4px}
.pg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px}
.pg{background:var(--slate);border-radius:8px;padding:6px 8px;display:grid;gap:5px;align-content:start}.pg.wide{grid-column:1/-1}
.pg-h{display:flex;align-items:baseline;justify-content:space-between;font-size:13px;color:var(--dust)}
.pg-h b{font-family:var(--pix);font-weight:400;font-size:16px;line-height:1;color:var(--meh)}.pg.full .pg-h b{color:var(--good)}
.pg-row{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.pg-row .big{min-width:20px;height:20px}.pg-row:not(.wrap){gap:3px}
.pg-d{font-style:normal;display:inline-grid;place-items:center;min-width:22px;height:22px;border-radius:4px;background:var(--ink);color:rgba(163,157,175,.35);font-size:13px;line-height:1}
.pg-d.big{font-size:14px}.pg-d.on{color:var(--bone)}.pg-d.cap.on{color:var(--bad)}.pg-d.s1.on{color:var(--gold)}.pg-d.s2.on{color:var(--blue)}.pg-d.s3.on{color:var(--bad)}
.pg-d.slot{font-family:var(--pix);font-size:15px;padding:0 4px}.pg-d.slot.on{background:rgba(111,207,151,.18);color:var(--good)}
.pg-d.pg-egg b{display:block;width:12px;height:15px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:rgba(163,157,175,.25)}.pg-d.pg-egg.on b{background:var(--bone);box-shadow:inset -2px -2px 0 rgba(0,0,0,.18)}
.pg-bar{height:6px;border-radius:3px;background:var(--ink);overflow:hidden}.pg-bar i{display:block;height:100%;background:var(--gold)}.pg.full .pg-bar i{background:var(--good)}
.pg-n{list-style:none;margin:0;padding:0;display:grid;gap:3px;font-size:14px}.pg-n li{display:flex;align-items:center;gap:6px;color:var(--dust);min-width:0}.pg-n li.on{color:var(--bone)}.pg-n span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pg-n i{flex:none;width:14px;height:14px;border-radius:4px;display:grid;place-items:center;font-style:normal;font-size:13px;line-height:1;background:var(--ink);color:var(--good)}.pg-n .on i{background:rgba(111,207,151,.18)}
.pg-ok{color:var(--good);font-size:14px}
.eg-t{display:grid;gap:4px;margin-top:8px;font-size:14px}.eg-r{display:grid;grid-template-columns:minmax(64px,1fr) minmax(96px,1.5fr) minmax(76px,1.2fr) 44px;gap:8px;align-items:center}.eg-h{font-size:13px;color:var(--dust)}.eg-r>span:last-child{text-align:right}
.eg-r b{font-weight:600}.eg-r.t1 b{color:var(--blue)}.eg-r.t2 b{color:var(--gold)}.eg-r.t3 b{color:var(--bad)}.eg-r .pg-bar{display:block;height:4px;margin-bottom:2px}
.eg-leg{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px}.eg-leg small{font-size:13px;color:var(--good)}.eg-v{font-size:13px;color:var(--dust);padding:1px 8px;border-radius:999px;background:var(--ink)}.eg-v.on b{color:var(--gold)}
.eg-m{margin:10px 0 0;padding:0;list-style:none;font-size:13px;color:var(--dust);display:grid;gap:2px}.eg-m b{color:var(--bone);font-weight:600}.eg-c{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 10px;font-size:13px;margin:3px 0}
.pg-candy b{font-family:var(--pix);font-weight:400;font-size:20px;line-height:1}.pg-candy small{font-family:var(--pix);font-size:16px;color:var(--dust)}
.pg-ivs{display:grid;grid-template-columns:repeat(6,1fr);gap:4px}
.pg-ivs span{display:grid;grid-template-rows:28px auto auto;justify-items:center;gap:1px}
.pg-ivs i{align-self:end;width:100%;max-width:26px;background:var(--dust);border-radius:2px 2px 0 0}
.pg-ivs i.hi{background:var(--good)}.pg-ivs i.max{background:var(--gold)}
.pg-ivs b{font-family:var(--pix);font-weight:400;font-size:16px;line-height:1}.pg-ivs small{font-size:13px;color:var(--dust)}
.pg-f{font-size:13px;padding:1px 6px;border-radius:4px;background:var(--ink);color:var(--dust)}.pg-f.on{color:var(--good)}
.bm-list{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.bm-forms{display:flex;flex-wrap:wrap;gap:4px 10px;margin:4px 0}
.reroll{margin-top:8px;padding:8px 10px;border-radius:8px;border:1px solid var(--rule);font-size:14px}.reroll.yes{border-color:var(--good)}.reroll.no{opacity:.85}.alert{margin:0 0 10px;padding:8px 12px;border-radius:6px;font-weight:700;font-size:14px}
.alert.shiny{background:rgba(242,193,78,.18);color:var(--gold);border:1px solid var(--gold);animation:glow 1.6s ease-in-out infinite}
.alert.hunt{background:rgba(108,197,124,.15);color:var(--good);border:1px solid var(--good)}
@keyframes glow{50%{box-shadow:0 0 0 3px rgba(242,193,78,.25)}}
@media (prefers-reduced-motion:reduce){.alert.shiny{animation:none}}
.balls{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:8px;font-size:13px;color:var(--bone)}
.ball{display:inline-flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}
.ball img{width:16px;height:16px;image-rendering:pixelated}
.ac-row{display:flex;justify-content:space-between;gap:12px;font-size:14px;line-height:1.7}.ac-row small{font-weight:400;opacity:.7;margin-left:4px}.ac-two{display:grid;grid-template-columns:1fr auto;gap:0 12px;line-height:1.4;padding:6px 0;border-top:1px solid var(--rule)}.ac-two:first-child{border-top:0;padding-top:0}.ac-two b,.ac-two small:last-child{text-align:right}.ac-two small{margin:0;opacity:1;font-size:13px;color:var(--soft)}.ac-two small.good{color:var(--good)}.ac-two small.bad{color:var(--bad)}.ac-h{margin:10px 0 2px}.ac-x{margin-top:8px}.ac-row b.good{color:var(--good)}.ac-row b.bad{color:var(--bad)}
.fp-row{padding:8px 0;border-top:1px solid var(--rule)}.fp-row:first-child{border-top:0;padding-top:0}.fp-row:last-child{padding-bottom:0}.fp-h{display:flex;align-items:baseline;gap:8px;list-style:none}summary.fp-h{cursor:pointer}.fp-h::-webkit-details-marker{display:none}.fp-n{font:400 20px/1 var(--pix)}.fp-s{font-size:14px;font-weight:700}.fp-s.good{color:var(--good)}.fp-s.meh{color:var(--meh)}.fp-s.bad{color:var(--bad)}.fp-w{margin-left:auto;font-size:14px;color:var(--dust);white-space:nowrap}summary.fp-h .fp-w::after{content:" ▸"}details[open]>summary.fp-h .fp-w::after{content:" ▾"}.card>.fp-row+.why{margin-top:8px;font-size:14px}
.ln{display:grid;grid-template-columns:70px minmax(0,1fr);gap:8px;align-items:center;margin-top:6px;font-size:14px}.ln>i{font-style:normal;color:var(--dust)}.ln>div{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}.ln .dim{color:var(--dust)}.ln .tbadge{display:block}
.tm{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin-bottom:8px}.tm>div{position:relative;display:grid;justify-items:center;align-content:end;gap:1px;min-height:52px;padding:3px 0;background:var(--slate);border:1px solid var(--rule);border-radius:6px;font-size:13px;cursor:help;overflow:hidden}.tm img{height:30px;max-width:100%;object-fit:contain;image-rendering:pixelated}.tm>.top span{color:var(--gold);font-weight:700}.tm>.al{border-color:var(--meh)}.tm em{position:absolute;top:0;right:3px;font-style:normal;color:var(--meh)}
.frame.todo{border-width:12px;border-image-width:12px;padding:0 4px}.todo>div{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:center;padding:7px 0;cursor:help}.todo>div+div{border-top:1px solid var(--rule)}.todo img{width:42px;height:32px;object-fit:contain;image-rendering:pixelated}.todo b{display:block;font:400 22px/1 var(--pix);color:var(--gold)}.todo small{display:block;font-size:14px;line-height:1.35;color:var(--dust);margin-top:2px}.todo s{text-decoration-color:var(--bad)}.todo>div>span:first-child{grid-column:1/-1}
.folds{padding:6px 14px 14px}details.sec.shut,details.sec.shut:not([open]){padding:0;border-top:1px solid var(--rule)}details.sec.shut>summary{display:flex;align-items:center;gap:8px;padding:9px 0}details.sec.shut>summary h2{margin:0}details.sec.shut>summary h2::after{content:none!important}details.sec.shut>summary::before{content:"▸";color:var(--gold);font-size:13px;width:10px}details.sec.shut[open]>summary::before{content:"▾"}details.sec.shut>summary span{margin-left:auto;font-size:14px;color:var(--dust)}details.sec.shut[open]{padding-bottom:12px}#rc-body-battle>details.sec.shut{margin:0 14px 14px}
.r-top{padding-bottom:4px}.r-head{display:flex;align-items:center;gap:12px}.r-head .big{font:400 48px/.8 var(--pix);color:var(--gold)}.r-sub{display:flex;flex-wrap:wrap;gap:0 12px;font-size:14px;color:var(--dust)}.r-sub .meta{font-size:14px;margin:0}
.frame.gt{border-width:12px;border-image-width:12px;padding:4px}.gt-p{display:flex;justify-content:center;align-items:center;gap:14px}.gt-p>div{display:grid;justify-items:center;gap:4px}.gt-p .ic{width:64px;max-height:64px}.gt-p b{font:400 22px/1 var(--pix)}.gt-p>i{font:400 26px/1 var(--pix);color:var(--gold)}.gt ul{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:3px;font-size:14px}.good{color:var(--good)}
.gl{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;cursor:help}.gl>span:first-child{grid-column:1/3}.gl+.gl{border-top:1px solid var(--rule)}.gl:first-child{padding-top:0}.gl:last-child{padding-bottom:0}.gl b{display:block;font-size:14px}.gl small{font-size:14px;color:var(--dust)}.gl em{font:400 22px/1 var(--pix)}
.gk{display:flex;flex-wrap:wrap;gap:6px 14px}.gk span{display:inline-flex;align-items:center;gap:6px}
.mini-bar[hidden]{display:none!important}.rc.mini{top:auto;bottom:0;left:0;width:auto;height:${STRIP_HEIGHT}px;min-height:0;overflow:hidden;border-left:0;border-top:2px solid var(--rule)}.rc.mini>.top,.rc.mini>[role=tabpanel],.rc.mini>.grip{display:none}
.mini-bar{display:flex;align-items:center;gap:10px;height:100%;padding:0 12px}.mini-list{display:flex;flex:1;min-width:0;gap:0 24px;align-items:center;justify-content:center}.mini-m{font-size:14px;color:var(--dust)}
.mini-p{display:flex;align-items:center;gap:10px;min-width:0}.mini-p .ic{width:42px}.mini-t{min-width:0}.mini-t small{display:block;font-size:14px;line-height:1.2;color:var(--dust);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mini-t .move{display:block;font-size:26px;line-height:.95;margin:0;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mini-e{font-size:14px;white-space:nowrap}.mini-p.win .mini-e,.mini-p.cat .move,.mini-p.cat .mini-e{color:var(--good)}.mini-p.lose .mini-e{color:var(--bad)}.mini-p.close .mini-e{color:var(--meh)}.mini-p.sw .move{color:var(--sky)}.mini-p.dimmed .move{color:var(--bone)}
.rc.float.mini{top:16px;bottom:auto;left:auto;right:16px;width:340px;height:auto;resize:none;border:2px solid var(--rule)}.rc.float.mini .mini-bar{padding:8px 10px;cursor:move}.rc.float.mini .mini-list{display:grid;gap:8px;justify-content:stretch}.rc.float.mini .mini-t{flex:1}
.is-row{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid var(--rule)}.is-row:first-child{border-top:0;padding-top:0}.is-ic{flex:none;min-width:32px}.is-sw{min-width:0;flex:1;font-size:14px;line-height:1.5}.is-sw s{color:var(--dust);text-decoration-color:var(--bad)}.is-sw b{color:var(--good)}.is-sw small{display:block;font-size:13px;line-height:1.35;color:var(--soft);margin-bottom:5px}
.tm-h{font-size:13px;font-weight:700;color:var(--bone);margin:0 0 6px}
.tm-h + *{margin-bottom:10px}
.nb.hunt{outline:1px solid var(--good)}.nb.best{border-color:var(--gold)}.nb .nb-c{color:var(--good)}
.nb .lv{font-family:inherit;font-size:13px;margin-left:auto}
.reasons{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:4px}
.reasons li{font-size:13px;padding:2px 8px;border-radius:4px;background:rgba(242,193,78,.12);color:var(--gold)}
.bm{display:grid;gap:6px}
.bm-name{font-family:var(--pix);font-size:20px;line-height:1;color:var(--bone)}
.bm .bm-forms{display:grid;gap:3px;margin:0}
.bm-form{display:flex;align-items:center;gap:6px;font-size:14px;margin:0;color:var(--bone)}
.bm-form.r1{--rc:var(--good)}.bm-form.r2{--rc:var(--blue)}.bm-form.r3{--rc:var(--violet)}.bm-form.r4{--rc:var(--gold)}.bm-form.r5,.bm-form.r6,.bm-form.r7,.bm-form.r8{--rc:var(--bad)}
.bm-form .bm-dot{width:8px;height:8px;border-radius:50%;background:var(--rc,var(--dust));flex:none}
.bm-form b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.bm-form em{font-style:normal;font-size:13px;color:var(--rc,var(--dust))}
.bm-tod{margin-left:auto;display:flex;gap:2px;flex:none}
.bm-tod i{width:9px;height:9px;border-radius:2px;background:rgba(163,157,175,.18)}
.bm-tod i.on.t0{background:#F0A35E}.bm-tod i.on.t1{background:var(--gold)}.bm-tod i.on.t2{background:var(--violet)}.bm-tod i.on.t3{background:var(--blue)}
.bm-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.bm-stats div{background:var(--ink);border-radius:4px;padding:3px 6px;display:grid}
.bm-stats div.none b{color:var(--dust)}
.bm-stats b{font-family:var(--pix);font-weight:400;font-size:20px;line-height:1;color:var(--gold)}
.bm-stats small{font-size:13px;color:var(--dust)}
.bm-route{border-top:1px solid var(--rule);padding-top:6px;font-size:14px}
.bm-route summary{cursor:pointer;display:flex;align-items:center;gap:8px}
.rt-reach{margin-left:auto;font-size:13px;color:var(--gold)}
.rt{display:flex;align-items:flex-start;gap:6px;margin-top:6px}
.rt-k{flex:none;width:66px;padding-top:2px;font-size:13px;color:var(--dust);display:grid;gap:3px;justify-items:start}
.rt-p{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:3px}
.rt-b{font-family:var(--pix);font-size:16px;line-height:1;padding:3px 6px;border-radius:4px;background:var(--ink)}
.rt-b.maybe{outline:1px dashed var(--meh)}.rt-b small{color:var(--meh);margin-left:3px;font-size:14px}
.rt-p i{color:var(--dust);font-style:normal}
.rt-w{font-size:13px;color:var(--gold);margin-left:4px}.pg-more summary{cursor:pointer;font-size:13px;color:var(--soft)}.pg-more summary:hover{color:var(--bone)}.pg-more small{display:block;margin-top:4px}
.hprow{display:flex;align-items:center;gap:8px;margin:8px 0 2px}
.hprow .hp{flex:1;margin:0}
.hpn{font-size:13px;color:var(--dust);font-variant-numeric:tabular-nums;white-space:nowrap}
.foe .catch{border-top:1px solid var(--rule)}.catch .reasons{margin-top:0}details.fold{margin:0;border-top:0;padding:6px 14px}details.fold>summary{font-size:14px;font-weight:600;color:var(--bone);padding:6px 0}details.fold>.grid,details.fold>.card{margin-top:6px}
.rar{display:inline-flex;align-items:center;gap:2px;margin-left:2px;white-space:nowrap;font-size:13px;font-weight:400;color:var(--rc,var(--dust))}
.rar i{width:7px;height:7px;border-radius:50%;background:rgba(163,157,175,.3)}.rar i.on{background:var(--rc,var(--dust))}
.rar i:last-of-type{margin-right:4px}
.rar b{margin-left:5px;font-weight:700;color:var(--bone)}
.rar.r1{--rc:var(--good)}.rar.r2{--rc:var(--blue)}.rar.r3{--rc:var(--violet)}.rar.r4{--rc:var(--gold)}
.rar.r5,.rar.r6,.rar.r7,.rar.r8{--rc:var(--bad)}
.tier{display:flex;align-items:center;gap:4px;font-size:13px;color:var(--dust);margin-top:2px}
.tier img{width:16px;height:16px;image-rendering:pixelated}
.tier.t1{color:var(--blue)}.tier.t2{color:var(--gold)}.tier.t3{color:#5FD3C8}.tier.t4{color:var(--violet)}
.dx-bar{z-index:1;background:var(--win-c);padding:10px 14px 8px;border-bottom:1px solid var(--rule)}
.chipbtn{all:unset;cursor:pointer;flex:none;font-size:13px;padding:4px 10px;border-radius:999px;border:1px solid var(--rule);color:var(--dust);white-space:nowrap}
.chipbtn:hover{color:var(--bone)}
.chipbtn[aria-pressed="true"]{border-color:var(--gold);color:var(--gold);background:rgba(242,193,78,.1)}
.chipbtn.sm{padding:3px 9px}
.chipbtn[disabled]{opacity:.35;cursor:default}
.dx-filters{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;margin-bottom:6px}.dx-filters::-webkit-scrollbar{display:none}
.dx-filters .chipbtn small{font-family:var(--pix);font-size:14px;line-height:1;margin-left:5px;opacity:.8}
.dx-row2{display:flex;gap:8px;align-items:center}
.dex-search{all:unset;flex:1 1 100px;min-width:0;font-size:14px;padding:4px 10px;border-radius:6px;background:var(--ink);border:1px solid var(--rule);color:var(--bone)}
.dex-search::placeholder{color:var(--dust)}
.dex-search:focus{border-color:var(--gold)}.st-type:focus{border-color:var(--gold)}
.dx-sort{flex:none}.dx-sort button{width:auto;padding:0 8px;font-size:13px;height:24px}
.dx-pager{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;font-size:13px;color:var(--dust)}
.dx-list{list-style:none;margin:0;padding:0 10px 4px;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px}
.dx{display:flex;flex-direction:column;gap:4px;background:var(--slate);border:2px solid color-mix(in srgb,var(--win-i) 45%,var(--rule));border-radius:6px;padding:6px 8px;min-width:0}
.dx-top{display:flex;gap:6px;align-items:center;min-width:0}
.dx .ic{width:36px;height:28px;object-fit:contain;image-rendering:pixelated;flex:none}
.dx.art{padding:0;overflow:hidden;gap:0}
.dx-pic{position:relative;height:84px;background:var(--art) center/cover no-repeat;border-bottom:1px solid var(--rule)}
.dx-pic.card{background-position:center 22%}
.dx-pic.official{background:var(--art) right -6px bottom -18px/auto 125% no-repeat,radial-gradient(circle at 70% 40%,color-mix(in srgb,var(--t1) 70%,#fff 10%) 0,transparent 70%),linear-gradient(135deg,color-mix(in srgb,var(--t1) 55%,#1c1822),color-mix(in srgb,var(--t2) 45%,#1c1822))}
.dx-pic .dx-no{position:absolute;top:4px;left:4px;font-size:14px;color:var(--bone);background:rgba(20,17,26,.7);border-radius:3px;padding:1px 4px}
.dx-marks{position:absolute;top:4px;right:4px;display:flex;gap:3px;align-items:center;background:rgba(20,17,26,.7);border-radius:3px;padding:1px 4px}
.dx-pic .ic{position:absolute;left:4px;bottom:-12px;width:40px;height:32px;filter:drop-shadow(0 2px 2px rgba(0,0,0,.7))}
.dx-body{display:grid;gap:4px;padding:6px 8px 7px 48px}
.dx-body .dx-name{min-height:16px}
.dx-body .dx-foot{margin-left:-40px}.dx-body .dx-prog{margin-left:-40px;width:calc(100% + 40px)}
.dx.art:hover .dx-pic{filter:brightness(1.08)}
.dx-un .dx-pic{filter:grayscale(1) brightness(.6)}
.dx-shiny{box-shadow:0 0 0 1px var(--gold)}
.sh-art{min-height:170px;margin:0 0 10px;border-radius:8px;display:flex;align-items:flex-end;padding:0 10px 8px;background:linear-gradient(180deg,rgba(20,17,26,0) 45%,rgba(20,17,26,.92) 100%),var(--art) center/cover no-repeat}
.sh-art .sh-head{margin:0;width:100%}.sh-art .name,.sh-art .sh-pct span{text-shadow:0 1px 2px #000}.sh-art .ic{filter:drop-shadow(0 2px 2px rgba(0,0,0,.6))}
.sh-art.card{background-position:center 25%}
.sh-art.official{background:linear-gradient(180deg,rgba(20,17,26,0) 55%,rgba(20,17,26,.85) 100%),var(--art) right -10px top -10px/auto 120% no-repeat,radial-gradient(circle at 72% 38%,color-mix(in srgb,var(--t1) 75%,#fff 12%) 0,transparent 65%),linear-gradient(135deg,color-mix(in srgb,var(--t1) 60%,#1c1822),color-mix(in srgb,var(--t2) 50%,#1c1822))}
.dx-un{opacity:.55}
.dx-un .ic{filter:brightness(0) opacity(.5)}
.dx-main{flex:1;min-width:0}
.dx-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dx-name strong{font-family:var(--pix);font-weight:400;font-size:19px;line-height:1}
.dx-sub{display:flex;align-items:center;gap:4px;min-height:16px}
.dx-no{font-family:var(--pix);font-size:15px;line-height:1;color:var(--dust)}
.dx-sub .pkrs{font-size:13px;padding:0 3px}.dx-sub .hunt-star{color:var(--good);font-size:13px}
.dx-sh{color:var(--gold);font-size:13px}.dx-pa{font-size:13px;font-weight:700;color:var(--good);border:1px solid var(--good);border-radius:3px;padding:0 3px;line-height:1.3}
.dx-foot{display:flex;justify-content:space-between;align-items:center}
.dx-iv{font-family:var(--pix);font-size:18px;line-height:1;color:var(--bone);white-space:nowrap}.dx-iv small{font-size:14px;color:var(--dust);margin-left:2px}
.dx-iv.max{color:var(--gold)}.dx-iv.hi{color:var(--good)}.dx-iv.lo{color:var(--dust)}
.dx-candy{display:flex;align-items:center;gap:2px;font-family:var(--pix);font-size:18px;line-height:1}
.dx-candy img{width:18px;height:18px;image-rendering:pixelated}
.dx-candy small{font-size:14px;color:var(--dust)}
.dx-prog{width:100%;height:5px;border-radius:3px;background:var(--ink);overflow:hidden}
.dx-prog i{display:block;height:100%;background:var(--dust)}
.dx-prog.ready i{background:var(--good)}
.grow{flex:1;min-width:0}
.pick .who{font-size:13px}.pk{display:grid;grid-template-columns:auto 1fr auto;grid-template-areas:"ic who mult" "ic mv mult";align-items:center;column-gap:8px}.pk .ic{grid-area:ic;width:34px;max-height:44px}.pk .who{grid-area:who;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pk .move{grid-area:mv;font-size:26px;margin:2px 0 0;overflow-wrap:anywhere}.pk .mult{grid-area:mult;font-size:20px}
.mult{font-family:var(--pix);font-size:26px;line-height:1;padding:2px 8px;border-radius:6px}
.ko{color:var(--bad)}.ko.maybe{color:var(--meh)}
.name .verdict{margin-left:auto}
details.more{margin-top:8px;border-top:1px dashed var(--rule);padding-top:6px}
details.more summary{cursor:pointer;font-size:13px;color:var(--dust);list-style:none}
details.more summary::before{content:"▸ ";color:var(--gold)}
details.more[open] summary::before{content:"▾ "}
.mvlist{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px}
.mvlist li{display:flex;align-items:center;justify-content:space-between;gap:6px}
.mvname{font-family:var(--pix);font-size:20px;line-height:1}
.effs{display:flex;gap:4px}
.eff{display:inline-flex;align-items:center;gap:2px;font-family:var(--pix);font-size:20px;line-height:1;padding:1px 6px;border-radius:4px}
.ic.xs{width:20px;max-height:20px}
.h-env{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.env{font-family:var(--body);font-weight:400;font-size:13px;color:var(--bone);background:var(--ink);border-radius:999px;padding:1px 8px}.env.foe{color:var(--bad)}details.sec{padding:12px 14px}details.sec:not([open]){padding-bottom:4px}details.sec>summary{list-style:none;cursor:pointer}details.sec>summary::-webkit-details-marker{display:none}details.sec>summary h2::after{content:" ▾";color:var(--dust)}details.sec:not([open])>summary h2::after{content:" ▸"}.spd{margin-right:4px;font-size:13px}.stg{font-size:13px;font-weight:700;padding:1px 6px;border-radius:4px}.stg.sup{background:rgba(111,207,151,.18);color:var(--good)}.stg.sdn{background:rgba(232,92,92,.18);color:var(--bad)}.rname{align-items:center;flex-wrap:wrap;justify-content:flex-start}.rname strong{margin-right:2px}.weak{display:inline-flex;align-items:center;gap:2px;font-size:13px;color:var(--bad)}.weak .tbadge{height:16px;width:36px}.weak .type{font-size:13px;padding:0 5px}.dmgn{margin-left:auto;font-family:var(--pix);font-size:16px;color:var(--bad)}.dmgn.ko{background:var(--bad);color:#1A0E10;padding:0 5px;border-radius:3px}.hp2{display:flex;height:8px;border-radius:4px;background:#15131A;overflow:hidden;margin-top:5px}.hp2 i{display:block;height:100%}.hp2 .keep{background:var(--good)}.hp2 .hit{background:repeating-linear-gradient(135deg,var(--bad) 0 3px,#9b3a3a 3px 6px)}.ball small{font-size:13px;color:var(--dust);margin-left:2px}.ball.best{outline:2px solid var(--gold);outline-offset:1px;border-radius:4px;padding:0 3px}.rseg{display:flex;gap:3px;margin:5px 0 3px}.rseg i{flex:1;max-width:28px;height:7px;border-radius:2px;background:#15131A}.rseg i.on{background:var(--gold)}.wstrip{display:grid;grid-template-columns:repeat(auto-fill,minmax(30px,1fr));gap:3px;margin-top:10px}.wt{position:relative;height:30px;border-radius:4px;display:flex;align-items:flex-start;justify-content:flex-start;padding:2px 3px;--wc:var(--good);background:color-mix(in srgb,var(--wc) 10%,var(--ink));border:1px solid color-mix(in srgb,var(--wc) 40%,transparent)}.wt.meh{--wc:var(--meh)}.wt.bad{--wc:var(--bad)}.wt.boss{box-shadow:inset 0 0 0 1px var(--gold)}.wt b{font-family:var(--pix);font-weight:400;font-size:15px;line-height:1;color:var(--bone)}.wstrip+.btn{margin-top:10px}.wt img{position:absolute;right:1px;bottom:1px;width:14px;height:14px;image-rendering:pixelated}.wt .cap{position:absolute;right:3px;bottom:1px;font-style:normal;color:var(--bad);font-size:13px}.wt .gift{position:absolute;left:3px;bottom:0;font-style:normal;color:var(--gold);font-size:13px}.mult.swp{background:rgba(111,168,255,.18);color:var(--sky)}.swapc .move{font-size:22px}.swapc .hp2{margin:6px 0 3px}.alt{font-size:13px;color:var(--dust);margin-top:3px}.alt b{color:var(--bone)}.pp{color:var(--bad);font-weight:700}.tballs{margin-left:auto;display:inline-flex;gap:3px}.tballs i{width:9px;height:9px;border-radius:50%;border:1px solid var(--dust);background:none}.tballs i.on{background:var(--bad);border-color:var(--bad)}.hp{position:relative}.hp .tick{position:absolute;top:0;bottom:0;width:2px;background:var(--ink)}.shield{color:var(--sky)}.st{font-size:13px;font-weight:700;padding:1px 6px;border-radius:4px;color:#1A1420}.st.st1,.st.st2{background:#B07BD6}.st.st3{background:#E8C64A}.st.st4{background:#9AA0B4}.st.st5{background:#8FD3F0}.st.st6{background:#F08A5D}.rname .st{padding:0 5px}.rc[hidden]{display:none!important}.bk{display:flex;gap:6px;flex-wrap:wrap}.opts .meta{font-size:13px}.rh{display:flex;align-items:flex-end;gap:3px;height:70px;margin:4px 0 4px;padding:4px;background:var(--ink);border-radius:6px}.rh span{flex:1;max-width:18px;background:var(--dust);border-radius:2px 2px 0 0;opacity:.6}.rh span.best{background:var(--gold);opacity:1}.rh span.cur{background:var(--blue);opacity:1}.rec{margin-top:2px}.rec.up{color:var(--gold);font-weight:700}.egglist{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.egg{font-size:13px;background:var(--ink);border-radius:999px;padding:2px 8px;border:1px solid var(--ec,var(--rule))}.egg.t1{--ec:var(--blue)}.egg.t2{--ec:var(--violet)}.egg.t3{--ec:var(--gold)}.egg.t4{--ec:var(--bad)}.foe{min-width:0}.foe-info{font-size:13px;color:var(--dust);margin-top:6px;overflow-wrap:anywhere}.foe-info b{color:var(--bone);font-weight:600}.foe .mvs{display:grid;grid-template-columns:1fr 1fr;gap:3px;margin-top:6px}.foe .mvs .mv{font-size:13px;padding:2px 6px;border-radius:4px;border:1px solid color-mix(in srgb,var(--tc,var(--rule)) 45%,var(--rule));background:color-mix(in srgb,var(--tc,var(--rule)) 10%,transparent);color:var(--bone);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.foe .mvs .mv::before{content:"";display:inline-block;width:6px;height:6px;margin-right:5px;vertical-align:1px;background:var(--tc,var(--dust))}.foe .mvs .mv.danger{background:rgba(240,117,114,.16);border-color:rgba(240,117,114,.6);color:#FFC2C0}.foe .chips{display:flex;flex-wrap:wrap;gap:3px;margin-top:6px}.foes-note{font-size:13px;color:var(--dust);margin:-4px 0 8px}.mk{white-space:nowrap;font-family:inherit;font-size:14px;color:var(--dust);margin-left:5px;vertical-align:middle}.plan{font-size:13px;color:var(--sky);margin-top:4px;padding:3px 6px;border-radius:4px;background:rgba(111,168,255,.12)}.plan b{color:var(--bone)}.plan.tera{color:#E8A6FF;background:rgba(200,120,255,.12)}.alt.power{color:var(--sky)}.learn .lm{display:flex;align-items:center;gap:6px;font-size:14px;padding:3px 0}.learn .lm b{flex:1;min-width:0}.learn .lm .rseg{flex:none;width:90px;margin:0}.learn .lm.new b{color:var(--gold)}.learn .lm.out{opacity:.7}.lm.out b{text-decoration:line-through}.risks{display:grid;gap:0}
.risk{padding:4px 2px;border-bottom:1px solid var(--rule)}.risks .ic.sm{width:22px;max-height:30px}.risk .row{gap:6px}.risk .rname{font-size:14px}.risk .hp2{height:5px;margin-top:3px}.me{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:help;border-color:var(--good)}.me-l{margin-top:6px;font-size:14px}.me-l>div{display:flex;justify-content:space-between;gap:8px;padding:3px 0;color:var(--dust)}.me-l>div>b{font-weight:400}.me-l>div.top>b{font-weight:700}.me-l b{color:var(--bone)}.me-l small{font-size:13px}.bk.lang{flex-basis:100%;align-items:center;gap:8px}.lang .seg button{width:auto;padding:0 10px;font-size:14px}
.me.warn{border-color:var(--meh)}.me-t{font-size:14px;color:var(--dust)}.me-p{display:inline-flex;align-items:center;gap:5px;font-size:14px;color:var(--bone)}.me-n{font-style:normal;font-size:13px;font-weight:700;color:var(--ink,#111);background:var(--good);border-radius:50%;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center}.me.warn .me-n{background:var(--meh)}.abw{color:var(--meh);font-size:13px;cursor:help;white-space:nowrap}.held{display:flex;flex-direction:column;gap:4px}.held-row{display:flex;align-items:center;gap:3px;flex-wrap:wrap}.held-row .hi{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border:1px solid var(--rule);border-radius:5px;background:var(--slate);cursor:help;font-size:13px;padding:0 2px}.held-row .hi img{height:22px;image-rendering:pixelated}.held-row .hi small{position:absolute;right:1px;bottom:-2px;font-size:13px;color:var(--bone)}.held-row .hi.warn{border-color:var(--bad);background:color-mix(in srgb,var(--bad) 15%,transparent)}.hp .pv.sure{background:var(--hit)}.hp .pv{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(135deg,var(--hit) 0 3px,transparent 3px 6px);pointer-events:auto}.dlt{font-size:13px;color:var(--bad);font-variant-numeric:tabular-nums;animation:rcfade 4s ease-out forwards}@keyframes rcfade{0%{opacity:1}80%{opacity:1}100%{opacity:.35}}.race{margin-left:2px;font-size:16px;font-weight:700;line-height:1}.race.win{color:var(--good)}.race.lose{color:var(--bad)}.race.close{color:var(--meh)}.threat{font-size:14px;color:var(--dust);margin:4px 0 2px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;cursor:help}.threat b{color:var(--bone)}.threat.est b{font-style:italic}.threat .tank{color:var(--good);flex-basis:100%}.dmgn.est{font-style:italic}.catchc{border-color:var(--good)}.mult.cap{color:var(--good);background:rgba(108,197,124,.18)}.cdy{padding:0 5px 0 0}.cdy b{font-size:13px;color:var(--dust)}.cdy.ready{border-color:var(--gold)}.cdy.ready b{color:var(--gold)}.tera{gap:4px}.tp{display:inline-flex;align-items:center;gap:1px;cursor:help}.tp img{height:26px;image-rendering:pixelated;margin:-4px -2px -4px 0}.tp.ok{opacity:.55}.bd{display:flex;flex-direction:column;gap:4px}.bd-row{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--bone)}.bd-ic{height:30px;image-rendering:pixelated;margin:-4px 0}.bd-nat,.bd-ab,.bd-p{display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border:1px solid var(--rule);border-radius:5px;background:var(--slate);cursor:help;white-space:nowrap}.bd-nat i,.bd-ab i{font-style:normal;font-size:13px;color:var(--good)}.bd-ab i{color:var(--dust)}.bd-nat.alt,.bd-ab.alt{border-style:dashed}.bd-p{margin-left:auto;font-size:13px}.bd-p.on{color:var(--good)}.bd-p.go{color:var(--gold);border-color:var(--gold)}.bd-p.bad{color:var(--bad)}.bd-p.lock{color:var(--dust)}.bd-mv{display:flex;align-items:center;gap:6px;margin:-2px 0 4px;font-size:14px;color:var(--dust);cursor:help}.bd-mv span{flex:1;min-width:0}.bd-mv i{font-style:normal;color:var(--good)}.bd-mv button{padding:1px 8px;border:1px solid var(--gold);border-radius:5px;background:var(--slate);color:var(--gold);font:inherit;cursor:pointer}.ct{--rc:var(--dust);position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:30px;padding:0 2px;border:1px solid var(--rc);border-radius:6px;background:color-mix(in srgb,var(--rc) 12%,transparent);cursor:help}.ct img{height:30px;image-rendering:pixelated}.ct b{font-size:13px;color:var(--bone)}.ct i{position:absolute;right:1px;bottom:-1px;font-style:normal;font-size:13px;color:var(--dust)}.ct:not(.here){opacity:.8}.ct.r1{--rc:var(--good)}.ct.r2{--rc:var(--blue)}.ct.r3{--rc:var(--violet)}.ct.r4{--rc:var(--gold)}.ct.r5,.ct.r6,.ct.r7,.ct.r8{--rc:var(--bad)}
.rname{display:flex;gap:6px}
.meta.bad{color:var(--bad)}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}
.empty p{margin:0;max-width:260px}
.empty-ic{width:48px;height:48px;image-rendering:pixelated;opacity:.85}
.skel{padding:16px 14px;display:grid;gap:10px}
.skel i{display:block;height:14px;border-radius:4px;background:linear-gradient(90deg,var(--slate) 0%,var(--rule) 50%,var(--slate) 100%);background-size:200% 100%;animation:skel 1.2s linear infinite}
.skel i.short{width:60%}
@keyframes skel{to{background-position:-200% 0}}
.runl{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:2px}
.runl li{display:flex;align-items:baseline;gap:8px;font-size:13px;padding:3px 4px;border-bottom:1px solid var(--rule);min-width:0}
.runl small{font-size:13px}.runl b{font-family:var(--pix);font-weight:400;font-size:18px;line-height:1;width:34px;color:var(--gold)}.runl small{color:var(--dust)}
.runl em{margin-left:auto;font-style:normal;color:var(--bad);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.rw-list{display:grid;gap:8px}.rw .name{font-family:var(--pix);font-weight:400;font-size:22px;line-height:1;align-items:center}.rw .name .lv{font-size:18px}.rw .name .verdict{font-family:var(--body);font-weight:700}.frame.rw{border-width:12px;border-image-width:12px;padding:2px 4px}.reroll{display:flex;align-items:center;gap:8px}.reroll .lv{margin-left:auto}
.rw-ic{width:32px;height:32px;image-rendering:pixelated;flex:none}
.held{margin:0;padding-left:18px;font-size:14px}
.caps{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.caps span{font-size:13px;border:1px solid var(--gold);color:var(--gold);border-radius:4px;padding:0 6px}
@media (prefers-reduced-motion:reduce){.skel i{animation:none}.ic.bob,.flash,.enter{animation:none}.hp i,.switch input::after{transition:none}}
.capl{padding:8px 10px}.cap-h{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.cap-h img{width:20px;height:20px;image-rendering:pixelated}.cap-p{font-family:var(--pix);font-size:16px;color:var(--gold)}.cap-h>b:last-of-type{margin-left:auto}.cap-ok{color:var(--good)}.cap-no{color:var(--bad)}.rolls{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;align-items:center}.roll{font-size:13px;padding:1px 6px;border-radius:4px;background:var(--ink);color:var(--dust)}.roll.ok{color:var(--good)}.roll.no{color:var(--bad)}.rolls .meta{margin-left:auto;font-size:13px}.acc{white-space:nowrap}.ftip{position:fixed;z-index:10;max-width:280px;white-space:pre-line;font:13px/1.35 var(--body);color:var(--bone);background:#15131A;border:1px solid var(--gold);border-radius:6px;padding:5px 8px;pointer-events:none}[tabindex='0']:focus-visible{outline:2px solid var(--gold);outline-offset:1px;border-radius:3px}.slp{font-size:13px;color:var(--sky);font-weight:700;white-space:nowrap}.ballc{width:22px;height:22px;image-rendering:pixelated}@media (prefers-reduced-motion:reduce){.enter,.flash,.ic.bob{animation:none}.hp i,.switch input::after{transition:none}}
.envbar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:10px 12px 0}.envbar .tballs{margin-left:auto}
.dossier{padding:8px 8px 14px}.dossier .foes-note{margin:2px 6px 6px}
.foes{display:grid;gap:4px}
@container (min-width:560px){.foes{grid-template-columns:1fr 1fr}}
.frame.foe{border-width:12px;border-image-width:12px;padding:2px 4px 4px}
.foe-top .nm{font-family:var(--pix);font-weight:400;font-size:24px;line-height:1}
.foe .verdict.drop{background:none;color:var(--bad);box-shadow:inset 0 0 0 1px var(--bad)}.foe .verdict.later{background:none;color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
.foe-b{margin-top:4px}.ans+.foe-b,.ans+.ans{margin-top:10px;padding-top:8px;border-top:1px dashed color-mix(in srgb,var(--bone) 22%,transparent)}.say{font-size:14px;line-height:1.4;margin-top:5px;color:var(--bone)}.say>small{display:block;font-size:14px;color:var(--dust)}.say>small.warn{color:var(--meh)}.say .race{margin:0;font-size:14px;line-height:inherit}.catchc .lead{color:var(--good)}.swapc .lead{color:var(--sky)}.say .spd{margin:0;font-size:inherit}
.ans .pk{grid-template-columns:auto 1fr auto}.ans .pk .move{font-size:32px;line-height:.95;color:var(--gold)}
.ans .pk .ic{width:46px;max-height:46px}.ans .who{font-size:14px;color:var(--dust)}.ans .why{font-size:14px;color:var(--bone);margin-top:3px}
.ans .plan,.ans .alt{margin-top:5px}
.ans.catchc .move{color:var(--good)}.alt.ally{color:var(--bad)}.ans.swapc .move{color:var(--sky)}
.loose{display:grid;gap:6px;margin-bottom:6px}.loose .ans{margin:0;border:0;background:var(--slate);border-radius:6px;padding:8px 10px}
.foe .catch{margin-top:8px;padding-top:8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.foe .catch .reasons,.foe .catch .balls{margin:0}.foe .catch .balls{margin-left:auto}
.gts{padding:4px 10px}
.gx-row{display:grid;grid-template-columns:38px 12px minmax(0,1fr);align-items:center;gap:2px;padding:5px 0}
.gx-row+.gx-row{border-top:1px solid var(--rule)}
.gx-me{display:grid;justify-items:center;cursor:help}.gx-me img{height:34px;image-rendering:pixelated}.gx-me b{font-size:13px;font-weight:400;line-height:1;color:var(--dust);margin-top:-2px}
.gx-arr{color:var(--dust);font-size:13px;text-align:center}
.gx-offers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.gx-o{position:relative;display:flex;align-items:center;min-width:0;height:40px;padding-right:6px;border:1px solid transparent;border-radius:6px;background:var(--ink);cursor:help}
.gx-o img{height:36px;margin-left:-3px;flex:none;image-rendering:pixelated}
.gx-n{margin-left:auto;display:grid;justify-items:end;gap:1px;line-height:1}
.gx-n b{font-family:var(--pix);font-weight:400;font-size:20px;color:var(--dust)}.gx-n b.pos{color:var(--good)}.gx-n small{font-size:13px;color:var(--dust)}
.gx-o.top{border-color:color-mix(in srgb,var(--good) 55%,transparent)}
.gx-o.best{border-color:var(--gold);background:color-mix(in srgb,var(--gold) 12%,var(--ink))}.gx-o.best .gx-n b::before{content:"★";font:700 13px/1 var(--body);vertical-align:3px;color:var(--gold);margin-right:2px}
.gx-row.keep .gx-o{opacity:.5}
.gx-m{position:absolute;left:4px;bottom:4px;display:flex;gap:2px}.gx-m i{width:6px;height:6px;border-radius:50%}.gx-m .m-dex{background:var(--blue)}.gx-m .m-fit{background:var(--good)}
.gx-sh{position:absolute;left:4px;top:3px;font-style:normal;font-size:13px;line-height:1;color:var(--gold)}
.dl{display:grid;gap:10px}.dl h2,.dl h3{margin:0}.dl h3{margin-top:4px}.dl-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dl-ask p{margin:0 0 8px;font-size:14px}.dl-pick{display:grid;gap:8px}.dl-pick button{all:unset;box-sizing:border-box;cursor:pointer;display:grid;gap:2px;background:var(--slate);border:1px solid var(--rule);border-radius:8px;padding:10px 12px;font-size:14px}.dl-pick button:hover,.dl-pick button:focus-visible{border-color:var(--gold)}.dl-pick small{font-size:13px;color:var(--dust);line-height:1.35}
.dl-cal{display:grid;grid-template-columns:repeat(25,1fr);gap:3px}.dl-cal i{height:9px;border-radius:2px;background:var(--rule)}.dl-cal .trainer{background:var(--blue)}.dl-cal .boss,.dl-cal .leader{background:var(--gold)}.dl-cal .final{background:var(--bad)}.dl-cal .past{opacity:.3}.dl-cal .now{outline:2px solid var(--bone);outline-offset:0}
.dl-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:6px}.dl-facts div{background:var(--slate);border-radius:6px;padding:6px 8px;display:grid;font-size:13px}.dl-facts small,.dl-facts span{color:var(--dust);font-size:13px}.dl-facts b{font-family:var(--pix);font-weight:400;font-size:18px;line-height:1.1}
.dl-boss{display:grid;gap:4px;border-color:var(--bad)}.dl-mon{display:flex;align-items:center;gap:10px}.dl-mon img{width:52px;max-height:52px;object-fit:contain;image-rendering:pixelated}.dl-mon small{font-size:13px;color:var(--dust)}.dl-v{font-size:14px}.dl-v.good{color:var(--good)}.dl-v.bad{color:var(--bad)}
.dl-c,.dl-d,.dl-ws{list-style:none;margin:0;padding:0;display:grid}.dl-c li,.dl-d li,.dl-ws li{display:flex;align-items:center;gap:8px;padding:4px 2px;font-size:14px;border-bottom:1px solid var(--rule);min-width:0}.dl-c li:last-child,.dl-d li:last-child,.dl-ws li:last-child{border-bottom:0}.dl-c img{width:32px;max-height:32px;object-fit:contain;image-rendering:pixelated}.dl-c small{color:var(--dust);font-size:13px}.dl-c .why{display:block}
.dl-ty{flex:none;display:flex;gap:4px;align-items:center}.dl-c .dl-ty{flex-direction:column;align-items:flex-end}.dl-ty.al{color:var(--bad);font-size:13px}.dl-new{font-style:normal;font-size:13px;color:var(--gold)}
.dl-w{flex:none;width:24px;text-align:right;font-family:var(--pix);font-size:17px;color:var(--dust)}.dl-ws .trainer .dl-w{color:var(--blue)}.dl-ws .leader .dl-w,.dl-ws .boss .dl-w{color:var(--gold)}.dl-ws b{font-size:13px;font-weight:600;color:var(--dust)}.dl-ws em{font-style:normal;font-size:13px;color:var(--gold);white-space:nowrap}
.dl-is{display:flex;flex-wrap:wrap;gap:2px 8px}.dl-i{display:inline-flex;align-items:center;gap:2px}.dl-i img{width:28px;max-height:28px;object-fit:contain;image-rendering:pixelated}.dl-i small{font-size:13px;color:var(--dust)}.dl-i.sh small{color:var(--gold)}
h2{font-size:20px;color:var(--bone);display:flex;align-items:baseline;justify-content:space-between;gap:8px}h2>span{font-family:var(--body);font-size:14px;color:var(--soft)}
nav button{padding:8px 11px;font-size:20px;color:var(--soft)}nav button[hidden]{display:none}
.soft,.meta,.why,.note,.say>small,.alt,.r-sub,.who small{color:var(--soft)}
.note{margin:8px 2px 0;font-size:14px}
.acts{display:grid;gap:8px;padding:10px 10px 4px}.frame.act{border-width:14px;border-image-width:14px;padding:0 2px}.frame.act .ans{margin:0;padding:0;border:0}
.ans .pk{display:flex;align-items:center;gap:10px}.pk-t{flex:1;min-width:0}.ans .pk .ic{width:56px;max-height:60px}
.ans .who{font-size:15px;font-weight:700;color:var(--bone);white-space:normal;overflow:visible}.ans .pk .move{font-size:30px;margin:2px 0 0;line-height:.95;color:var(--gold);overflow-wrap:anywhere}.ans .on{font-size:15px;font-weight:700;margin-top:2px}
.say{font-size:15px;margin-top:6px}.say .race{font-size:15px}.say>small{font-size:14px}.facts{margin:4px 0 0;padding-left:18px;font-size:14px;color:var(--soft)}.facts .warn,.alt.ally{color:var(--warn)}.facts li::marker{color:var(--dust)}
.ans .plan,.ans .alt{font-size:14px;margin-top:6px}.pp{color:var(--warn)}.ballc{width:32px;height:32px}
.bt{padding:12px 10px 4px}.bt h2{margin:0 2px 8px}
.foes{gap:8px}.card.foe{border:0;padding:10px}.foe-b .row{align-items:flex-start}.foe-top{flex-wrap:wrap;gap:2px 8px}.foe-top .nm{font-size:22px;white-space:normal;overflow:visible}.lvl{font-size:14px;color:var(--soft)}.foe .types{gap:4px 6px}
.rar{font-size:14px;margin-left:2px}.rar.r0{color:var(--soft)}.hpn{font-size:14px;color:var(--soft)}
.threat{display:block;font-size:14px;color:var(--bone);margin-top:8px}.threat .tank{display:block;color:var(--good)}
.call{display:grid;gap:3px;margin-top:8px;padding:8px 10px;border-radius:6px;background:var(--callbg);color:var(--call);font-size:14px}.call.off{background:var(--ink);color:var(--soft)}.call .balls{margin:0;color:inherit;font-size:14px}.call .ball{padding:0;outline:0}.call .ball.best{font-weight:700}.call .ball small{font-size:14px;color:inherit;font-weight:400;margin-left:6px}
details.fold{margin:0 10px;padding:0;border-top:1px solid var(--rule)}.bt+details.fold,.bt+.bt{margin-top:8px}details.fold>summary{display:flex;align-items:baseline;gap:6px;padding:10px 2px;font-size:14px;font-weight:400;color:var(--bone)}details.fold>summary em{margin-left:auto;font-style:normal;color:var(--soft)}details.fold[open]{padding-bottom:10px}details.more summary{font-size:14px;color:var(--soft)}
.card.rw{display:flex;gap:10px;border:0;padding:10px 12px;font-size:14px}.card.rw.best{box-shadow:0 0 0 2px var(--gold)}.rw-h{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px}.rw .nm{font:400 22px/1.05 var(--pix)}.rw .tier,.rw .price{display:inline;margin:0;font-size:14px}.rw .tier.t0{color:var(--soft)}.rw .verdict,.rw .score{margin-left:auto}.rw .score{color:var(--soft)}.rw p{margin:3px 0 0}
.reroll,.reroll.yes,.reroll.no{display:block;border:0;padding:4px 2px 0;font-size:14px;color:var(--soft);opacity:1}.reroll b{color:var(--bone)}.reroll.yes b{color:var(--good)}
.r-sub{font-size:14px;gap:0 14px}.r-sub .up{color:var(--gold)}
.todo>div{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--rule);cursor:help}.todo>div+div{border-top:1px solid var(--rule)}.todo b{font:400 20px/1.05 var(--pix);color:var(--bone)}.todo small{font-size:14px;color:var(--soft)}
.fp-row+.fp-row{margin-top:4px}.fp-h{flex-wrap:wrap}.fp-w{color:var(--soft)}.fp-w::after{content:none!important}.card>.fp-row{padding:0}.card>.fp-row+.fp-row{padding-top:10px}
.ln{grid-template-columns:104px minmax(0,1fr)}.ln>i,.ln .dim{color:var(--soft)}.gaps .ln{padding:3px 0}
.ct{background:none;border:0;height:auto;padding:0;gap:4px;min-width:0;opacity:1!important}.ct b{font-size:14px}.ct small{font-size:14px;color:var(--soft)}
.mb,.cdl,.egl,.eg-t,.eg-vs,.dl-fix{list-style:none;margin:0;padding:0}.mb li{display:flex;align-items:center;gap:8px;padding:5px 0;border-top:1px solid var(--rule);font-size:14px}.mb li:first-child{border-top:0}.mb img{width:40px;height:32px;object-fit:contain;image-rendering:pixelated}.mb small{font-size:14px;color:var(--soft)}.mb .warn{display:block;color:var(--warn)}.mb-n{display:grid;justify-items:end;white-space:nowrap}.mb-n b{font-weight:400}.mb-n .top{color:var(--gold);font-weight:700}
details.sec.shut>summary h2{font:400 14px/1.45 var(--body);letter-spacing:0;color:var(--bone);display:block}details.sec.shut>summary span{color:var(--soft);font-size:14px}details.sec.shut h3{margin:12px 0 6px;font-size:14px}section>details.sec.shut{margin-top:8px}.luck{margin:8px 0 0;font-size:14px;color:var(--soft)}
.dl{gap:0}.dl h2{margin:18px 0 8px}.dl>.btn{margin-top:14px;justify-self:start}.dl-at{display:grid;gap:6px;margin-bottom:10px}.dl-at .pg-bar{height:8px}.dl-facts div{font-size:14px}.dl-facts small,.dl-facts span{font-size:13px;color:var(--soft)}
.dl-ws li{gap:10px;padding:5px 2px}.dl-ws .dl-w{color:var(--soft)}.dl-ws b{font-size:14px;font-weight:400;color:var(--bone)}.dl-i{gap:6px}.dl-i small,.dl-c small{color:var(--soft)}.dl-i img{width:32px;max-height:32px}.dl-ws em{font-size:14px}.dl-boss{border:0}.dl-boss .nm{font:400 22px/1 var(--pix);margin-bottom:4px}
.dl-facts div{align-content:start}.dl-facts b{font:700 14px/1.4 var(--body)}.dl-boss .type+.type{margin-left:4px}.dl-boss .ln>div{display:flex;flex-wrap:wrap;gap:4px}.dl-boss .ln .type+.type{margin-left:0}
.dl-fix li{display:flex;justify-content:space-between;padding:7px 2px;border-top:1px solid var(--rule);font-size:14px}.dl-fix span{color:var(--soft)}
.dx-bar{display:grid;gap:8px;border:0;padding:10px 12px 6px}.dx-views{display:grid;grid-template-columns:1fr 1fr;background:var(--slate);border-radius:6px}.dx-views button{all:unset;cursor:pointer;text-align:center;padding:7px;border-radius:6px;font-size:14px;color:var(--soft)}.dx-views button[aria-pressed="true"]{background:var(--on);color:var(--bone);font-weight:700}.dx-views small{font-size:14px;margin-left:6px;font-weight:400;color:var(--soft)}
.dex-search{flex:none;box-sizing:border-box;width:100%;font-size:14px;padding:8px 10px;border-color:var(--edge)}.dex-search::placeholder{color:var(--soft)}
.dx-pick{flex:1 1 0;min-width:0;display:grid;gap:2px;font-size:13px;color:var(--soft)}.dx-pick select{width:100%;min-width:0;font:14px var(--body);color:var(--bone);background:var(--ink);border:1px solid var(--edge);border-radius:6px;padding:7px 8px;cursor:pointer}.dx-pick select:hover{border-color:var(--soft)}.dx-pick option{background:var(--ink);color:var(--bone)}
.pkrs-strip{padding:4px 12px 8px;border:0}.pkrs-cap{font-size:14px;color:var(--soft);flex-basis:100%}.pkrs-mon{font-size:14px}[role=tabpanel]>details.sec.shut{margin:0 12px}
.cdl li,.eg-leg{display:flex;align-items:center;gap:10px;font-size:14px;margin:0 0 6px}.cdl small{font-size:14px;color:var(--soft);margin-left:8px}.gold,.cdl .gold{color:var(--gold)}
.dx-list{display:block;padding:0 12px 8px}.dx,.dx.art{position:relative;display:flex;flex-direction:row;align-items:center;gap:10px;background:none;border:0;border-top:1px solid var(--rule);border-radius:0;padding:8px 4px;cursor:pointer;overflow:hidden}.dx[data-root]:hover{outline:0;background:var(--slate)}.dx .ic{width:44px;height:36px}.dx p{margin:1px 0 0;font-size:14px;line-height:1.35;color:var(--soft)}.dx p.good{color:var(--good)}.dx p.gold,.dx p.dx-evo{color:var(--gold)}.dx-name{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;white-space:normal}.dx-name strong{font-size:20px}.dx-name i{font-style:normal;font-size:13px}.dx-sh{color:var(--gold)}.dx-pk{color:var(--pk)}.dx-side.max{font-weight:700}.dx-side{margin-left:auto;white-space:nowrap;font-size:14px;color:var(--soft)}
.dx-un{opacity:1}.dx-un .dx-name strong{color:var(--soft)}.dx-un .ic{filter:brightness(0) opacity(.6)}
.dx.art .dx-pic{position:static;flex:none;width:64px;height:48px;border:0;border-radius:6px}.dx.art .ic{position:absolute;left:38px;bottom:4px;width:44px;height:36px;filter:drop-shadow(0 0 1px #000) drop-shadow(0 1px 2px #000)}.dx-un.art .ic{filter:brightness(0) opacity(.75)}.dx.art .dx-main{padding-left:12px}
.dx-pager{padding:6px 14px;font-size:14px;color:var(--soft)}
.eg h2{margin:18px 0 8px}.eg h2:first-child{margin-top:4px}.egl li{display:flex;align-items:center;gap:6px;padding:3px 0;min-height:32px;border-top:1px solid var(--rule);font-size:14px}.egl img,.egl .egi{flex:none;width:40px;height:30px;margin:0;object-fit:contain;image-rendering:pixelated}.egl li>div{min-width:0;flex:1;line-height:1.3}.egl strong,.egl li>div b{display:block;font-weight:400}.egl li>div b{font-size:13px;color:var(--soft)}.egl .t1 b{color:var(--blue)}.egl .t2 b{color:var(--gold)}.egl .t3 b,.egl .t4 b{color:var(--bad)}.egl span:not(.egi){white-space:nowrap}.egl span:not(.egi),.eg-t .eg-h span{margin-left:auto;color:var(--soft)}.egl b,.eg-t b{font-weight:700}.t1>b,.t1 .eg-h b{color:var(--blue)}.t2>b,.t2 .eg-h b{color:var(--gold)}.t3>b,.t3 .eg-h b,.t4>b{color:var(--bad)}
.eg-t{display:grid;gap:8px;margin:0}.eg-t li{background:var(--slate);border-radius:6px;padding:8px 10px;display:grid;gap:4px;font-size:14px}.eg-t .eg-h{display:flex;font-size:14px;color:var(--bone)}.eg-t p{margin:0;color:var(--soft)}.eg-vs li{display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--rule);font-size:14px;color:var(--soft)}.eg-vs .on{color:var(--bone)}.eg-vs .on b{color:var(--gold)}.eg-m{margin:0;font-size:14px;color:var(--soft);gap:6px}
.capl .cap-h{font-size:14px}.pg-t{font-size:14px;color:var(--bone)}.sheet h2{margin-top:4px}
.gl{list-style:none;margin:0;padding:0}.gl li{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-top:1px solid var(--rule);font-size:14px}.gl img{width:40px;height:32px;object-fit:contain;image-rendering:pixelated}.gl p{margin:2px 0 0;color:var(--soft)}.gl .pg-bar{margin:5px 0 3px}.gl-h{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.gl-n{all:unset;cursor:pointer;font:400 20px/1.05 var(--pix);color:var(--bone)}.gl-n:hover{color:var(--gold)}.gl-x{all:unset;cursor:pointer;width:24px;height:24px;display:grid;place-items:center;border-radius:4px;font-size:13px;color:var(--soft)}.gl-x:hover{color:var(--bone);background:var(--slate)}.gl-n:focus-visible,.gl-x:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
.earned .card{border:0;padding:10px 12px}.er+.er{margin-top:10px}.er>small{display:block;font-size:14px;color:var(--soft);margin-bottom:3px}.er>div,.er details>div{display:flex;flex-wrap:wrap;gap:4px 14px}.er .ct img{width:32px;height:28px;object-fit:contain}
.goal-box{margin:0 0 14px}.goal-box .meta{margin:6px 0 0}
.runl li{flex-wrap:wrap}.runl li p{flex-basis:100%;margin:0 0 0 42px;font-size:13px;color:var(--soft)}
`;
