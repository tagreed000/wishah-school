import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'الطريقة غير مسموحة' }, 405)

  try {
    const payload = await request.json()
    const username = String(payload?.username ?? '').trim().toLowerCase()
    const password = String(payload?.password ?? '')

    if (!/^[a-z0-9_\-ء-ي.]{3,32}$/i.test(username) || password.length < 1) {
      return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      console.error('Supabase function secrets are not configured')
      return json({ error: 'لم تكتمل إعدادات الدخول الآمن.' }, 500)
    }

    // هذا العميل لا يغادر الوظيفة ولا يعرض المفتاح للمتصفح.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data: mapping, error: mappingError } = await admin
      .from('wishah_student_usernames')
      .select('profile_id')
      .ilike('username', username)
      .maybeSingle()

    if (mappingError) {
      console.error('username lookup failed', mappingError.message)
      return json({ error: 'لم يتم تفعيل دخول الطالبات باسم المستخدم بعد.' }, 503)
    }
    if (!mapping?.profile_id) return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 401)

    const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(mapping.profile_id)
    if (authUserError || !authUser.user?.email) {
      console.error('auth user lookup failed', authUserError?.message)
      return json({ error: 'تعذر ربط الحساب المدرسي. راجعي الإدارة.' }, 401)
    }

    const tokenResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: authUser.user.email, password }),
    })
    const session = await tokenResponse.json()
    if (!tokenResponse.ok || !session.access_token || !session.refresh_token) {
      return json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' }, 401)
    }

    return json({
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      },
    })
  } catch (error) {
    console.error('student login error', error)
    return json({ error: 'تعذر إتمام تسجيل الدخول.' }, 500)
  }
})
