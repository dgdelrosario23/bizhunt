export const projectUrl="https://cjvcqdlwadmuktxtdxcz.supabase.co";
export const publishableKey="sb_publishable_V1lSJqiAyQtSgo0T3gY1Cg_tU4xYCsx";
const businessId=/^(curated-)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const handle=/^[a-z0-9_]{3,24}$/;

export function readPage(url){
 const kind=url.searchParams.get("view")||"discover";
 const id=url.searchParams.get("id")||"";
 if(kind==="business"&&!businessId.test(id)||kind==="member"&&!handle.test(id))return null;
 if(!["discover","deals","business","member"].includes(kind))return null;
 const page=Number(url.searchParams.get("page"));
 return {
  kind,id,search:(url.searchParams.get("q")||"").slice(0,100),
  page:Number.isInteger(page)&&page>=0?Math.min(200,page):0
 };
}

export async function loadPage(page,request=fetch){
 const response=await request(projectUrl+"/rest/v1/rpc/bizhunt_shared_page",{
  method:"POST",
  headers:{apikey:publishableKey,"Content-Type":"application/json"},
  body:JSON.stringify({p_kind:page.kind,p_key:page.id,p_search:page.search,p_offset:page.page*25})
 });
 if(!response.ok)throw new Error("Public listings unavailable");
 return response.json();
}

export function media(path,bucket="bizhunt-business-media"){
 if(typeof path!=="string"||!path)return "";
 const parts=path.split("/");
 if(parts.some(part=>!part||part==="."||part===".."))return "";
 return projectUrl+"/storage/v1/object/public/"+bucket+"/"+parts.map(encodeURIComponent).join("/");
}

export const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({
 "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
})[char]);
