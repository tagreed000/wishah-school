import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const usernamePattern = /^[a-z0-9_\-ء-ي.]{3,32}$/i
const passwordPattern = /^.{8,}$/s
const allowedRoles = new Set(['teacher', 'student', 'staff'])
type ProfileRow = { id: string; full_name?: string; role?: string; student_number?: string | null; specialization?: string | null; section?: string | null; class_id?: string | null }
type DirectoryRow = { profile_id: string; username?: string; account_role?: string; account_status?: string; must_change_password?: boolean; permissions?: unknown }

function tempPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return `W!${Array.from(bytes, byte => byte.toString(36)).join('').slice(0, 14)}9`
}
function syntheticEmail(username: string) { return `${username.toLowerCase()}@accounts.wishah.local` }
function clean(value: unknown, max = 160) { return String(value ?? '').trim().slice(0, max) }

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'الطريقة غير مسموحة' }, 405)
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!token || !supabaseUrl || !serviceRoleKey || !anonKey) return json({ error: 'لم تكتمل إعدادات الإدارة الآمنة.' }, 401)
    const caller = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } })
    const { data: authData, error: authError } = await caller.auth.getUser()
    if (authError || !authData.user) return json({ error: 'انتهت جلسة الدخول. سجّلي الدخول مجددًا.' }, 401)
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const payload = await request.json()
    const action = String(payload?.action ?? '')
    if (action === 'change_password') {
      const newPassword = String(payload?.new_password ?? '')
      if (!passwordPattern.test(newPassword)) return json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.' }, 400)
      const { error } = await admin.auth.admin.updateUserById(authData.user.id, { password: newPassword })
      if (error) return json({ error: 'تعذر تغيير كلمة المرور.' }, 400)
      await admin.from('wishah_account_directory').update({ must_change_password: false, last_password_changed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('profile_id', authData.user.id)
      return json({ ok: true })
    }
    const { data: manager } = await admin.from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
    if (manager?.role !== 'admin') return json({ error: 'هذه العملية مخصصة للمديرة الرئيسية فقط.' }, 403)

    if (action === 'list') {
      const query = clean(payload?.query, 80).toLowerCase()
      const { data: profiles, error: profileError } = await admin.from('profiles').select('id,full_name,role,student_number,specialization,section,class_id').neq('role', 'admin').order('full_name')
      if (profileError) return json({ error: 'تعذر تحميل ملفات الحسابات.' }, 500)
      const profileRows = (profiles ?? []) as ProfileRow[]
      const ids = profileRows.map((item: ProfileRow) => item.id)
      const { data: directory, error: directoryError } = ids.length ? await admin.from('wishah_account_directory').select('profile_id,username,account_role,account_status,must_change_password,permissions,created_at,updated_at').in('profile_id', ids) : { data: [], error: null }
      if (directoryError) return json({ error: 'تعذر تحميل حالة الحسابات.' }, 500)
      const directoryRows = (directory ?? []) as DirectoryRow[]
      const byId = new Map(directoryRows.map((item: DirectoryRow) => [item.profile_id, item]))
      const rows = profileRows.map((item: ProfileRow) => ({ ...item, ...(byId.get(item.id) ?? {}) })).filter(item => !query || `${item.full_name} ${item.username} ${item.student_number ?? ''}`.toLowerCase().includes(query))
      return json({ accounts: rows })
    }
    if (action === 'create') {
      const role = String(payload?.role ?? '')
      if (!allowedRoles.has(role)) return json({ error: 'لا يمكن إنشاء حساب مديرة من داخل المنصة.' }, 400)
      const username = clean(payload?.username, 32).toLowerCase()
      const password = String(payload?.temporary_password ?? '') || tempPassword()
      if (!usernamePattern.test(username)) return json({ error: 'اسم المستخدم غير صالح.' }, 400)
      if (!passwordPattern.test(password)) return json({ error: 'كلمة المرور المؤقتة يجب ألا تقل عن 8 أحرف.' }, 400)
      const { data: newAuth, error: createError } = await admin.auth.admin.createUser({ email: syntheticEmail(username), password, email_confirm: true, user_metadata: { managed_by_wishah: true, username } })
      if (createError || !newAuth.user) return json({ error: createError?.message?.includes('already') ? 'اسم المستخدم مستخدم مسبقًا.' : 'تعذر إنشاء حساب الدخول.' }, 400)
      const p = payload?.profile ?? {}
      const profileRow = { id: newAuth.user.id, full_name: clean(p.full_name), role, student_number: role === 'student' ? clean(p.student_number, 60) || null : null, specialization: role === 'teacher' ? clean(p.specialization, 120) || null : null, section: role === 'student' ? clean(p.section, 80) || null : null, class_id: role === 'student' ? clean(p.class_id, 80) || null : null }
      const { error: profileError } = await admin.from('profiles').insert(profileRow)
      if (profileError) { await admin.auth.admin.deleteUser(newAuth.user.id); return json({ error: 'تعذر حفظ الملف المدرسي: ' + profileError.message }, 400) }
      const permissions = role === 'staff' && payload?.permissions && typeof payload.permissions === 'object' ? payload.permissions : {}
      const { error: directoryError } = await admin.from('wishah_account_directory').insert({ profile_id: newAuth.user.id, username, account_role: role, account_status: 'active', must_change_password: true, permissions, created_by: authData.user.id, temp_password_issued_at: new Date().toISOString() })
      if (directoryError) { await admin.from('profiles').delete().eq('id', newAuth.user.id); await admin.auth.admin.deleteUser(newAuth.user.id); return json({ error: 'تعذر إنشاء سجل الحساب: ' + directoryError.message }, 400) }
      return json({ ok: true, credentials: { username, temporary_password: password, role } })
    }
    const profileId = clean(payload?.profile_id, 80)
    if (!profileId) return json({ error: 'معرّف الحساب غير صالح.' }, 400)
    const { data: targetAccount } = await admin.from('wishah_account_directory').select('account_role').eq('profile_id', profileId).maybeSingle()
    if (!targetAccount || targetAccount.account_role === 'admin') return json({ error: 'لا يمكن تعديل أو إيقاف حساب المديرة الرئيسية.' }, 403)
    if (action === 'set_status') {
      const status = payload?.status === 'suspended' ? 'suspended' : 'active'
      const { error } = await admin.from('wishah_account_directory').update({ account_status: status, updated_at: new Date().toISOString() }).eq('profile_id', profileId).neq('account_role', 'admin')
      if (error) return json({ error: 'تعذر تحديث حالة الحساب.' }, 400)
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(profileId, { ban_duration: status === 'suspended' ? '876000h' : 'none' })
      if (authUpdateError) return json({ error: 'تم تحديث السجل لكن تعذر تحديث حالة الدخول.' }, 400)
      return json({ ok: true, status })
    }
    if (action === 'reset_password') {
      const password = String(payload?.temporary_password ?? '') || tempPassword()
      if (!passwordPattern.test(password)) return json({ error: 'كلمة المرور المؤقتة يجب ألا تقل عن 8 أحرف.' }, 400)
      const { error } = await admin.auth.admin.updateUserById(profileId, { password, ban_duration: 'none' })
      if (error) return json({ error: 'تعذر إعادة تعيين كلمة المرور.' }, 400)
      await admin.from('wishah_account_directory').update({ account_status: 'active', must_change_password: true, temp_password_issued_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('profile_id', profileId)
      return json({ ok: true, credentials: { temporary_password: password } })
    }
    if (action === 'update_profile') {
      const p = payload?.profile ?? {}
      const { error } = await admin.from('profiles').update({ full_name: clean(p.full_name), student_number: clean(p.student_number, 60) || null, specialization: clean(p.specialization, 120) || null, section: clean(p.section, 80) || null, class_id: clean(p.class_id, 80) || null }).eq('id', profileId)
      if (error) return json({ error: 'تعذر تعديل بيانات الحساب.' }, 400)
      return json({ ok: true })
    }
    return json({ error: 'العملية غير معروفة.' }, 400)
  } catch (error) {
    console.error('account admin error', error)
    return json({ error: 'تعذر تنفيذ العملية الإدارية.' }, 500)
  }
})
