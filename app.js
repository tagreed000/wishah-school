const C = window.WISHAH_CONFIG || {};
const ready = Boolean(C.supabaseUrl && C.supabaseAnonKey && window.supabase);
const db = ready ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sessionUser = null;
let profile = null;
let announcements = [];
let toastTimer;

function say(id, text, good = false) { const el = $(id); if (!el) return; el.textContent = text; el.classList.toggle('good', good); }
function toast(text) { const el = $('toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
function empty(text) { return `<div class="empty"><strong>${esc(text)}</strong><p class="muted">ستظهر البيانات هنا عند نشرها من الإدارة.</p></div>`; }
function formatDate(value) { if (!value) return ''; try { return new Intl.DateTimeFormat('ar-OM',{dateStyle:'medium'}).format(new Date(value)); } catch { return ''; } }
function roleName(role) { return ({admin:'الإدارة',teacher:'المعلمة',student:'الطالبة'})[role] || role || 'مستخدمة'; }
function canAdmin() { return profile?.role === 'admin'; }

function showPage(page) {
  document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
  $(`page-${page}`)?.classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.page === page));
  $('sidebar')?.classList.remove('open');
  if (page === 'home') loadHome();
  if (page === 'announcements' || page === 'admin') renderAnnouncements();
  if (page === 'learning') loadAssignments();
  if (page === 'schedule') loadSchedule();
  if (page === 'attendance') loadAttendance();
  if (page === 'grades') loadGrades();
  if (page === 'points') loadPoints();
}

function article(item) {
  return `<article class="news-card"><h3>${esc(item.title || 'إعلان مدرسي')}</h3><p>${esc(item.content || item.description || '—')}</p><div class="meta">${formatDate(item.created_at)}</div></article>`;
}

async function enter(user) {
  sessionUser = user;
  const result = await db.from('profiles').select('id,full_name,role,student_number,birth_date,photo_url,phone,specialization,section,class_id').eq('id', user.id).single();
  if (result.error || !result.data) { say('loginMsg','لا يوجد ملف مدرسي مرتبط بهذا الحساب. راجعي الإدارة.'); await db.auth.signOut(); return; }
  profile = result.data;
  $('loginView').classList.add('hidden'); $('appView').classList.remove('hidden');
  $('userName').textContent = profile.full_name || user.email;
  $('greeting').textContent = `أهلًا ${profile.full_name || 'بكِ'} في وِشاح`;
  $('roleLabel').textContent = roleName(profile.role);
  $('adminNav').classList.toggle('hidden', !canAdmin());
  $('adminRole').textContent = roleName(profile.role);
  const initial = (profile.full_name || 'و').trim().charAt(0) || 'و';
  $('userAvatar').textContent = initial;
  renderProfile();
  await loadHome();
}

async function loadHome() {
  const r = await db.from('announcements').select('id,title,content,created_at').order('created_at',{ascending:false}).limit(20);
  announcements = r.data || [];
  $('homeNews').innerHTML = announcements.slice(0,3).map(article).join('') || empty('لا توجد إعلانات منشورة بعد');
  $('homeAnnouncements').textContent = announcements.length;
  $('adminRecordCount').textContent = announcements.length;
  await Promise.all([loadPoints(true), loadGrades(true), loadAttendance(true)]);
}

function renderAnnouncements() {
  $('newsList').innerHTML = announcements.map(article).join('') || empty('لا توجد إعلانات منشورة بعد');
  $('adminNewsList').innerHTML = canAdmin() ? announcements.map(item => `<article class="news-card"><h3>${esc(item.title)}</h3><p>${esc(item.content)}</p><div class="meta">${formatDate(item.created_at)} <button class="text-btn delete-news" data-id="${esc(item.id)}">حذف</button></div></article>`).join('') || empty('لا توجد إعلانات') : '';
  document.querySelectorAll('.delete-news').forEach(btn => btn.onclick = () => deleteAnnouncement(btn.dataset.id));
}

async function loadAssignments() {
  const target = $('assignmentList');
  target.innerHTML = empty('جارٍ تحميل الواجبات…');
  const r = await db.from('wishah_assignments').select('*').eq('student_id',sessionUser.id).order('created_at',{ascending:false}).limit(50);
  if (r.error) { target.innerHTML = empty('تعذر تحميل الواجبات'); return; }
  target.innerHTML = (r.data || []).map(x => `<article class="news-card"><h3>${esc(x.title || 'واجب تعليمي')}</h3><p>${esc(x.description || x.content || '')}</p><div class="meta">${formatDate(x.due_date || x.created_at)} ${x.subject_name ? ` · ${esc(x.subject_name)}` : ''}</div></article>`).join('') || empty('لا توجد واجبات أو اختبارات متاحة');
}

