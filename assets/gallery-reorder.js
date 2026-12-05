(() => {
 "use strict";
 function move(order, from, to) {
  const indices=[order.indexOf(from),order.indexOf(to)];
  if(indices.some(i=>i<0)||indices[0]===indices[1])return order;
  const next=order.slice(),item=next.splice(indices[0],1)[0];
  next.splice(indices[1],0,item);return next;
 }
 function bind(root,{begin,finish}){
  const ctl=new AbortController(),signal=ctl.signal;
  let gesture=null,ghost=null,target=null,ignoreClickUntil=0;
  const find=element=>{
   const tile=element?.closest?.("[data-gallery-photo]");
   return tile&&root.contains(tile)?tile:null;
  };
  const highlight=tile=>{
   target?.classList.remove("bh-gallery-drop");
   target=tile;target?.classList.add("bh-gallery-drop");
  };
  function clear(){
   if(gesture){clearTimeout(gesture.timer);gesture.tile.classList.remove("bh-gallery-drag-source")}
   gesture=null;ghost?.remove();ghost=null;highlight(null);
  }
  function start(element,x,y,touchId){
   const tile=find(element);
   if(!tile||gesture)return;
   const g={tile,x,y,touchId,active:false};
   gesture=g;
   g.timer=setTimeout(()=>{
    if(gesture!==g||!tile.isConnected||!begin())return;
    g.active=true;ignoreClickUntil=Infinity;
    tile.classList.add("bh-gallery-drag-source");
    ghost=tile.querySelector("img")?.cloneNode(false);
    if(ghost){ghost.className="bh-gallery-drag-ghost";ghost.alt="";ghost.setAttribute("aria-hidden","true");ghost.style.left=x+"px";ghost.style.top=y+"px";document.body.append(ghost)}
   },440);
  }
  function drag(x,y,event){
   const g=gesture;if(!g)return;
   if(!g.active){
    if(Math.hypot(x-g.x,y-g.y)>10)clear();
    return;
   }
   if(event.cancelable)event.preventDefault();
   if(ghost){ghost.style.left=x+"px";ghost.style.top=y+"px"}
   highlight(find(document.elementFromPoint(x,y)));
  }
  function end(x,y,cancelled=false){
   const g=gesture;if(!g)return;
   const destination=!cancelled&&g.active?find(document.elementFromPoint(x,y)):null;
   if(g.active)ignoreClickUntil=Date.now()+500;
   clear();
   if(g.active)finish(g.tile.dataset.galleryPhoto,destination?.dataset.galleryPhoto);
  }
  const touchIn=(list,id)=>Array.from(list).find(t=>t.identifier===id);
  root.addEventListener("touchstart",e=>{
   if(e.touches.length!==1){end(0,0,true);return}
   const t=e.changedTouches[0];start(e.target,t.clientX,t.clientY,t.identifier);
  },{signal,passive:true});
  root.addEventListener("touchmove",e=>{
   const t=touchIn(e.changedTouches,gesture?.touchId);
   if(t)drag(t.clientX,t.clientY,e);
  },{signal,passive:false});
  root.addEventListener("touchend",e=>{
   const t=touchIn(e.changedTouches,gesture?.touchId);
   if(t&&gesture?.active&&e.cancelable)e.preventDefault();
   if(t)end(t.clientX,t.clientY);
  },{signal,passive:false});
  root.addEventListener("touchcancel",()=>end(0,0,true),{signal});
  root.addEventListener("pointerdown",e=>{if(e.pointerType!=="touch"&&e.button===0)start(e.target,e.clientX,e.clientY,null)},{signal});
  window.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"&&gesture?.touchId===null)drag(e.clientX,e.clientY,e)},{signal});
  window.addEventListener("pointerup",e=>{if(e.pointerType!=="touch"&&gesture?.touchId===null)end(e.clientX,e.clientY)},{signal});
  window.addEventListener("pointercancel",e=>{if(e.pointerType!=="touch"&&gesture?.touchId===null)end(0,0,true)},{signal});
  root.addEventListener("contextmenu",e=>{if(find(e.target)&&gesture)e.preventDefault()},{signal});
  root.addEventListener("dragstart",e=>{if(find(e.target))e.preventDefault()},{signal});
  root.addEventListener("click",e=>{if(find(e.target)&&Date.now()<ignoreClickUntil){e.preventDefault();e.stopPropagation()}},{signal,capture:true});
  return ()=>{clear();ctl.abort()};
 }
 window.BizHuntGalleryOrder=Object.freeze({bind,move});
})();
