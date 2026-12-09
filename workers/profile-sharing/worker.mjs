import {readPage,loadPage,media,escapeHtml} from "../../share/public-data.mjs";

export function metadata(requestUrl,page,profile){
 const fallback="BizHunt";
 const name=profile?.name||fallback;
 const title=profile?.name?name+" | BizHunt":fallback+" · Discover local favorites";
 const description=(page.kind==="business"?[profile?.category,profile?.city||profile?.location].filter(Boolean).join(" · "):profile?.description)?.trim()||
  (page.kind==="member"&&profile?"Meet @"+profile.username+" on BizHunt.":"Explore local businesses and deals on BizHunt.");
 const image=media(profile?.cover||profile?.logo)||new URL("/social-preview-v2.jpg",requestUrl.origin).href;
 // Keep the click-through URL intact, including its referral code.
 const tags=[
  ["og:type",page.kind==="member"?"profile":"website"],["og:site_name","BizHunt"],
  ["og:url",requestUrl.href],["og:title",title],["og:description",description.slice(0,180)],["og:image",image],["og:image:alt",name],
  ["twitter:card","summary_large_image"],["twitter:title",title],["twitter:description",description.slice(0,180)],["twitter:image",image]
 ];
 return tags.map(([key,value])=>'<meta '+(key.startsWith("twitter:")?"name":"property")+'="'+key+'" content="'+escapeHtml(value)+'">').join("\n ");
}

export async function handle(request,requestOrigin=fetch,readProfile=loadPage){
 const url=new URL(request.url);
 if(!["GET","HEAD"].includes(request.method)||url.pathname!=="/share/")return requestOrigin(request);
 const page=readPage(url);
 if(!page)return requestOrigin(request);
 const origin=new URL("/share/",url.origin);
 const base=await requestOrigin(origin.href);
 if(!base.ok)return base;
 let profile=null, status=200;
 if(["business","member"].includes(page.kind)){
  try{
   profile=await readProfile(page);
   if(!profile)status=404;
  }catch{status=503}
 }
 const headers=new Headers(base.headers);
 for(const header of ["content-length","content-encoding","etag","last-modified"])headers.delete(header);
 headers.set("Content-Type","text/html; charset=utf-8");
 headers.set("Cache-Control","no-store");
 headers.set("Referrer-Policy","strict-origin");
 if(request.method==="HEAD")return new Response(null,{status,headers});
 const html=(await base.text()).replace(/<!-- SHARE_METADATA_START -->[\s\S]*?<!-- SHARE_METADATA_END -->/,()=>metadata(url,page,profile));
 return new Response(html,{status,headers});
}

export default {fetch:request=>handle(request)};
