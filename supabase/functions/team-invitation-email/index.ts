// Optional mail delivery. Deploy with JWT verification enabled and server-side
// RESEND_API_KEY and TEAM_INVITATION_FROM (a verified sender) configured.
const origin = 'https://bizhunt.app';
const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' };
const reply = (status: number, message: string) => new Response(JSON.stringify({ message }), {status, headers: {...cors, 'Content-Type':'application/json'}});
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, {headers:cors});
  if (req.method !== 'POST' || req.headers.get('origin') !== origin) return reply(403,'Request not allowed');
  const auth = req.headers.get('authorization');
  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('TEAM_INVITATION_FROM');
  const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY');
  if (!auth || !auth.startsWith('Bearer ')) return reply(401,'Sign in required');
  if (!key || !from || !url || !anon) return reply(503,'Email delivery is not configured');
  try {
    const { invitation_id } = await req.json();
    if (typeof invitation_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invitation_id)) return reply(400,'Invalid invitation');
    const reservation = await fetch(`${url}/rest/v1/rpc/reserve_business_team_email`, {method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_id:invitation_id})});
    if (!reservation.ok) return reply(403,'Invitation unavailable');
    const rows = await reservation.json(), row = rows?.[0];
    if (!row) return reply(429,'Invitation unavailable or delivery limit reached');
    const message = `You have been invited to join ${String(row.business_name).slice(0,120)} as a team member on BizHunt.\n\nSign in using this email address, then accept or decline your invitation here: https://bizhunt.app/hub/team.html\n\nIf you were not expecting this invitation, you can ignore it.`;
    const response = await fetch('https://api.resend.com/emails', {method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[row.recipient],subject:'Your BizHunt business team invitation',text:message})});
    if (!response.ok) return reply(502,'Email provider did not accept the message');
    return reply(200,'Email submitted for delivery');
  } catch { return reply(502,'Email delivery unavailable'); }
});
