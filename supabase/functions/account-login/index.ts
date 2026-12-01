import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const usernamePattern = /^[a-z0-9_\-ء-ي.]{3,32}$/i

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'الطريقة غير مسموحة' }, 405)
  try {
    const payload = await request.json()
    const identifier = String(payload?.identifier ?? '').trim()
    const password = String(payload?.password ?? '')
    if (!identifier || password.length < 1) return json({ error: 'أدخلي اسم المستخدم وكلمة المرور.' }, 400)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !serviceRoleKey || !anonKey) return json({ error: 'لم تكتمل إعدادات الدخول الآمن.' }, 500)
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })

    let profileId: string | null = null
    let email = identifier
    if (!identifier.includes('@')) {
      const username = identifier.toLowerCase()
      if (!usernamePattern.test(username)) return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 401)
      const { data: mapping, error } = await admin.from('wishah_account_directory').select('profile_id,account_status').ilike('username', username).maybeSingle()
      if (error) return json({ error: 'لم يتم تفعيل نظام الحسابات المركزي بعد.' }, 503)
      if (!mapping?.profile_id) return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 401)
      if (mapping.account_status !== 'active') return json({ error: 'هذا الحساب موقوف حاليًا. راجعي المديرة.' }, 403)
      profileId = mapping.profile_id
      const { data: authUser } = await admin.auth.admin.getUserById(profileId)
      if (!authUser.user?.email) return json({ error: 'تعذر ربط الحساب. راجعي المديرة.' }, 401)
      email = authUser.user.email
    } else {
      email = identifier
    }

    const tokenResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
    const session = await tokenResponse.json()
    if (!tokenResponse.ok || !session.access_token || !session.refresh_token) return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 401)
    profileId = profileId || session.user?.id || null
    if (profileId) {
      const { data: mapping } = await admin.from('wishah_account_directory').select('account_status').eq('profile_id', profileId).maybeSingle()
      if (mapping?.account_status === 'suspended') return json({ error: 'هذا الحساب موقوف حاليًا. راجعي المديرة.' }, 403)
    }
    const { data: mapping } = profileId ? await admin.from('wishah_account_directory').select('must_change_password,account_role').eq('profile_id', profileId).maybeSingle() : { data: null }
    return json({ session: { access_token: session.access_token, refresh_token: session.refresh_token }, must_change_password: Boolean(mapping?.must_change_password), account_role: mapping?.account_role ?? null })
  } catch (error) {
    console.error('central login error', error)
    return json({ error: 'تعذر إتمام تسجيل الدخول.' }, 500)
  }
})
