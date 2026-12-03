/* Shared merchant hub presentation. No data access or transaction logic. */
window.BizHuntMerchantUI=(()=>{
 const paths={overview:'<path d="M3 12h7V3H3zM14 3h7v13h-7zM3 16h7v5H3zM14 20h7v1h-7z"/>',campaigns:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',scanner:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v7h-7m3-4h4"/>',promos:'<path d="M3 5h10l8 8-8 8L3 11z"/><circle cx="7.5" cy="8.5" r="1"/>',business:'<path d="M3 9l2-5h14l2 5v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM5 14v7h14v-7M10 21v-5h4v5"/>'};
 function icon(key){return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[key]||paths.business)+'</svg>'}
 function initials(name){return String(name||'Business').trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]||'').join('').toUpperCase()||'B'}
 function within(items,days,now=new Date()){const start=new Date(now);start.setHours(0,0,0,0);start.setDate(start.getDate()-(days-1));return items.filter(x=>{const t=Date.parse(x.created_at);return Number.isFinite(t)&&t>=start.getTime()&&t<=now.getTime()})}
 return {icon,initials,within};
})();