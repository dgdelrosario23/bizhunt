const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const surfaces=require('../assets/profile-surfaces.js');
const appUrl='https://bizhunt.app/app/?section=profile';
test('embedded destinations are allowlisted and standalone links retain their original routes',()=>{
 assert.equal(surfaces.surfaceUrl('groups',appUrl),'https://bizhunt.app/communities/?embedded=profile');
 assert.equal(surfaces.surfaceUrl('townhall',appUrl),'https://bizhunt.app/townhall/?embedded=profile');
 for(const bad of ['__proto__','constructor','https://other.test/',null])assert.equal(surfaces.surfaceUrl(bad,appUrl),null);
});
test('profile child route restores on reload and clears on return or other tabs',()=>{
 const url=surfaces.sync(new URL(appUrl),'groups');assert.equal(surfaces.requested(url.href),'groups');
 assert.equal(surfaces.requested('https://bizhunt.app/app/?section=discover&profileView=groups'),null);
 assert.equal(surfaces.sync(url,null).searchParams.has('profileView'),false);
});
test('standalone pages never hide their normal UI, even with an embedded query flag',()=>{
 const win={location:new URL('https://bizhunt.app/communities/?embedded=profile')};win.parent=win;assert.equal(surfaces.embedded(win),false);
 win.parent={location:new URL(appUrl)};assert.equal(surfaces.embedded(win),true);
 win.parent={location:new URL('https://other.test/')};assert.equal(surfaces.embedded(win),false);
});
function fixture(){
 const make=(tag)=>({tag,style:{},children:[],isConnected:true,attrs:{},listeners:{},addEventListener(k,fn){this.listeners[k]=fn},removeEventListener(k,fn){if(this.listeners[k]===fn)delete this.listeners[k]},setAttribute(k,v){this.attrs[k]=v},append(...kids){this.children.push(...kids)},replaceChildren(...kids){this.children=kids},getBoundingClientRect(){return {top:tag==='iframe'?160:740}},remove(){this.isConnected=false;this.children.forEach(x=>x.remove())}});
 const classes=new Set(),events=new Set(),viewport=new Set(),root=make('root'),nav=make('nav');
 const win={location:new URL(appUrl),document:{createElement:make,body:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}}},innerHeight:800,
  visualViewport:{height:800,addEventListener:(e,fn)=>viewport.add(fn),removeEventListener:(e,fn)=>viewport.delete(fn)},addEventListener:(e,fn)=>events.add(fn),removeEventListener:(e,fn)=>events.delete(fn),scrollTo(){},requestAnimationFrame:fn=>fn()};
 return {win,root,nav,classes,events,viewport};
}
test('controller maintains bottom-nav clearance, preserves the open frame on rerender and cleans up on navigation',()=>{
 const f=fixture(),controller=surfaces.createController(f.win);let back=0;
 const args={id:'groups',owner:'u1',root:f.root,nav:f.nav,onBack:()=>back++};assert.equal(controller.show(args),true);
 const first=f.root.children[0],frame=first.children[2];assert.equal(frame.title,'Communities');assert.equal(first.children[1].hidden,true);assert.equal(frame.style.height,'572px');assert.equal(f.classes.has('bh-profile-surface-open'),true);
 first.children[0].onclick();assert.equal(back,1);controller.show(args);assert.equal(f.root.children[0],first);assert.equal(f.events.size,1);
 controller.show({...args,id:'townhall'});assert.equal(frame.isConnected,false);assert.equal(f.root.children[0].children[2].title,'Town Hall');assert.equal(f.events.size,1);
 const second=f.root.children[0];controller.show({...args,id:'townhall',owner:'u2'});assert.notEqual(f.root.children[0],second);
 controller.leave();assert.equal(f.events.size,0);assert.equal(f.viewport.size,0);assert.equal(f.classes.size,0);
});
test('single parent button delegates to community Back on detail, then returns to Profile on the directory',()=>{
 const f=fixture();let observe,disconnected=0,profileBack=0,groupBack=0,action=null;
 f.win.MutationObserver=class{constructor(fn){observe=fn}observe(){}disconnect(){disconnected++}};
 const controller=surfaces.createController(f.win);controller.show({id:'groups',owner:'u1',root:f.root,nav:f.nav,onBack:()=>profileBack++});
 const [back,,frame]=f.root.children[0].children;frame.contentDocument={querySelector:selector=>{assert.equal(selector,'#view [data-community-back]');return action},getElementById:()=>({})};
 frame.listeners.load();assert.equal(back.textContent,'← Back to Profile');
 const makeAction=()=>({hidden:false,click(){groupBack++;action=null;observe()}});
 action=makeAction();observe();assert.equal(action.hidden,true);assert.equal(back.textContent,'← Back');back.onclick();assert.equal(groupBack,1);assert.equal(profileBack,0);assert.equal(back.textContent,'← Back to Profile');
 action=makeAction();observe();assert.equal(action.hidden,true);back.onclick();assert.equal(groupBack,2);back.onclick();assert.equal(profileBack,1);
 controller.leave();assert.equal(disconnected,1);assert.equal(frame.listeners.load,undefined);
});
test('customer tiles open local child screens; child chrome is hidden only in embedded mode',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),app=read('app/index.html');
 assert.match(app,/groupsTile\.onclick=\(\)=>openProfileSurface\("groups"\)/);assert.match(app,/townHallTile\.onclick=\(\)=>openProfileSurface\("townhall"\)/);
 assert.match(app,/profileSurfaceController\?\.show\(\{id:profileSectionOpen,owner:user\.id,root:\$\("view"\),nav:\$\("nav"\),onBack:\(\)=>navigateMainSection\("profile"\)\}\)/);
 assert.match(app,/url\.searchParams\.delete\("profileView"\)/);
 for(const name of ['communities','townhall']){const html=read(name+'/index.html');assert.match(html,/BizHuntProfileSurfaces\?\.embedded\(window\)/);assert.match(html,/html\[data-bh-embedded="profile"\]/);assert.match(html,/Back to (BizHunt|Profile)/)}
 assert.match(read('communities/index.html'),/html\[data-bh-embedded="profile"\] \.footer\{display:none!important\}/);
 const communities=read('communities/index.html');assert.match(communities,/id="back" data-community-back>← Back/);assert.match(communities,/id="inviteBack" data-community-back>← Back/);assert.match(communities,/\[data-community-back\]\[hidden\]\{display:none!important\}/);assert.match(communities,/\$\("back"\)\.onclick=\(\)=>\{communityRoute\(\);renderHome\(\)\}/);
});
