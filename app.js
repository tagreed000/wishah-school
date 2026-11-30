const C = window.WISHAH_CONFIG || {};
const ok = !!(C.supabaseUrl && C.supabaseAnonKey && window.supabase);
const db = ok ? supabase.createClient(C.supabaseUrl, C.supabaseAnonKey) : null;

const $ = id => document.getElementById(id);

let user, profile;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function say(id, t) {
  $(id).textContent = t;
}

function go(p) {
  document.querySelectorAll('.page').forEach(x => x.classList.add('hidden'));
  $('page-' + p)?.classList.remove('hidden');
}

function card(t, b) {
  return `<article><h3>${esc(t)}</h3><p>${esc(b)}</p></article>`;
}

async function enter(u) {
  user = u;

  const r = await db.from('profiles')
    .select('id,full_name,role,student_number,birth_date,photo_url,phone,specialization,section,class_id')
    .eq('id', u.id)
    .single();

  if (r.error || !r.data) {
    say('loginMsg', 'لا يوجد ملف مدرسي مرتبط بهذا الحساب. راجعي الإدارة.');
    await db.auth.signOut();
    return;
  }

  profile = r.data;

  $('loginView').classList.add('hidden');
  $('appView').classList.remove('hidden');

  $('userName').textContent = profile.full_name || u.email;
  $('greeting').textContent = 'أهلًا ' + (profile.full_name || 'بكِ') + ' في وِشاح';
  $('roleLabel').textContent = profile.role;

  $('adminNav').classList.toggle('hidden', profile.role !== 'admin');

  $('profileInfo').innerHTML = `
    <h2>${esc(profile.full_name)}</h2>
    <p>الرقم المدرسي: ${esc(profile.student_number || 'غير مسجل')}</p>
    <p>الشعبة: ${esc(profile.section || 'غير محددة')}</p>
    <p>الهاتف: ${esc(profile.phone || 'غير مسجل')}</p>
  `;

  await load();
}

async function load() {
  const n = await db.from('announcements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);

  const news = n.data || [];

  $('newsList').innerHTML = news.map(x =>
    card(x.title, x.content || '')
  ).join('') || card('الأخبار', 'لا توجد إعلانات بعد.');

  $('homeNews').innerHTML = news.slice(0, 3).map(x =>
    card(x.title, x.content || '')
  ).join('');

  const s = await db.from('weekly_schedules').select('*').limit(20);

  $('scheduleList').innerHTML = (s.data || []).map(x =>
    card(x.title || 'الجدول', x.content || x.file_url || JSON.stringify(x.schedule_data || ''))
  ).join('') || card('الجدول', 'لا يوجد جدول منشور.');

  const a = await db.from('assignments').select('*').limit(30);

  $('assignmentList').innerHTML = (a.data || []).map(x =>
    card(x.title, x.description || '')
  ).join('') || card('الواجبات', 'لا توجد واجبات.');

  await points();
}

async function points() {
  const b = await db.rpc('my_points_balance');

  $('myPoints').textContent = b.error ? '—' : b.data || 0;
  $('homePoints').textContent = $('myPoints').textContent;

  const h = await db.from('points_ledger')
    .select('points,reason,created_at')
    .eq('student_id', user.id)
    .order('created_at', { ascending: false })
    .limit(30);

  $('pointsHistory').innerHTML = (h.data || []).map(x =>
    card((x.points > 0 ? '+' : '') + x.points + ' نقطة', x.reason)
  ).join('') || card('سجل النقاط', 'لا توجد عمليات بعد.');

  const l = await db.rpc('points_leaderboard');

  if (l.error) {
    $('leaderboard').innerHTML = card('لوحة الترتيب', 'تظهر بعد تشغيل ترحيل قاعدة البيانات.');
    $('myRank').textContent = '—';
    return;
  }

  $('leaderboard').innerHTML = (l.data || []).map((x, i) =>
    card('المركز ' + (i + 1), (x.display_name || 'طالبة') + ' — ' + x.total_points + ' نقطة')
  ).join('');

  const i = (l.data || []).findIndex(x => x.student_id === user.id);
  $('myRank').textContent = i < 0 ? '—' : i + 1;
}

$('loginForm').onsubmit = async e => {
  e.preventDefault();

  if (!db) return say('loginMsg', 'تحققي من إعدادات الاتصال.');

  const r = await db.auth.signInWithPassword({
    email: $('email').value,
    password: $('password').value
  });

  if (r.error) return say('loginMsg', 'تعذر الدخول: ' + r.error.message);

  await enter(r.data.user);
};

$('logoutBtn').onclick = async () => {
  await db.auth.signOut();
  location.reload();
};

document.querySelectorAll('[data-page]').forEach(b => {
  b.onclick = () => go(b.dataset.page);
});

// نشر الإعلانات
$('newsForm').onsubmit = async e => {
  e.preventDefault();

  if (profile?.role !== 'admin') {
    return say('adminMsg', 'غير مصرح.');
  }

  const title = $('newsTitle').value.trim();
  const content = $('newsBody').value.trim();

  if (!title || !content) {
    return say('adminMsg', 'اكتبي عنوان الإعلان ومحتواه.');
  }

  const r = await db.from('announcements').insert({
    title: title,
    content: content
  });

  if (r.error) {
    return say('adminMsg', 'تعذر النشر: ' + r.error.message);
  }

  say('adminMsg', 'تم نشر الإعلان بنجاح.');
  e.target.reset();

  await load();
};

// تسجيل النقاط
$('pointsForm').onsubmit = async e => {
  e.preventDefault();

  const r = await db.rpc('award_points', {
    p_student_id: $('pointStudent').value.trim(),
    p_points: Number($('pointValue').value),
    p_reason: $('pointReason').value.trim(),
    p_subject_id: $('pointSubject').value.trim() || null
  });

  if (r.error) {
    return say('pointsMsg', 'تعذر تسجيل النقاط: ' + r.error.message);
  }

  say('pointsMsg', 'تم تسجيل العملية بنجاح.');
  e.target.reset();

  await points();
};

// فحص الاتصال واستعادة الجلسة
if (!ok) {
  say('loginMsg', 'إعدادات Supabase غير مكتملة في config.js.');
} else {
  db.auth.getSession().then(r => {
    if (r.data.session) {
      enter(r.data.session.user);
    }
  });
}