async function loadSchedule() {
  const target = $('scheduleList');
  const r = await db.from('wishah_schedule_items').select('*').eq('student_id',sessionUser.id).order('weekday').order('period');
  if (r.error) { target.innerHTML = empty('لم يتم تفعيل جدول الحصص بعد'); return; }
  const days = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس'];
  target.innerHTML = days.map((day,index) => { const rows = (r.data || []).filter(x => Number(x.weekday) === index + 1); return `<div class="day-card"><header>${day}</header>${rows.map(x => `<div class="lesson"><b>${esc(x.subject_name)}</b><small>${esc(x.teacher_name || '')} · الحصة ${esc(x.period)}</small></div>`).join('') || '<div class="lesson"><small>لا توجد حصة</small></div>'}</div>`; }).join('');
}

async function loadAttendance(silent = false) {
  const result = await db.from('wishah_attendance').select('attendance_date,status,note').eq('student_id',sessionUser.id).order('attendance_date',{ascending:false}).limit(60);
  if (result.error) { if (!silent) $('attendanceList').innerHTML = empty('لم يتم تفعيل سجل الحضور بعد'); return; }
  const rows = result.data || []; const present = rows.filter(x => x.status === 'present').length; const late = rows.filter(x => x.status === 'late').length; const rate = rows.length ? Math.round((present / rows.length) * 100) : 0;
  $('homeAttendance').textContent = rows.length ? `${rate}%` : '—';
  if (silent) return;
  $('attendanceSummary').innerHTML = `<div class="summary-item"><small>إجمالي الأيام</small><strong>${rows.length}</strong></div><div class="summary-item"><small>حضور</small><strong>${present}</strong></div><div class="summary-item"><small>تأخر</small><strong>${late}</strong></div><div class="summary-item"><small>النسبة</small><strong>${rows.length ? rate + '%' : '—'}</strong></div>`;
  $('attendanceList').innerHTML = rows.length ? `<table class="data-table"><thead><tr><th>التاريخ</th><th>الحالة</th><th>ملاحظة</th></tr></thead><tbody>${rows.map(x => `<tr><td>${formatDate(x.attendance_date)}</td><td><span class="status ${esc(x.status)}">${x.status === 'present' ? 'حاضرة' : x.status === 'late' ? 'متأخرة' : 'غائبة'}</span></td><td>${esc(x.note || '—')}</td></tr>`).join('')}</tbody></table>` : empty('لا يوجد سجل حضور بعد');
}

