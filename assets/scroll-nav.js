/* Presentation-only scroll-aware navigation. No business or account mutations. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.BizHuntScrollNav=api})(typeof globalThis==="object"?globalThis:this,function(){
 "use strict";
 const TOP=8,BOTTOM=8,HIDE=24,SHOW=10;
 function initial(y=0){return {y,dir:0,travel:0,hidden:false}}
 function step(state,y,max,allowed=true){
  max=Math.max(0,Number(max)||0);y=Math.max(0,Math.min(max,Number(y)||0));
  if(!allowed||max<60||y<=TOP||max-y<=BOTTOM)return initial(y);
  const delta=y-state.y;if(Math.abs(delta)<1)return state;
  const dir=delta>0?1:-1,travel=(dir===state.dir?state.travel:0)+Math.abs(delta);
  let hidden=state.hidden;if(dir===1&&travel>=HIDE)hidden=true;if(dir===-1&&travel>=SHOW)hidden=false;
  return {y,dir,travel:Math.min(travel,100),hidden};
 }
 function createController(win,{allowed=()=>false,frameAllowed=()=>false,shortScrollAllowed=()=>false}={}){
  const doc=win.document,reduce=win.matchMedia?.("(prefers-reduced-motion: reduce)");let state=initial(win.scrollY),frame=null,frameCleanup=null,onFrameLayout=null;
  let keepDiscoverHidden=false,touchStart=null,wheelTravel=0,lastWheel=0;
  const position=w=>{const d=w.document.scrollingElement||w.document.documentElement;return {y:w.scrollY||0,max:Math.max(0,d.scrollHeight-w.innerHeight)}};
  const blocked=d=>[...d.querySelectorAll('dialog[open], [aria-modal="true"], #bhNotificationOverlay, #bhSuccessBackdrop, #bhTourOverlay, #bhWalletRedeemOverlay')].some(el=>el.getClientRects().length>0&&!el.closest("[hidden]"))||!!d.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]')||d.body.classList.contains("bh-tour-active");
  const feedOpen=w=>{try{return frameAllowed()&&w.document.getElementById("feedTab")?.getAttribute("aria-selected")==="true"&&!w.document.getElementById("feedSection")?.hidden&&!blocked(w.document)}catch(_){return false}};
  const eligible=w=>!reduce?.matches&&!blocked(doc)&&(w===win?allowed():frame&&w===frame.contentWindow&&feedOpen(w));
  function apply(hidden){
   const body=doc.body;if(!body)return;
   const changed=body.classList.contains("bh-scroll-nav-hidden")!==hidden;
   if(hidden){const nav=doc.getElementById("nav");const height=(nav?.getBoundingClientRect().height||80)+28;body.style.setProperty("--bh-scroll-nav-travel",height+"px")}
   body.classList.toggle("bh-scroll-nav-hidden",hidden);
   const nav=doc.getElementById("nav");if(nav)nav.inert=hidden;const dock=doc.getElementById("discoverViewDock");if(dock)dock.inert=false;
   if(changed)onFrameLayout?.();
  }
  function reset(w=frame?.contentWindow||win){keepDiscoverHidden=false;touchStart=null;wheelTravel=0;lastWheel=0;let y=0;try{y=position(w).y}catch(_){}state=initial(y);apply(false)}
  function scroll(w){if(keepDiscoverHidden&&w===win)return;if(frame&&w===win){if(!feedOpen(frame.contentWindow))reset(win);return}if(w!==win&&w!==frame?.contentWindow)return;let p;try{p=position(w)}catch(_){reset(win);return}state=step(state,p.y,p.max,eligible(w));apply(state.hidden)}
  const rootScroll=()=>scroll(win);win.addEventListener("scroll",rootScroll,{passive:true});
  // A redraw can clamp scrollY or return focus from the geolocation prompt.
  // Neither means the person scrolled back up.
  function preserveDiscoverVisibility(){keepDiscoverHidden=state.hidden&&!frame}
  const refreshLayout=()=>{if(keepDiscoverHidden)apply(true);else reset()};
  win.addEventListener("resize",refreshLayout,{passive:true});win.addEventListener("pageshow",()=>reset());win.addEventListener("focus",refreshLayout);reduce?.addEventListener?.("change",()=>reset());
  const onMap=e=>!!e.target?.closest?.("#discoverMap");
  // A short Map view may not have enough page overflow to drive the normal scroll controller.
  // Use vertical gestures outside the map canvas in that case; never intercept pan or zoom.
  const shortScroll=()=>shortScrollAllowed()&&eligible(win)&&position(win).max<=60;
  function hideShortView(){
   const {y}=position(win);state={...initial(y),hidden:true};keepDiscoverHidden=true;apply(true)
  }
  win.addEventListener("wheel",e=>{
   if(e.ctrlKey||onMap(e)||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return;
   if(keepDiscoverHidden&&e.deltaY<0){reset();return}
   if(!state.hidden&&e.deltaY>0&&shortScroll()){
    if(e.timeStamp-lastWheel>200)wheelTravel=0;
    lastWheel=e.timeStamp;wheelTravel+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?win.innerHeight:1);
    if(wheelTravel>=HIDE)hideShortView();
   }else wheelTravel=0;
  },{passive:true,capture:true});
  win.addEventListener("touchstart",e=>{
   const p=e.touches[0];touchStart=(keepDiscoverHidden||shortScroll())&&!onMap(e)&&e.touches.length===1?{x:p.clientX,y:p.clientY}:null;
  },{passive:true,capture:true});
  win.addEventListener("touchmove",e=>{
   if(!touchStart||e.touches.length!==1){touchStart=null;return}
   const p=e.touches[0],dx=p.clientX-touchStart.x,dy=p.clientY-touchStart.y;
   if(Math.abs(dy)<=Math.abs(dx))return;
   if(keepDiscoverHidden&&dy>=SHOW)reset();
   else if(!state.hidden&&dy<=-HIDE&&shortScroll()){touchStart=null;hideShortView()}
  },{passive:true,capture:true});
  const clearTouch=()=>{touchStart=null};
  win.addEventListener("touchend",clearTouch,{passive:true,capture:true});win.addEventListener("touchcancel",clearTouch,{passive:true,capture:true});
  const revealOnKey=e=>{if(e.key==="Tab"||e.key==="Escape"||(keepDiscoverHidden&&["ArrowUp","PageUp","Home"].includes(e.key)&&!onMap(e)))reset()};
  // Pointer focus happens before click. Do not move the Discover switcher out from under the pointer.
  const inDiscoverDock=e=>!!e.target?.closest?.("#discoverViewDock");
  const revealOnClick=e=>{if(!inDiscoverDock(e)&&!onMap(e)&&e.target?.closest?.("button,a,input,select,textarea,summary,[role=button]"))reset()};
  const revealOnFocus=e=>{if(!inDiscoverDock(e)&&!onMap(e))reset()};
  doc.addEventListener("keydown",revealOnKey,true);doc.addEventListener("click",revealOnClick,true);doc.addEventListener("focusin",revealOnFocus,true);doc.addEventListener("visibilitychange",refreshLayout);
  function detachFrame(){frameCleanup?.();frameCleanup=null;frame=null;onFrameLayout=null;reset(win)}
  function attachFrame(next,layout){
   detachFrame();try{
    const child=next.contentWindow,d=child.document;if(!d?.body)return;
    frame=next;onFrameLayout=layout;reset(child);
    const handle=()=>scroll(child),check=()=>{if(!feedOpen(child))reset(child)},focus=()=>reset(child);
    child.addEventListener("scroll",handle,{passive:true});d.addEventListener("keydown",revealOnKey,true);d.addEventListener("click",revealOnClick,true);d.addEventListener("focusin",focus,true);
    const observer=win.MutationObserver?new win.MutationObserver(check):null;observer?.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-selected","hidden","open","aria-modal"]});
    frameCleanup=()=>{child.removeEventListener("scroll",handle);d.removeEventListener("keydown",revealOnKey,true);d.removeEventListener("click",revealOnClick,true);d.removeEventListener("focusin",focus,true);observer?.disconnect()};
   }catch(_){detachFrame()}
  }
  return {reset,preserveDiscoverVisibility,attachFrame,detachFrame,hidden:()=>state.hidden};
 }
 return {initial,step,createController};
});
