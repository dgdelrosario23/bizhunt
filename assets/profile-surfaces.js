(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BizHuntProfileSurfaces=api})(typeof globalThis==='object'?globalThis:this,function(){
 const surfaces={groups:{title:'Communities',path:'../communities/'},townhall:{title:'Town Hall',path:'../townhall/'}};
 function isSurface(id){return Object.prototype.hasOwnProperty.call(surfaces,id)}
 function groupTarget(href){const value=new URL(href).searchParams.get('communityId');return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value||'')?value:null}
 function surfaceUrl(id,href){if(!isSurface(id))return null;const url=new URL(surfaces[id].path,href);url.searchParams.set('embedded','profile');const target=id==='groups'?groupTarget(href):null;if(target)url.searchParams.set('id',target);return url.href}
 function requested(url){const p=new URL(url).searchParams,id=p.get('profileView');return p.get('section')==='profile'&&isSurface(id)?id:null}
 function sync(url,id){if(isSurface(id)){url.searchParams.set('section','profile');url.searchParams.set('profileView',id)}else url.searchParams.delete('profileView');if(id!=='groups'||!groupTarget(url.href))url.searchParams.delete('communityId');return url}
 function embedded(win){try{return win.parent!==win&&new URLSearchParams(win.location.search).get('embedded')==='profile'&&win.parent.location.origin===win.location.origin}catch(_){return false}}
 function createController(win){let current=null;
  function leave(){if(!current)return;win.bizhuntScrollNav?.detachFrame();win.removeEventListener('resize',current.fit);win.visualViewport?.removeEventListener('resize',current.fit);current.disconnectBack?.();current.pane.remove();current=null;win.document.body.classList.remove('bh-profile-surface-open')}
  function show({id,owner,root,nav,onBack}){
   if(!isSurface(id)||!owner||!root)return false;
   const target=id==='groups'?groupTarget(win.location.href):null;
   if(current?.id===id&&current.owner===owner&&current.target===target&&current.frame.isConnected){current.fit();return true}
   leave();const doc=win.document,s=surfaces[id],pane=doc.createElement('section');pane.className='bh-profile-surface';pane.setAttribute('aria-label',s.title);
   const back=doc.createElement('button');back.type='button';back.className='back profile-back';back.textContent='← Back to Profile';back.onclick=onBack;
   const title=doc.createElement('h2');title.className='section bh-profile-surface-title';title.textContent=s.title;title.hidden=id==='groups';
   const frame=doc.createElement('iframe');frame.className='bh-profile-surface-frame';frame.title=s.title;frame.src=surfaceUrl(id,win.location.href);frame.setAttribute('allow','clipboard-write; web-share');
   pane.append(back,title,frame);root.replaceChildren(pane);doc.body.classList.add('bh-profile-surface-open');win.scrollTo(0,0);
   const fit=()=>{if(!frame.isConnected)return;const top=frame.getBoundingClientRect().top,navTop=win.bizhuntScrollNav?.hidden()?win.innerHeight:(nav?.offsetHeight?win.innerHeight-nav.offsetHeight:(nav?.getBoundingClientRect().top??win.innerHeight));const bottom=Math.min(navTop,win.visualViewport?.height??win.innerHeight);frame.style.height=Math.max(180,Math.floor(bottom-top-8))+'px'};
   let disconnectBack=null;
   if(id==='groups'){
    let observer=null;
    const childBack=()=>{try{return frame.contentDocument?.querySelector('#view [data-community-back]')||null}catch(_){return null}};
    const updateBack=()=>{if(!frame.isConnected)return;const action=childBack();back.textContent=action?'← Back':'← Back to Profile';if(action&&!action.hidden)action.hidden=true;try{const childUrl=new URL(frame.contentWindow.location.href),parentUrl=new URL(win.location.href),childId=childUrl.searchParams.get('id');if(current?.frame===frame&&parentUrl.searchParams.get('profileView')==='groups'){if(childId)parentUrl.searchParams.set('communityId',childId);else parentUrl.searchParams.delete('communityId');current.target=groupTarget(parentUrl.href);if(!current.target)parentUrl.searchParams.delete('communityId');if(parentUrl.href!==win.location.href)win.history.replaceState(null,'',parentUrl.pathname+parentUrl.search+parentUrl.hash)}}catch(_){} };
    const connectBack=()=>{observer?.disconnect();updateBack();win.bizhuntScrollNav?.attachFrame(frame,fit);try{const view=frame.contentDocument?.getElementById('view');if(view&&win.MutationObserver){observer=new win.MutationObserver(updateBack);observer.observe(view,{childList:true,subtree:true})}}catch(_){}};
    frame.addEventListener('load',connectBack);back.onclick=()=>{const action=childBack();if(action)action.click();else onBack()};
    disconnectBack=()=>{observer?.disconnect();frame.removeEventListener('load',connectBack)};
   }
   current={id,owner,target,pane,frame,fit,disconnectBack};win.addEventListener('resize',fit);win.visualViewport?.addEventListener('resize',fit);fit();win.requestAnimationFrame(fit);return true;
  }
  return {show,leave};
 }
 return {isSurface,surfaceUrl,requested,sync,embedded,createController};
});
