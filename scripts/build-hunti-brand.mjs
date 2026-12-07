// Regenerate the installed SVG icon, the refresh splash and share-card source.
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const write=(p,v)=>writeFileSync(new URL('../'+p,import.meta.url),v);
const mark=read('assets/hunti-compass.svg').replace(/^[\s\S]*?<svg[^>]*>\s*|\s*<\/svg>\s*$/g,'');
const wrap=(viewBox,inner)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>\n`;
const star='M0-13Q2-2 13 0Q2 2 0 13Q-2 2-13 0Q-2-2 0-13Z';
const compass=(position)=>`<g transform="${position}">${mark}</g>`;
const icon=wrap('0 0 192 192',`<rect width="192" height="192" fill="#e6efff"/><circle cx="96" cy="96" r="75" fill="#f7faff"/>${compass('translate(22 23) scale(1.54)')}`);
write('app/icon.svg',icon);
const scene=`<g class="bh-map"><path class="bh-launch-roads" d="M72 440q63 41 113-7t132-8M93 465q55 35 104-9t112-5" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="6 12"/><ellipse cx="195" cy="460" rx="58" ry="9" fill="#7ca6ff" opacity=".24"/></g><g class="bh-hunti"><g transform="translate(109 271) scale(1.8)">${mark}</g></g><g class="bh-shine" fill="#ffc332"><path d="${star}" transform="translate(279 283)"/><path d="${star}" transform="translate(297 324) scale(.6)"/><path d="${star}" transform="translate(89 366) scale(.52)"/></g><text class="bh-name" x="195" y="531" text-anchor="middle" font-family="Arial,sans-serif" font-size="50" font-style="italic" font-weight="800">BizHunt<tspan fill="#edaa12" dx="3" dy="-15" font-size="23">✦</tspan></text>`;
const motion=`
html{--bh-launch-bg:#f7f9ff;--bh-launch-ink:#09163d;--bh-launch-road:#446bc6}
html[data-bh-theme="dark"]{--bh-launch-bg:#101a35;--bh-launch-ink:#f8faff;--bh-launch-road:#8da8e2}
@media(prefers-color-scheme:dark){html:not([data-bh-theme]){--bh-launch-bg:#101a35;--bh-launch-ink:#f8faff;--bh-launch-road:#8da8e2}}
html[data-bh-launching]:not([data-storefront-preview]){background:var(--bh-launch-bg)}
html[data-bh-launching][data-bh-surface="customer"] #bizhuntLaunch[role="status"]{position:fixed;inset:0;z-index:20000;background:var(--bh-launch-bg);display:grid;place-items:center;overflow:hidden;transition:opacity .25s ease}
#bizhuntLaunch svg{display:block;width:100%;height:100%;min-width:0;min-height:0}
#bizhuntLaunch.bh-launch-done{opacity:0;pointer-events:none}
.bh-launch-roads{stroke:var(--bh-launch-road,#446bc6);opacity:.55}
.bh-name{fill:var(--bh-launch-ink,#09163d)}
@keyframes bhHuntiHop{0%{opacity:0;transform:translateY(17px) scale(.9)}55%{opacity:1;transform:translateY(-12px) scale(1.04)}80%{transform:translateY(1px) scale(.99)}100%{opacity:1;transform:none}}
@keyframes bhHuntiReveal{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes bhHuntiNeedle{0%,100%{transform:rotate(0deg)}48%{transform:rotate(-18deg)}73%{transform:rotate(9deg)}}
.bh-hunti{transform-origin:195px 450px;animation:bhHuntiHop .68s cubic-bezier(.2,.8,.24,1) both}
.bh-hunti-needle{transform-origin:54px 34px;animation:bhHuntiNeedle .6s .1s ease both}
.bh-map,.bh-name,.bh-shine{animation:bhHuntiReveal .4s .15s ease both}
.bh-name{animation-delay:.27s}.bh-shine{animation-delay:.4s}
@media(prefers-reduced-motion:reduce){#bizhuntLaunch{transition:none}.bh-hunti,.bh-hunti-needle,.bh-map,.bh-name,.bh-shine{animation:none}}
`;
let app=read('app/index.html');
const css=/<style id="bizhunt-launch-style">[\s\S]*?<\/style>/;
const launch=/(<div id="bizhuntLaunch"[^>]*>)<svg[\s\S]*?<\/svg>(<\/div><script>)/;
if(!css.test(app)||!launch.test(app))throw new Error('Launch markup not found');
app=app.replace(css,`<style id="bizhunt-launch-style">${motion}</style>`)
 .replace(launch,(_,before,after)=>`${before}<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${scene}</svg>${after}`);
write('app/index.html',app);
const native=`:root{--bh-launch-ink:#09163d;--bh-launch-road:#446bc6;--bh-launch-bg:#f7f9ff}@media(prefers-color-scheme:dark){:root{--bh-launch-ink:#f8faff;--bh-launch-road:#8da8e2;--bh-launch-bg:#101a35}}#bg{fill:var(--bh-launch-bg)}`;
write('app/splash.svg',wrap('0 0 390 844',`<style>${motion.slice(motion.indexOf('.bh-launch-roads'))}${native}</style><rect id="bg" width="390" height="844"/>${scene}`));
write('assets/bizhunt-share-card.svg',wrap('0 0 1200 630',`<rect width="1200" height="630" fill="#09163d"/><circle cx="1002" cy="335" r="325" fill="#102759"/><circle cx="1073" cy="353" r="272" fill="#183873"/><path d="M696 532q116 2 153-62t139-76l156-20M749 572q126 14 166-56t161-77l114-16" fill="none" stroke="#5077ce" stroke-width="5" stroke-dasharray="8 14" opacity=".65"/><g font-family="DejaVu Sans,sans-serif">
<text x="80" y="139" fill="#fff" font-weight="800" font-style="italic" font-size="54">BizHunt<tspan dy="-16" fill="#ffc332" font-size="26">✦</tspan></text>
<text x="77" y="267" fill="#fff" font-weight="700" font-size="72">Discover local.</text>
<text x="77" y="352" fill="#ffcc53" font-weight="700" font-size="72">Earn more.</text>
<text x="80" y="438" fill="#cfddff" font-size="29">Find local favorites. Collect stamps.</text>
<text x="80" y="480" fill="#cfddff" font-size="29">Unlock rewards.</text>
<text x="80" y="561" fill="#fff" font-size="23" font-weight="700">bizhunt.app</text></g><circle cx="964" cy="305" r="181" fill="#d7e6ff"/>
${compass('translate(786 129) scale(3.7)')}<g fill="#ffc332"><path d="${star}" transform="translate(1120 144) scale(1.55)"/><path d="${star}" transform="translate(1133 208) scale(.7)"/><path d="${star}" transform="translate(783 427)"/></g>`));