async function loadGrades(silent = false) {
  const result = await db.from('wishah_grades').select('score,max_score,assessment_name,subject_name,created_at').eq('student_id',sessionUser.id).order('created_at',{ascending:false}).limit(80);
  if (result.error) { if (!silent) $('gradesList').innerHTML = empty('لم يتم تفعيل سجل الدرجات بعد'); return; }
  const rows = result.data || []; const avg = rows.length ? Math.round(rows.reduce((sum,x) => sum + (Number(x.score) / Math.max(Number(x.max_score) || 100,1)) * 100,0) / rows.length) : 0;
  $('homeAverage').textContent = rows.length ? `${avg}%` : '—';
  if (silent) return;
  $('gradesSummary').innerHTML = `<div class="summary-item"><small>عدد التقييمات</small><strong>${rows.length}</strong></div><div class="summary-item"><small>المتوسط</small><strong>${rows.length ? avg + '%' : '—'}</strong></div>`;
  $('gradesList').innerHTML = rows.length ? `<table class="data-table"><thead><tr><th>التقييم</th><th>المادة</th><th>النتيجة</th><th>التاريخ</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.assessment_name)}</td><td>${esc(x.subject_name || '—')}</td><td><b>${esc(x.score)} / ${esc(x.max_score)}</b></td><td>${formatDate(x.created_at)}</td></tr>`).join('')}</tbody></table>` : empty('لا توجد درجات منشورة بعد');
}

async function loadPoints(silent = false) {
  const balance = await db.rpc('wishah_my_points_balance');
  if (!balance.error) { $('myPoints').textContent = balance.data ?? 0; $('homePoints').textContent = balance.data ?? 0; }
  const history = await db.from('wishah_points_ledger').select('points,reason,created_at').eq('student_id',sessionUser.id).order('created_at',{ascending:false}).limit(30);
  const board = await db.rpc('wishah_points_leaderboard');
  if (silent) return;
  $('pointsHistory').innerHTML = history.error ? empty('لم يتم تفعيل سجل النقاط بعد') : (history.data || []).map(x => `<article><h3>${x.points > 0 ? '+' : ''}${esc(x.points)} نقطة</h3><p>${esc(x.reason)}</p><div class="meta">${formatDate(x.created_at)}</div></article>`).join('') || empty('لا توجد عمليات نقاط بعد');
  if (board.error) { $('leaderboard').innerHTML = empty('ستظهر لوحة الترتيب بعد تفعيلها'); $('myRank').textContent = '—'; return; }
  const rows = board.data || []; $('leaderboard').innerHTML = rows.map((x,i) => `<article><h3>المركز ${i+1}</h3><p>${esc(x.display_name || 'طالبة')} — ${esc(x.total_points)} نقطة</p></article>`).join('') || empty('لا توجد نتائج');
  const mine = rows.findIndex(x => x.student_id === sessionUser.id); $('myRank').textContent = mine < 0 ? '—' : mine + 1;
}

function renderProfile() {
  const src = profile.photo_url || ''; $('profileCard').innerHTML = `<img class="profile-avatar" src="${esc(src || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2290%22 height=%2290%22%3E%3Crect width=%2290%22 height=%2290%22 rx=%2225%22 fill=%22%23eeeafa%22/%3E%3Ctext x=%2245%22 y=%2258%22 text-anchor=%22middle%22 font-size=%2240%22 fill=%22%236e5a9c%22%3Eو%3C/text%3E%3C/svg%3E') }" alt="صورة الملف"><div><h3>${esc(profile.full_name || '—')}</h3><div class="profile-detail"><div><span>الرقم المدرسي</span><b>${esc(profile.student_number || 'غير مسجل')}</b></div><div><span>الدور</span><b>${roleName(profile.role)}</b></div><div><span>الصف</span><b>${esc(profile.class_id || 'غير محدد')}</b></div><div><span>الشعبة</span><b>${esc(profile.section || 'غير محددة')}</b></div></div></div>`;
  $('profilePhone').value = profile.phone || ''; $('profilePhoto').value = profile.photo_url || '';
}

async function deleteAnnouncement(id) { if (!canAdmin() || !confirm('هل تريدين حذف هذا الإعلان؟')) return; const r = await db.from('announcements').delete().eq('id',id); if (r.error) return toast('تعذر حذف الإعلان: ' + r.error.message); toast('تم حذف الإعلان'); await loadHome(); renderAnnouncements(); }

async function signInWithStudentUsername(username, password) {
  const endpoint = C.studentLoginFunctionUrl;
  if (!endpoint) return { error: { message: 'لم يتم تفعيل دخول الطالبات باسم المستخدم بعد.' } };
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey },
      body: JSON.stringify({ username, password }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.session) return { error: { message: payload.error || 'تعذر الدخول.' } };
    const sessionResult = await db.auth.setSession(payload.session);
    return sessionResult.error ? { error: sessionResult.error } : { data: sessionResult.data };
  } catch {
    return { error: { message: 'تعذر الاتصال بخدمة الدخول الآمن.' } };
  }
}

$('loginForm').onsubmit = async e => {
  e.preventDefault();
  if (!db) return say('loginMsg','إعدادات Supabase غير مكتملة في config.js.');
  const button = e.target.querySelector('button');
  const identity = $('loginIdentity').value.trim();
  const password = $('password').value;
  if (!identity || !password) return say('loginMsg','أدخلي اسم المستخدم أو البريد وكلمة المرور.');
  button.disabled = true; button.querySelector('span').classList.add('hidden'); button.querySelector('.spinner').classList.remove('hidden'); say('loginMsg','');
  const r = identity.includes('@')
    ? await db.auth.signInWithPassword({ email: identity, password })
    : await signInWithStudentUsername(identity, password);
  button.disabled = false; button.querySelector('span').classList.remove('hidden'); button.querySelector('.spinner').classList.add('hidden');
  if (r.error) return say('loginMsg', r.error.message || 'تعذر الدخول. تحققي من بياناتك.');
  const user = r.data?.user || (await db.auth.getUser()).data.user;
  if (!user) return say('loginMsg','تعذر تحميل الحساب بعد تسجيل الدخول.');
  await enter(user);
};
$('logoutBtn').onclick = async () => { await db?.auth.signOut(); location.reload(); };
$('mobileMenu').onclick = () => document.querySelector('.sidebar').classList.toggle('open');
document.querySelectorAll('[data-page]').forEach(btn => btn.onclick = () => showPage(btn.dataset.page));
$('newsForm').onsubmit = async e => { e.preventDefault(); if (!canAdmin()) return say('adminMsg','غير مصرح.'); const title=$('newsTitle').value.trim(), content=$('newsBody').value.trim(); if (!title || !content) return say('adminMsg','أكملي العنوان والمحتوى.'); const r=await db.from('announcements').insert({title,content}); if(r.error) return say('adminMsg','تعذر النشر: '+r.error.message); say('adminMsg','تم نشر الإعلان بنجاح.',true); e.target.reset(); toast('تم نشر الإعلان'); await loadHome(); renderAnnouncements(); };
$('profileForm').onsubmit = async e => { e.preventDefault(); const phone=$('profilePhone').value.trim(), photo_url=$('profilePhoto').value.trim(); const r=await db.rpc('wishah_update_my_profile',{p_phone:phone,p_photo_url:photo_url}); if(r.error) return say('profileMsg','تعذر حفظ التغييرات: '+r.error.message); profile.phone=phone; profile.photo_url=photo_url; renderProfile(); say('profileMsg','تم حفظ التغييرات بنجاح.',true); toast('تم تحديث الملف الشخصي'); };

if (!ready) say('loginMsg','إعدادات Supabase غير مكتملة في config.js.'); else db.auth.getSession().then(({data}) => data.session && enter(data.session.user));
