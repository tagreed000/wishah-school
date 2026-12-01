const C = window.WISHAH_CONFIG || {};
const ready = Boolean(C.supabaseUrl && C.supabaseAnonKey && window.supabase);
const db = ready ? window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey) : null;
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let sessionUser = null;
let profile = null;
let announcements = [];
let toastTimer;
let mustChangeAccountPassword = false;
const accountLoginUrl = `${C.supabaseUrl || ''}/functions/v1/account-login`;
const accountAdminUrl = `${C.supabaseUrl || ''}/functions/v1/account-admin`;

function say(id, text, good = false) { const el = $(id); if (!el) return; el.textContent = text; el.classList.toggle('good', good); }
function toast(text) { const el = $('toast'); el.textContent = text; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
function empty(text) { return `<div class="empty"><strong>${esc(text)}</strong><p class="muted">ستظهر البيانات هنا عند نشرها من الإدارة.</p></div>`; }
function formatDate(value) { if (!value) return ''; try { return new Intl.DateTimeFormat('ar-OM',{dateStyle:'medium'}).format(new Date(value)); } catch { return ''; } }
function roleName(role) { return ({admin:'المديرة الرئيسية',teacher:'المعلمة',student:'الطالبة',staff:'الإدارة'})[role] || role || 'مستخدمة'; }
function canAdmin() { return profile?.role === 'admin'; }
function isStaff() { return profile?.role === 'admin' || profile?.role === 'teacher'; }
function animateNumber(id, value, suffix = '') {
  const el = $(id); if (!el) return;
  const target = Number(value);
  if (!Number.isFinite(target)) { el.textContent = value ?? '—'; return; }
  const start = Number(el.dataset.number || 0); const duration = 650; const started = performance.now();
  el.dataset.number = target;
  const tick = now => { const progress = Math.min((now - started) / duration, 1); const eased = 1 - Math.pow(1 - progress, 3); el.textContent = `${Math.round(start + (target - start) * eased)}${suffix}`; if (progress < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

function syncSidebarState(open) {
  const sidebar = $('sidebar'); const toggle = $('mobileMenu'); const backdrop = $('sidebarBackdrop');
  if (!sidebar || !toggle) return;
  sidebar.classList.toggle('open', open); backdrop?.classList.toggle('visible', open);
  toggle.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
  const icon = toggle.querySelector('span'); if (icon) icon.textContent = open ? '✕' : '☰';
}

function toggleSidebar() {
  const sidebar = $('sidebar');
  if (window.matchMedia('(min-width: 701px)').matches) {
    document.body.classList.toggle('sidebar-collapsed');
    const collapsed = document.body.classList.contains('sidebar-collapsed');
    $('mobileMenu')?.classList.toggle('is-open', !collapsed);
    const icon = $('mobileMenu')?.querySelector('span'); if (icon) icon.textContent = collapsed ? '☰' : '✕';
    return;
  }
  syncSidebarState(!sidebar?.classList.contains('open'));
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
  $(`page-${page}`)?.classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.page === page));
  syncSidebarState(false);
  if (page === 'home') loadHome();
  if (page === 'announcements' || page === 'admin') renderAnnouncements();
  if (page === 'admin') loadAccounts();
  if (page === 'learning') loadAssignments();
  if (page === 'lab') loadLearningLab();
  if (page === 'teacher') loadTeacherDashboard();
  if (page === 'schedule') loadSchedule();
  if (page === 'attendance') loadAttendance();
  if (page === 'grades') loadGrades();
  if (page === 'points') loadPoints();
  if (page === 'achievements') loadAchievements();
  if (page === 'challenges') loadChallenges();
  if (page === 'portfolio') loadPortfolio();
  if (page === 'mood') loadMood();
  if (page === 'suggestions') loadSuggestions();
  if (page === 'lostfound') loadLostFound();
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
  $('teacherNav').classList.toggle('hidden', !isStaff());
  $('adminRole').textContent = roleName(profile.role);
  const initial = (profile.full_name || 'و').trim().charAt(0) || 'و';
  $('userAvatar').textContent = '';
  if (profile.photo_url) {
    const image = document.createElement('img'); image.src = profile.photo_url; image.alt = `صورة ${profile.full_name || 'الطالبة'}`; image.onerror = () => { $('userAvatar').textContent = initial; };
    $('userAvatar').appendChild(image);
  } else $('userAvatar').textContent = initial;
  renderProfile();
  await loadHome();
}

async function loadHome() {
  const r = await db.from('announcements').select('id,title,content,created_at').order('created_at',{ascending:false}).limit(20);
  announcements = r.data || [];
  $('homeNews').innerHTML = announcements.slice(0,3).map(article).join('') || empty('لا توجد إعلانات منشورة بعد');
  animateNumber('homeAnnouncements', announcements.length);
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
  target.innerHTML = days.map((day,index) => {
    const rows = (r.data || []).filter(x => Number(x.weekday) === index + 1);
    const periods = Array.from({length: 8}, (_, periodIndex) => {
      const period = periodIndex + 1;
      const lesson = rows.find(x => Number(x.period) === period);
      return lesson
        ? `<div class="lesson"><b>${esc(lesson.subject_name || 'حصة دراسية')}</b><small>${esc(lesson.teacher_name || '')}${lesson.teacher_name ? ' · ' : ''}الحصة ${period}</small></div>`
        : `<div class="lesson empty-lesson"><b>الحصة ${period}</b><small>لا توجد حصة</small></div>`;
    }).join('');
    return `<div class="day-card"><header>${day}</header>${periods}</div>`;
  }).join('');
}

async function loadAttendance(silent = false) {
  const result = await db.from('wishah_attendance').select('attendance_date,status,note').eq('student_id',sessionUser.id).order('attendance_date',{ascending:false}).limit(60);
  if (result.error) { if (!silent) $('attendanceList').innerHTML = empty('لم يتم تفعيل سجل الحضور بعد'); return; }
  const rows = result.data || []; const present = rows.filter(x => x.status === 'present').length; const late = rows.filter(x => x.status === 'late').length; const rate = rows.length ? Math.round((present / rows.length) * 100) : 0;
  if (rows.length) animateNumber('homeAttendance', rate, '%'); else $('homeAttendance').textContent = '—';
  if (silent) return;
  $('attendanceSummary').innerHTML = `<div class="summary-item"><small>إجمالي الأيام</small><strong>${rows.length}</strong></div><div class="summary-item"><small>حضور</small><strong>${present}</strong></div><div class="summary-item"><small>تأخر</small><strong>${late}</strong></div><div class="summary-item"><small>النسبة</small><strong>${rows.length ? rate + '%' : '—'}</strong></div>`;
  $('attendanceList').innerHTML = rows.length ? `<table class="data-table"><thead><tr><th>التاريخ</th><th>الحالة</th><th>ملاحظة</th></tr></thead><tbody>${rows.map(x => `<tr><td>${formatDate(x.attendance_date)}</td><td><span class="status ${esc(x.status)}">${x.status === 'present' ? 'حاضرة' : x.status === 'late' ? 'متأخرة' : 'غائبة'}</span></td><td>${esc(x.note || '—')}</td></tr>`).join('')}</tbody></table>` : empty('لا يوجد سجل حضور بعد');
}

async function loadGrades(silent = false) {
  const result = await db.from('wishah_grades').select('score,max_score,assessment_name,subject_name,created_at').eq('student_id',sessionUser.id).order('created_at',{ascending:false}).limit(80);
  if (result.error) { if (!silent) $('gradesList').innerHTML = empty('لم يتم تفعيل سجل الدرجات بعد'); return; }
  const rows = result.data || []; const avg = rows.length ? Math.round(rows.reduce((sum,x) => sum + (Number(x.score) / Math.max(Number(x.max_score) || 100,1)) * 100,0) / rows.length) : 0;
  if (rows.length) animateNumber('homeAverage', avg, '%'); else $('homeAverage').textContent = '—';
  if (silent) return;
  $('gradesSummary').innerHTML = `<div class="summary-item"><small>عدد التقييمات</small><strong>${rows.length}</strong></div><div class="summary-item"><small>المتوسط</small><strong>${rows.length ? avg + '%' : '—'}</strong></div>`;
  $('gradesList').innerHTML = rows.length ? `<table class="data-table"><thead><tr><th>التقييم</th><th>المادة</th><th>النتيجة</th><th>التاريخ</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.assessment_name)}</td><td>${esc(x.subject_name || '—')}</td><td><b>${esc(x.score)} / ${esc(x.max_score)}</b></td><td>${formatDate(x.created_at)}</td></tr>`).join('')}</tbody></table>` : empty('لا توجد درجات منشورة بعد');
}

async function loadPoints(silent = false) {
  const balance = await db.rpc('wishah_my_points_balance');
  if (!balance.error) { animateNumber('myPoints', balance.data ?? 0); animateNumber('homePoints', balance.data ?? 0); }
  const history = await db.from('wishah_points_ledger').select('points,reason,created_at').eq('student_id',sessionUser.id).order('created_at',{ascending:false}).limit(30);
  const board = await db.rpc('wishah_points_leaderboard');
  if (silent) return;
  $('pointsHistory').innerHTML = history.error ? empty('لم يتم تفعيل سجل النقاط بعد') : (history.data || []).map(x => `<article><h3>${x.points > 0 ? '+' : ''}${esc(x.points)} نقطة</h3><p>${esc(x.reason)}</p><div class="meta">${formatDate(x.created_at)}</div></article>`).join('') || empty('لا توجد عمليات نقاط بعد');
  if (board.error) { $('leaderboard').innerHTML = empty('ستظهر لوحة الترتيب بعد تفعيلها'); $('myRank').textContent = '—'; return; }
  const rows = board.data || []; $('leaderboard').innerHTML = rows.map((x,i) => `<article><h3>المركز ${i+1}</h3><p>${esc(x.display_name || 'طالبة')} — ${esc(x.total_points)} نقطة</p></article>`).join('') || empty('لا توجد نتائج');
  const mine = rows.findIndex(x => x.student_id === sessionUser.id); $('myRank').textContent = mine < 0 ? '—' : mine + 1;
}

function featureUnavailable(target, text = 'هذه الوحدة تحتاج تفعيل مخططها من Supabase قبل عرض البيانات.') {
  $(target).innerHTML = empty(text);
}

async function loadAchievements() {
  const target = $('achievementsList');
  const result = await db.from('wishah_student_achievements').select('awarded_at,note,wishah_achievements(title,description,icon,points)').eq('student_id', sessionUser.id).order('awarded_at', { ascending: false });
  if (result.error) return featureUnavailable('achievementsList');
  target.innerHTML = (result.data || []).map(x => `<article class="news-card"><h3>${esc(x.wishah_achievements?.icon || '★')} ${esc(x.wishah_achievements?.title || 'إنجاز')}</h3><p>${esc(x.wishah_achievements?.description || x.note || '')}</p><div class="meta">${esc(x.wishah_achievements?.points || 0)} نقطة · ${formatDate(x.awarded_at)}</div></article>`).join('') || empty('لم تُسجّل أوسمة بعد');
}

async function loadChallenges() {
  const target = $('challengesList');
  const result = await db.from('wishah_challenges').select('title,description,starts_on,ends_on,points').eq('is_active', true).order('starts_on', { ascending: true });
  if (result.error) return featureUnavailable('challengesList');
  target.innerHTML = (result.data || []).map(x => `<article class="news-card"><h3>${esc(x.title)}</h3><p>${esc(x.description || '')}</p><div class="meta">${formatDate(x.starts_on)} — ${formatDate(x.ends_on)} · ${esc(x.points)} نقطة</div></article>`).join('') || empty('لا توجد تحديات نشطة الآن');
}

async function loadPortfolio() {
  const target = $('portfolioList');
  const result = await db.from('wishah_portfolio_items').select('title,description,media_url,category,status,created_at').eq('student_id', sessionUser.id).order('created_at', { ascending: false });
  if (result.error) return featureUnavailable('portfolioList');
  target.innerHTML = (result.data || []).map(x => `<article><h3>${esc(x.title)}</h3><p>${esc(x.description || '')}</p><div class="meta">${esc(x.category)} · ${x.status === 'approved' ? 'معتمد' : x.status === 'rejected' ? 'يحتاج تعديلًا' : 'قيد المراجعة'}</div>${x.media_url ? `<a class="text-btn" href="${esc(x.media_url)}" target="_blank" rel="noopener">فتح العمل</a>` : ''}</article>`).join('') || empty('لم تضيفي أعمالًا بعد');
}

async function loadMood() {
  const result = await db.from('wishah_student_moods').select('mood,mood_date,private_note').eq('student_id', sessionUser.id).order('mood_date', { ascending: false }).limit(1).maybeSingle();
  if (result.error) return say('moodMsg', 'تحتاج هذه الوحدة تفعيل جدول الخصوصية في Supabase.');
  if (result.data) { const input = document.querySelector(`[name="mood"][value="${CSS.escape(result.data.mood)}"]`); if (input) input.checked = true; $('moodNote').value = result.data.private_note || ''; }
}

async function loadSuggestions() {
  const target = $('suggestionsList');
  const result = await db.from('wishah_suggestions').select('title,content,status,response,created_at').eq('student_id', sessionUser.id).order('created_at', { ascending: false });
  if (result.error) return featureUnavailable('suggestionsList');
  target.innerHTML = (result.data || []).map(x => `<article><h3>${esc(x.title)}</h3><p>${esc(x.content)}</p><div class="meta">${x.status === 'resolved' ? 'تمت المعالجة' : x.status === 'in_progress' ? 'قيد المتابعة' : 'جديدة'} · ${formatDate(x.created_at)}</div>${x.response ? `<p class="hint">رد الإدارة: ${esc(x.response)}</p>` : ''}</article>`).join('') || empty('لم ترسلي اقتراحات بعد');
}

async function loadLostFound() {
  const target = $('lostFoundList');
  const result = await db.from('wishah_lost_found').select('kind,title,description,location,status,created_at').order('created_at', { ascending: false }).limit(50);
  if (result.error) return featureUnavailable('lostFoundList');
  target.innerHTML = (result.data || []).map(x => `<article><h3>${x.kind === 'lost' ? 'مفقود' : 'معثور عليه'}: ${esc(x.title)}</h3><p>${esc(x.description || '')}</p><div class="meta">${esc(x.location || 'الموقع غير محدد')} · ${x.status === 'open' ? 'مفتوح' : 'مغلق'} · ${formatDate(x.created_at)}</div></article>`).join('') || empty('لا توجد بلاغات منشورة');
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

async function signInWithCentralAccount(identifier, password) {
  try {
    const response = await fetch(accountLoginUrl, { method:'POST', headers:{'Content-Type':'application/json', apikey:C.supabaseAnonKey}, body:JSON.stringify({identifier,password}) });
    const payload = await response.json().catch(() => ({}));
    if (response.ok && payload.session) {
      const sessionResult = await db.auth.setSession(payload.session);
      return sessionResult.error ? { error:sessionResult.error } : { data:sessionResult.data, must_change_password:Boolean(payload.must_change_password) };
    }
    if (response.status === 404 || response.status === 503) return null;
    return { error:{ message:payload.error || 'اسم المستخدم أو كلمة المرور غير صحيحة.' } };
  } catch { return null; }
}

$( 'loginForm' ).onsubmit = async e => {
  e.preventDefault();
  if (!db) return say('loginMsg','إعدادات Supabase غير مكتملة في config.js.');
  const button = e.target.querySelector('button');
  const identity = $('loginIdentity').value.trim();
  const password = $('password').value;
  if (!identity || !password) return say('loginMsg','أدخلي اسم المستخدم أو البريد وكلمة المرور.');
  button.disabled = true; button.querySelector('span').classList.add('hidden'); button.querySelector('.spinner').classList.remove('hidden'); say('loginMsg','');
  let r = await signInWithCentralAccount(identity, password);
  if (!r) r = identity.includes('@') ? await db.auth.signInWithPassword({ email: identity, password }) : await signInWithStudentUsername(identity, password);
  button.disabled = false; button.querySelector('span').classList.remove('hidden'); button.querySelector('.spinner').classList.add('hidden');
  if (r.error) return say('loginMsg', r.error.message || 'تعذر الدخول. تحققي من بياناتك.');
  const user = r.data?.user || (await db.auth.getUser()).data.user;
  if (!user) return say('loginMsg','تعذر تحميل الحساب بعد تسجيل الدخول.');
  mustChangeAccountPassword = Boolean(r.must_change_password);
  await enter(user);
  if (mustChangeAccountPassword) showPasswordChangeModal();
};
$('logoutBtn').onclick = async () => { await db?.auth.signOut(); location.reload(); };
$('mobileMenu').onclick = toggleSidebar;
$('sidebarBackdrop').onclick = () => syncSidebarState(false);
document.addEventListener('click', event => {
  const sidebar = $('sidebar'); const toggle = $('mobileMenu');
  if (!sidebar?.classList.contains('open') || sidebar.contains(event.target) || toggle?.contains(event.target)) return;
  syncSidebarState(false);
});
window.addEventListener('resize', () => { if (window.matchMedia('(min-width: 701px)').matches) syncSidebarState(false); });
document.querySelectorAll('[data-page]').forEach(btn => btn.onclick = () => showPage(btn.dataset.page));
$('newsForm').onsubmit = async e => { e.preventDefault(); if (!canAdmin()) return say('adminMsg','غير مصرح.'); const title=$('newsTitle').value.trim(), content=$('newsBody').value.trim(); if (!title || !content) return say('adminMsg','أكملي العنوان والمحتوى.'); const r=await db.from('announcements').insert({title,content}); if(r.error) return say('adminMsg','تعذر النشر: '+r.error.message); say('adminMsg','تم نشر الإعلان بنجاح.',true); e.target.reset(); toast('تم نشر الإعلان'); await loadHome(); renderAnnouncements(); };
$('profileForm').onsubmit = async e => { e.preventDefault(); const phone=$('profilePhone').value.trim(), photo_url=$('profilePhoto').value.trim(); const r=await db.rpc('wishah_update_my_profile',{p_phone:phone,p_photo_url:photo_url}); if(r.error) return say('profileMsg','تعذر حفظ التغييرات: '+r.error.message); profile.phone=phone; profile.photo_url=photo_url; renderProfile(); say('profileMsg','تم حفظ التغييرات بنجاح.',true); toast('تم تحديث الملف الشخصي'); };
$('portfolioForm').onsubmit = async e => { e.preventDefault(); const title=$('portfolioTitle').value.trim(), description=$('portfolioDescription').value.trim(), media_url=$('portfolioUrl').value.trim(); const r=await db.from('wishah_portfolio_items').insert({student_id:sessionUser.id,title,description,media_url}); if(r.error) return say('portfolioMsg','لم يتم الحفظ. قد تحتاج الوحدة تفعيل SQL أولًا.'); e.target.reset(); say('portfolioMsg','تم إرسال العمل للمراجعة.',true); await loadPortfolio(); };
$('moodForm').onsubmit = async e => { e.preventDefault(); const mood=document.querySelector('[name="mood"]:checked')?.value, private_note=$('moodNote').value.trim(); if(!mood) return say('moodMsg','اختاري شعوركِ أولًا.'); const r=await db.from('wishah_student_moods').upsert({student_id:sessionUser.id,mood,private_note,mood_date:new Date().toISOString().slice(0,10)},{onConflict:'student_id,mood_date'}); if(r.error) return say('moodMsg','لم يتم الحفظ. قد تحتاج الوحدة تفعيل SQL أولًا.'); say('moodMsg','حُفظ شعوركِ اليوم بخصوصية.',true); };
$('suggestionForm').onsubmit = async e => { e.preventDefault(); const title=$('suggestionTitle').value.trim(), content=$('suggestionContent').value.trim(); const r=await db.from('wishah_suggestions').insert({student_id:sessionUser.id,title,content}); if(r.error) return say('suggestionMsg','لم يتم الإرسال. قد تحتاج الوحدة تفعيل SQL أولًا.'); e.target.reset(); say('suggestionMsg','تم إرسال رسالتكِ للإدارة.',true); await loadSuggestions(); };
$('lostFoundForm').onsubmit = async e => { e.preventDefault(); const kind=$('lostFoundKind').value, title=$('lostFoundTitle').value.trim(), description=$('lostFoundDescription').value.trim(), location=$('lostFoundLocation').value.trim(); const r=await db.from('wishah_lost_found').insert({reported_by:sessionUser.id,kind,title,description,location}); if(r.error) return say('lostFoundMsg','لم يتم الإبلاغ. قد تحتاج الوحدة تفعيل SQL أولًا.'); e.target.reset(); say('lostFoundMsg','تم إرسال البلاغ.',true); await loadLostFound(); };

async function checkRestoredAccountPassword() { const result = await db.from('wishah_account_directory').select('must_change_password').eq('profile_id',sessionUser.id).maybeSingle(); if (!result.error && result.data?.must_change_password) { mustChangeAccountPassword = true; showPasswordChangeModal(); } }
if (!ready) say('loginMsg','إعدادات Supabase غير مكتملة في config.js.'); else db.auth.getSession().then(({data}) => data.session && enter(data.session.user).then(checkRestoredAccountPassword));


/* مختبر التعلم: أدوات شخصية حقيقية تحفظ في متصفح الحساب الحالي دون اختلاق بيانات مدرسية */
let labState = null;
let labReviewIndex = 0;
let labReviewFlipped = false;
let quizActive = null;
let memoryOpen = [];
let memoryMatched = [];
let memoryLocked = false;

function labDefaults() { return { summaries: [], flashcards: [], quizzes: [], mindmaps: [], stats: { reviews: 0, correct: 0, games: 0 } }; }
function labId() { return crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function labStorageKey() { return `wishah-learning-lab:${sessionUser?.id || 'local'}`; }
function getLabState() { try { return JSON.parse(localStorage.getItem(labStorageKey())) || labDefaults(); } catch { return labDefaults(); } }
function saveLabState() { localStorage.setItem(labStorageKey(), JSON.stringify(labState)); renderLabProgress(); }
function labCountText(count, one, many = one) { return `${count} ${count === 1 ? one : many}`; }
function labEmpty(text, hint) { return `<div class="lab-empty"><span>✦</span><b>${esc(text)}</b><small>${esc(hint)}</small></div>`; }
function labActivityCount() { return labState.summaries.length + labState.flashcards.length + labState.quizzes.length + labState.mindmaps.length; }
function renderLabProgress() {
  if (!labState) return;
  const activity = labActivityCount(); const completed = labState.stats.reviews + labState.stats.correct + labState.stats.games;
  const percent = Math.min(100, Math.round((activity * 8 + completed * 6)));
  $('labProgressPercent').textContent = `${percent}%`; $('labActivityCount').textContent = activity;
  $('summaryCount').textContent = labCountText(labState.summaries.length, 'ملخص');
  $('flashcardCount').textContent = labCountText(labState.flashcards.length, 'بطاقة');
  $('quizCount').textContent = labCountText(labState.quizzes.length, 'اختبار');
  $('mindmapCount').textContent = labCountText(labState.mindmaps.length, 'خريطة');
  const badges = [];
  if (labState.summaries.length) badges.push(['▤','صانعة ملخصات']);
  if (labState.flashcards.length) badges.push(['◈','مراجِعة نشيطة']);
  if (labState.stats.correct >= 3) badges.push(['✓','متقنة للاختبار']);
  if (labState.mindmaps.length) badges.push(['✧','مرتبة للأفكار']);
  if (labState.stats.games) badges.push(['⚡','محبة للتحدي']);
  $('labAchievements').innerHTML = badges.length ? badges.map(x => `<span class="lab-badge"><i>${x[0]}</i>${x[1]}</span>`).join('') : '<span class="lab-badge muted-badge">ابدئي أول نشاط لتحصلي على إنجازكِ الأول</span>';
}
function renderSummaries() {
  $('summaryList').innerHTML = labState.summaries.length ? labState.summaries.map(x => `<article class="lab-summary-card tone-${esc(x.tone)}"><button class="lab-delete" data-delete-summary="${esc(x.id)}" aria-label="حذف الملخص">×</button><span class="summary-mark">✦</span><h4>${esc(x.title)}</h4><p>${esc(x.body)}</p><small>${formatDate(x.createdAt)}</small></article>`).join('') : labEmpty('لا توجد ملخصات بعد', 'اكتبي أول ملخص لدرس تراجعينه اليوم.');
  document.querySelectorAll('[data-delete-summary]').forEach(btn => btn.onclick = () => { labState.summaries = labState.summaries.filter(x => x.id !== btn.dataset.deleteSummary); saveLabState(); renderSummaries(); });
}
function renderFlashcards() {
  const card = labState.flashcards[labReviewIndex % Math.max(labState.flashcards.length, 1)];
  $('flashcardReview').innerHTML = card ? `<button class="flashcard-face ${labReviewFlipped ? 'flipped' : ''}" id="flashcardFlip"><span class="flashcard-label">${labReviewFlipped ? 'الإجابة' : 'السؤال'}</span><strong>${esc(labReviewFlipped ? card.back : card.front)}</strong><small>اضغطي للقلب · ${labReviewIndex + 1} من ${labState.flashcards.length}</small></button><div class="flashcard-actions"><button class="secondary-btn" id="flashcardAgain">أحتاج مراجعة</button><button class="primary" id="flashcardKnow">أتذكرها</button></div>` : labEmpty('أضيفي بطاقاتكِ أولًا', 'ستظهر هنا بطاقة للمراجعة النشطة.');
  $('flashcardList').innerHTML = labState.flashcards.length ? labState.flashcards.map(x => `<article class="mini-study-card"><b>${esc(x.front)}</b><small>${esc(x.back)}</small><button class="lab-delete" data-delete-card="${esc(x.id)}" aria-label="حذف البطاقة">×</button></article>`).join('') : '';
  $('flashcardFlip')?.addEventListener('click', () => { labReviewFlipped = !labReviewFlipped; renderFlashcards(); });
  $('flashcardAgain')?.addEventListener('click', () => { labState.stats.reviews++; labReviewIndex++; labReviewFlipped = false; saveLabState(); renderFlashcards(); });
  $('flashcardKnow')?.addEventListener('click', () => { labState.stats.reviews++; labState.stats.correct++; labReviewIndex++; labReviewFlipped = false; saveLabState(); renderFlashcards(); });
  document.querySelectorAll('[data-delete-card]').forEach(btn => btn.onclick = () => { labState.flashcards = labState.flashcards.filter(x => x.id !== btn.dataset.deleteCard); labReviewIndex = 0; saveLabState(); renderFlashcards(); });
}
function renderQuizzes() {
  $('quizList').innerHTML = labState.quizzes.length ? labState.quizzes.map((x,i) => `<article class="mini-study-card"><b>${esc(x.question)}</b><small>${x.options.length} خيارات · سؤال ${i + 1}</small><button class="secondary-btn" data-start-quiz="${esc(x.id)}">ابدئي الاختبار</button></article>`).join('') : labEmpty('ابني اختباركِ الأول', 'أضيفي سؤالًا واحدًا على الأقل ثم اختبري فهمكِ.');
  document.querySelectorAll('[data-start-quiz]').forEach(btn => btn.onclick = () => { quizActive = labState.quizzes.find(x => x.id === btn.dataset.startQuiz); renderQuizPlay(); });
}
function renderQuizPlay() {
  if (!quizActive) { $('quizPlay').innerHTML = ''; return; }
  $('quizPlay').innerHTML = `<div class="quiz-card"><span class="quiz-kicker">اختبار قصير</span><h4>${esc(quizActive.question)}</h4><div class="quiz-options">${quizActive.options.map((x,i) => `<button data-answer-index="${i}">${esc(x)}</button>`).join('')}</div><p id="quizFeedback" class="message"></p></div>`;
  document.querySelectorAll('[data-answer-index]').forEach(btn => btn.onclick = () => { const correct = Number(btn.dataset.answerIndex) === quizActive.correct; document.querySelectorAll('[data-answer-index]').forEach(x => x.disabled = true); btn.classList.add(correct ? 'answer-correct' : 'answer-wrong'); const feedback = $('quizFeedback'); if (correct) { labState.stats.correct++; if (feedback) { feedback.textContent = 'إجابة صحيحة، أحسنتِ!'; feedback.classList.add('good'); } } else { if (feedback) feedback.textContent = `الإجابة الصحيحة: ${quizActive.options[quizActive.correct]}`; } saveLabState(); });
}
function renderMindmaps() {
  $('mindmapList').innerHTML = labState.mindmaps.length ? labState.mindmaps.map(x => `<article class="mindmap-card"><button class="lab-delete" data-delete-map="${esc(x.id)}" aria-label="حذف الخريطة">×</button><div class="mindmap-root">${esc(x.title)}</div><div class="mindmap-branches">${x.branches.map(b => `<span>${esc(b)}</span>`).join('')}</div></article>`).join('') : labEmpty('لا توجد خرائط بعد', 'اربطي أفكار الدرس في خريطة واحدة واضحة.');
  document.querySelectorAll('[data-delete-map]').forEach(btn => btn.onclick = () => { labState.mindmaps = labState.mindmaps.filter(x => x.id !== btn.dataset.deleteMap); saveLabState(); renderMindmaps(); });
}
function renderMemoryGame() {
  const source = labState.flashcards.slice(0, 4);
  $('gameScore').textContent = `النقاط: ${labState.stats.games}`;
  if (source.length < 2) { $('memoryGame').innerHTML = labEmpty('أضيفي بطاقتين على الأقل', 'تحتاج اللعبة إلى بطاقاتكِ الحقيقية للمطابقة بين السؤال والإجابة.'); return; }
  const tiles = source.flatMap(x => [{id:`${x.id}-f`,pair:x.id,text:x.front},{id:`${x.id}-b`,pair:x.id,text:x.back}]).sort((a,b) => a.id.localeCompare(b.id));
  $('memoryGame').innerHTML = `<p class="game-hint">طابقي كل سؤال مع إجابته. الأزواج المستخدمة: ${source.length}</p><div class="memory-grid">${tiles.map(x => `<button class="memory-tile ${memoryMatched.includes(x.pair) ? 'matched' : ''}" data-memory-tile="${x.id}" data-memory-pair="${x.pair}">${memoryOpen.includes(x.id) || memoryMatched.includes(x.pair) ? esc(x.text) : '?'}</button>`).join('')}</div><button class="secondary-btn" id="resetMemory">إعادة اللعبة</button>`;
  document.querySelectorAll('[data-memory-tile]').forEach(btn => btn.onclick = () => { if (memoryLocked || memoryMatched.includes(btn.dataset.memoryPair) || memoryOpen.includes(btn.dataset.memoryTile)) return; memoryOpen.push(btn.dataset.memoryTile); renderMemoryGame(); if (memoryOpen.length === 2) { const chosen = [...document.querySelectorAll('[data-memory-tile]')].filter(x => memoryOpen.includes(x.dataset.memoryTile)); if (chosen[0].dataset.memoryPair === chosen[1].dataset.memoryPair) { memoryMatched.push(chosen[0].dataset.memoryPair); memoryOpen = []; labState.stats.games += 1; saveLabState(); renderMemoryGame(); } else { memoryLocked = true; setTimeout(() => { memoryOpen = []; memoryLocked = false; renderMemoryGame(); }, 800); } } });
  $('resetMemory').onclick = () => { memoryOpen = []; memoryMatched = []; memoryLocked = false; renderMemoryGame(); };
}
function bindLabForms() {
  if (window.labFormsBound) return; window.labFormsBound = true;
  document.querySelectorAll('[data-lab-tab]').forEach(btn => btn.onclick = () => showLabTab(btn.dataset.labTab));
  document.querySelectorAll('[data-lab-jump]').forEach(btn => btn.onclick = () => showLabTab(btn.dataset.labJump));
  $('summaryForm').onsubmit = e => { e.preventDefault(); labState.summaries.unshift({id:labId(),title:$('summaryTitle').value.trim(),body:$('summaryBody').value.trim(),tone:$('summaryTone').value,createdAt:new Date().toISOString()}); e.target.reset(); say('summaryMsg','تم حفظ ملخصكِ.',true); saveLabState(); renderSummaries(); };
  $('flashcardForm').onsubmit = e => { e.preventDefault(); labState.flashcards.push({id:labId(),front:$('flashcardFront').value.trim(),back:$('flashcardBack').value.trim()}); e.target.reset(); say('flashcardMsg','تمت إضافة البطاقة.',true); saveLabState(); renderFlashcards(); };
  $('quizForm').onsubmit = e => { e.preventDefault(); const options=$('quizOptions').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,4); const correct=Number($('quizCorrect').value)-1; if(options.length<2 || correct<0 || correct>=options.length) return say('quizMsg','أضيفي خيارين على الأقل واختاري رقم إجابة صحيح.'); labState.quizzes.push({id:labId(),question:$('quizQuestion').value.trim(),options,correct}); e.target.reset(); say('quizMsg','تم حفظ السؤال.',true); saveLabState(); renderQuizzes(); };
  $('mindmapForm').onsubmit = e => { e.preventDefault(); const branches=$('mindmapBranches').value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,8); if(!branches.length) return say('mindmapMsg','أضيفي فرعًا واحدًا على الأقل.'); labState.mindmaps.unshift({id:labId(),title:$('mindmapTitle').value.trim(),branches}); e.target.reset(); say('mindmapMsg','تم رسم الخريطة.',true); saveLabState(); renderMindmaps(); };
}
function showLabTab(tab) { document.querySelectorAll('[data-lab-tab]').forEach(x => x.classList.toggle('active', x.dataset.labTab === tab)); document.querySelectorAll('.lab-panel').forEach(x => x.classList.toggle('active', x.id === `lab-${tab}`)); if(tab==='games') renderMemoryGame(); }
function loadLocalLearningLab() { labState = getLabState(); bindLabForms(); renderLabProgress(); renderSummaries(); renderFlashcards(); renderQuizzes(); renderQuizPlay(); renderMindmaps(); renderMemoryGame(); }


/* نموذج النشر الموجّه: المعلمة تنشئ، والطالبة تستقبل فقط */
let teacherContents = [];
let teacherEditingId = null;
let studentContents = [];
let studentContentFilter = 'all';

const contentTypeName = type => ({summary:'ملخص دراسي',quiz:'اختبار قصير',flashcards:'بطاقات مراجعة',mindmap:'خريطة ذهنية',game:'لعبة تعليمية',assignment:'واجب',challenge:'تحدٍ تعليمي'})[type] || 'محتوى تعليمي';
function contentErrorMessage(error) { const message = String(error?.message || ''); return error?.code === '42P01' || /schema cache|does not exist|relation .* does not exist/i.test(message) ? 'لم يتم تفعيل جداول المحتوى بعد. شغّلي ملف supabase-teacher-content-migration.sql في مشروع Supabase الحالي ثم حدّثي الصفحة.' : `تعذر تحميل المحتوى: ${message || 'خطأ غير معروف'}`; }
function teacherPayloadValue() { const raw = $('teacherPayload').value.trim(); if (!raw) return {}; try { return JSON.parse(raw); } catch { throw new Error('بيانات التفاعل يجب أن تكون JSON صحيحة أو اتركيها فارغة.'); } }
function teacherFormPayload(published) { return { content_type:$('teacherContentType').value, title:$('teacherContentTitle').value.trim(), body:$('teacherContentBody').value.trim(), subject_name:$('teacherSubject').value.trim() || null, lesson_name:$('teacherLesson').value.trim() || null, payload:teacherPayloadValue(), target_student_id:$('teacherTargetStudent').value || null, is_published:published, published_at:published ? new Date().toISOString() : null, updated_at:new Date().toISOString() }; }
async function submitTeacherContent(published) {
  if (!isStaff()) return say('teacherContentMsg','هذه اللوحة مخصصة للمعلمة والإدارة.');
  let payload; try { payload = teacherFormPayload(published); } catch (e) { return say('teacherContentMsg',e.message); }
  if (!payload.title || !payload.body) return say('teacherContentMsg','أكملي عنوان المحتوى ونصه أولًا.');
  const result = teacherEditingId
    ? await db.from('wishah_learning_content').update(payload).eq('id',teacherEditingId)
    : await db.from('wishah_learning_content').insert({...payload,created_by:sessionUser.id});
  if (result.error) return say('teacherContentMsg',contentErrorMessage(result.error));
  say('teacherContentMsg',published ? 'تم إرسال المحتوى للطالبات.' : 'تم حفظ المسودة.',true); $('teacherContentForm').reset(); teacherEditingId = null; await loadTeacherDashboard();
}
function renderTeacherMetrics(responses = []) {
  const published = teacherContents.filter(x => x.is_published).length;
  $('teacherMetrics').innerHTML = `<div class="teacher-metric"><span>إجمالي المحتوى</span><b>${teacherContents.length}</b></div><div class="teacher-metric"><span>المنشور</span><b>${published}</b></div><div class="teacher-metric"><span>الإجابات المستلمة</span><b>${responses.length}</b></div>`;
}
function renderTeacherList(responses = []) {
  const stats = responses.reduce((map, row) => { const item = map[row.content_id] || {count:0,total:0}; item.count += 1; item.total += Number(row.score || 0); map[row.content_id] = item; return map; }, {});
  $('teacherContentList').innerHTML = teacherContents.length ? teacherContents.map(x => { const stat = stats[x.id] || {count:0,total:0}; const completion = stat.count ? Math.round((stat.total / stat.count) * 100) : 0; return `<article class="teacher-content-row"><div><span class="content-type-pill">${contentTypeName(x.content_type)}</span><h4>${esc(x.title)}</h4><small>${esc(x.subject_name || 'دون مادة')}${x.lesson_name ? ` · ${esc(x.lesson_name)}` : ''} · ${x.is_published ? 'مرسل' : 'مسودة'} · ${formatDate(x.created_at)}</small><small class="teacher-response-stat">إجابات: ${stat.count} · نسبة الإنجاز: ${completion}%</small></div><div class="teacher-row-actions"><button class="secondary-btn" data-teacher-edit="${esc(x.id)}">تعديل</button><button class="secondary-btn" data-teacher-resend="${esc(x.id)}">إعادة إرسال</button><button class="danger-btn" data-teacher-delete="${esc(x.id)}">حذف</button></div></article>`; }).join('') : '<div class="lab-empty"><span>✦</span><b>لا يوجد محتوى منشور بعد</b><small>أنشئي أول محتوى ليظهر للطالبات.</small></div>';
  document.querySelectorAll('[data-teacher-edit]').forEach(btn => btn.onclick = () => { const x=teacherContents.find(item=>item.id===btn.dataset.teacherEdit); if(!x) return; teacherEditingId=x.id; $('teacherContentType').value=x.content_type; $('teacherContentTitle').value=x.title; $('teacherSubject').value=x.subject_name || ''; $('teacherLesson').value=x.lesson_name || ''; $('teacherContentBody').value=x.body || ''; $('teacherPayload').value=JSON.stringify(x.payload || {},null,2); $('teacherTargetStudent').value=x.target_student_id || ''; window.scrollTo({top:0,behavior:'smooth'}); });
  document.querySelectorAll('[data-teacher-resend]').forEach(btn => btn.onclick = async () => { const r=await db.from('wishah_learning_content').update({is_published:true,published_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',btn.dataset.teacherResend); if(r.error) return say('teacherContentMsg',contentErrorMessage(r.error)); toast('تمت إعادة إرسال المحتوى'); await loadTeacherDashboard(); });
  document.querySelectorAll('[data-teacher-delete]').forEach(btn => btn.onclick = async () => { if(!confirm('هل تريدين حذف هذا المحتوى؟')) return; const r=await db.from('wishah_learning_content').delete().eq('id',btn.dataset.teacherDelete); if(r.error) return say('teacherContentMsg',contentErrorMessage(r.error)); toast('تم حذف المحتوى'); await loadTeacherDashboard(); });
}
async function loadTeacherStudents() { const r=await db.from('profiles').select('id,full_name,student_number').eq('role','student').order('full_name'); if(r.error) return; $('teacherTargetStudent').innerHTML='<option value="">جميع الطالبات المخولات</option>'+(r.data||[]).map(x=>`<option value="${esc(x.id)}">${esc(x.full_name || x.student_number || 'طالبة')}</option>`).join(''); }
function bindTeacherDashboard() {
  if (window.teacherDashboardBound) return; window.teacherDashboardBound=true;
  $('teacherContentForm').onsubmit=e=>{e.preventDefault();submitTeacherContent(true);}; $('teacherSaveDraft').onclick=()=>submitTeacherContent(false); $('teacherRefresh').onclick=()=>loadTeacherDashboard();
}
async function loadTeacherDashboard() {
  if (!isStaff()) return showPage('lab');
  bindTeacherDashboard(); await loadTeacherStudents();
  const r=await db.from('wishah_learning_content').select('*').order('created_at',{ascending:false});
  if(r.error){teacherContents=[]; $('teacherContentList').innerHTML=`<div class="lab-empty"><span>!</span><b>${esc(contentErrorMessage(r.error))}</b><small>لا تُنشأ واجهة شكلية قبل تفعيل التخزين الآمن.</small></div>`; $('teacherMetrics').innerHTML=''; return;}
  teacherContents=r.data||[]; const responses=await db.from('wishah_learning_responses').select('id,content_id,student_id,score'); renderTeacherMetrics(responses.data||[]); renderTeacherList(responses.data||[]);
}
function renderStudentShell() { $('page-lab').innerHTML=`<div class="page-heading"><div><p class="eyebrow">ماذا أرسل معلمي اليوم؟</p><h2>محتوى التعلم المرسل إليّ</h2></div><div class="student-content-note">تصل المواد من لوحة المعلمة فقط</div></div><div class="student-content-filters"><button class="active" data-student-filter="all">الكل</button><button data-student-filter="summary">ملخصات</button><button data-student-filter="quiz">اختبارات</button><button data-student-filter="flashcards">بطاقات</button><button data-student-filter="mindmap">خرائط</button><button data-student-filter="game">ألعاب</button><button data-student-filter="assignment">واجبات</button></div><div id="studentContentList" class="student-content-grid"></div><div id="studentContentViewer" class="student-content-viewer"></div>`; document.querySelectorAll('[data-student-filter]').forEach(btn=>btn.onclick=()=>{studentContentFilter=btn.dataset.studentFilter;document.querySelectorAll('[data-student-filter]').forEach(x=>x.classList.toggle('active',x===btn));renderStudentContentList();}); }
function renderStudentContentList() { const rows=studentContentFilter==='all'?studentContents:studentContents.filter(x=>x.content_type===studentContentFilter); $('studentContentList').innerHTML=rows.length?rows.map(x=>`<article class="received-content-card"><span class="content-type-pill">${contentTypeName(x.content_type)}</span><h3>${esc(x.title)}</h3><p>${esc(x.body || '')}</p><small>${esc(x.subject_name || 'محتوى تعليمي')} · ${formatDate(x.published_at || x.created_at)}</small><button class="primary" data-open-student-content="${esc(x.id)}">فتح والتفاعل</button></article>`).join(''): '<div class="lab-empty"><span>✦</span><b>لا يوجد محتوى مرسل بعد</b><small>ستظهر هنا أحدث المواد التي ترسلها المعلمة.</small></div>'; document.querySelectorAll('[data-open-student-content]').forEach(btn=>btn.onclick=()=>openStudentContent(btn.dataset.openStudentContent)); }
async function saveStudentResponse(contentId,response,score=null) { const r=await db.from('wishah_learning_responses').upsert({content_id:contentId,student_id:sessionUser.id,response,score,completed_at:new Date().toISOString(),updated_at:new Date().toISOString()},{onConflict:'content_id,student_id'}); if(r.error) return say('studentContentMsg',contentErrorMessage(r.error)); toast('تم تسجيل تفاعلكِ'); }
function openStudentContent(id) { const item=studentContents.find(x=>x.id===id); if(!item) return; const viewer=$('studentContentViewer'); const payload=item.payload||{}; if(item.content_type==='quiz' && Array.isArray(payload.questions)){ viewer.innerHTML=`<div class="received-view-card"><span class="content-type-pill">اختبار قصير</span>${payload.questions.map((q,i)=>`<div class="received-question"><h4>${esc(q.question||'سؤال')}</h4><div class="received-options">${(q.options||[]).map((o,j)=>`<button data-student-answer="${i}:${j}">${esc(o)}</button>`).join('')}</div></div>`).join('')}<p id="studentContentMsg" class="message"></p></div>`; document.querySelectorAll('[data-student-answer]').forEach(btn=>btn.onclick=()=>{const [qi,oi]=btn.dataset.studentAnswer.split(':').map(Number); const q=payload.questions[qi]; document.querySelectorAll(`[data-student-answer^="${qi}:"]`).forEach(x=>x.disabled=true); const correct=oi===Number(q.correct); btn.classList.add(correct?'answer-correct':'answer-wrong'); saveStudentResponse(id,{answers:{[qi]:oi}},correct?1:0);}); } else if(item.content_type==='flashcards' && Array.isArray(payload.cards)){ viewer.innerHTML=`<div class="received-view-card"><span class="content-type-pill">بطاقات مراجعة</span><div class="received-flashcards">${payload.cards.map((c,i)=>`<button class="received-flashcard" data-received-card="${i}"><b>${esc(c.front||c.question||'')}</b><small>${esc(c.back||c.answer||'اضغطي لعرض الإجابة')}</small></button>`).join('')}</div><button class="primary" id="markContentDone">تمت المراجعة</button><p id="studentContentMsg" class="message"></p></div>`; document.querySelectorAll('[data-received-card]').forEach(x=>x.onclick=()=>x.classList.toggle('revealed')); $('markContentDone').onclick=()=>saveStudentResponse(id,{reviewed:true},1); } else { viewer.innerHTML=`<div class="received-view-card"><span class="content-type-pill">${contentTypeName(item.content_type)}</span><h3>${esc(item.title)}</h3><p>${esc(item.body||'')}</p>${payload.image_url?`<img class="received-map-image" src="${esc(payload.image_url)}" alt="خريطة ذهنية">`:''}<button class="primary" id="markContentDone">تم الاطلاع وإنجاز النشاط</button><p id="studentContentMsg" class="message"></p></div>`; $('markContentDone').onclick=()=>saveStudentResponse(id,{viewed:true},1); } viewer.scrollIntoView({behavior:'smooth',block:'start'}); }
async function loadLearningLab() { if(isStaff()) return showPage('teacher'); if(!$('studentContentList')) renderStudentShell(); const r=await db.from('wishah_learning_content').select('id,content_type,title,body,subject_name,lesson_name,payload,published_at,created_at').eq('is_published',true).or(`target_student_id.is.null,target_student_id.eq.${sessionUser.id}`).order('published_at',{ascending:false}); if(r.error){studentContents=[];$('studentContentList').innerHTML=`<div class="lab-empty"><span>!</span><b>${esc(contentErrorMessage(r.error))}</b><small>سيظهر المحتوى بعد تفعيل قناة النشر الآمنة.</small></div>`;return;} studentContents=r.data||[]; renderStudentContentList(); }


/* الحسابات المركزية: لا تنفذ الواجهة أي عملية حساسة مباشرة على Auth */
async function accountAdminRequest(body) {
  const session = (await db?.auth.getSession())?.data?.session;
  if (!session) return { error:{ message:'انتهت جلسة الدخول.' } };
  try {
    const response = await fetch(accountAdminUrl, { method:'POST', headers:{'Content-Type':'application/json', apikey:C.supabaseAnonKey, Authorization:`Bearer ${session.access_token}`}, body:JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 404) return { error:{ message:'خدمة إدارة الحسابات غير منشورة في Supabase بعد. انشري وظيفة account-admin بالاسم نفسه ثم حاولي مرة أخرى.' } };
    return response.ok ? payload : { error:{ message:payload.error || 'تعذر تنفيذ العملية.' } };
  } catch { return { error:{ message:'تعذر الاتصال بخدمة إدارة الحسابات.' } }; }
}
function showPasswordChangeModal() { $('passwordChangeModal')?.classList.remove('hidden'); $('newAccountPassword')?.focus(); }
function hidePasswordChangeModal() { $('passwordChangeModal')?.classList.add('hidden'); mustChangeAccountPassword = false; }
async function changeOwnPassword(event) {
  event.preventDefault();
  const password = $('newAccountPassword').value, confirmation = $('newAccountPasswordConfirm').value;
  if (password.length < 8) return say('passwordChangeMsg','استخدمي 8 أحرف على الأقل.');
  if (password !== confirmation) return say('passwordChangeMsg','كلمتا المرور غير متطابقتين.');
  const result = await accountAdminRequest({action:'change_password',new_password:password});
  if (result.error) return say('passwordChangeMsg',result.error.message);
  say('passwordChangeMsg','تم تغيير كلمة المرور بنجاح.',true); $('passwordChangeForm').reset(); setTimeout(hidePasswordChangeModal,500);
}
function accountRoleFields() {
  const role = $('accountRole')?.value;
  $('accountStudentNumberField')?.classList.toggle('hidden', role !== 'student');
  $('accountClassField')?.classList.toggle('hidden', role !== 'student');
  $('accountSectionField')?.classList.toggle('hidden', role !== 'student');
  $('accountSpecializationField')?.classList.toggle('hidden', role !== 'teacher');
  $('accountPermissionsField')?.classList.toggle('hidden', role !== 'staff');
}
function accountStatusLabel(status) { return status === 'active' ? 'نشط' : 'موقوف'; }
function accountRoleLabel(role) { return ({teacher:'معلمة',student:'طالبة',staff:'إدارة'})[role] || role; }
function renderAccounts(rows = []) {
  const target = $('accountList');
  if (!target) return;
  target.innerHTML = rows.length ? rows.map(row => `<article class="account-row"><div><span class="content-type-pill">${accountRoleLabel(row.account_role || row.role)}</span><h4>${esc(row.full_name || '—')}</h4><small>@${esc(row.username || '—')} · ${esc(row.student_number || row.specialization || '—')}</small><small class="account-status ${row.account_status === 'active' ? 'is-active' : 'is-suspended'}">${accountStatusLabel(row.account_status)}${row.must_change_password ? ' · تغيير كلمة المرور مطلوب' : ''}</small></div><div class="account-row-actions"><button class="secondary-btn" data-account-edit="${esc(row.id)}">تعديل</button><button class="secondary-btn" data-account-reset="${esc(row.id)}">إعادة تعيين كلمة المرور</button><button class="${row.account_status === 'active' ? 'danger-btn' : 'secondary-btn'}" data-account-status="${esc(row.id)}" data-next-status="${row.account_status === 'active' ? 'suspended' : 'active'}">${row.account_status === 'active' ? 'إيقاف' : 'إعادة تفعيل'}</button></div></article>`).join('') : '<div class="lab-empty"><span>✦</span><b>لا توجد حسابات منشأة بعد</b><small>أنشئي الحسابات من النموذج الآمن.</small></div>';
  rows.forEach(row => {
    const edit = document.querySelector(`[data-account-edit="${CSS.escape(row.id)}"]`);
    edit && (edit.onclick = async () => { const name = prompt('الاسم الكامل الجديد:', row.full_name || ''); if (name === null || !name.trim()) return; const studentNumber = row.account_role === 'student' ? prompt('الرقم المدرسي:', row.student_number || '') : row.student_number; const classId = row.account_role === 'student' ? prompt('الصف:', row.class_id || '') : row.class_id; const section = row.account_role === 'student' ? prompt('الشعبة:', row.section || '') : row.section; const specialization = row.account_role === 'teacher' ? prompt('التخصص:', row.specialization || '') : row.specialization; const result = await accountAdminRequest({action:'update_profile',profile_id:row.id,profile:{full_name:name,student_number:studentNumber,specialization,section,class_id:classId}}); if (result.error) return say('accountMsg',result.error.message); toast('تم تعديل بيانات الحساب'); loadAccounts(); });
    const reset = document.querySelector(`[data-account-reset="${CSS.escape(row.id)}"]`);
    reset && (reset.onclick = async () => { if (!confirm(`إعادة تعيين كلمة مرور ${row.full_name}؟`)) return; const result = await accountAdminRequest({action:'reset_password',profile_id:row.id}); if (result.error) return say('accountMsg',result.error.message); showCredentials(row.username,result.credentials.temporary_password,'تم إنشاء كلمة مرور مؤقتة جديدة.'); loadAccounts(); });
    const status = document.querySelector(`[data-account-status="${CSS.escape(row.id)}"]`);
    status && (status.onclick = async () => { const next = status.dataset.nextStatus; const result = await accountAdminRequest({action:'set_status',profile_id:row.id,status:next}); if (result.error) return say('accountMsg',result.error.message); toast(next === 'active' ? 'تمت إعادة تفعيل الحساب' : 'تم إيقاف الحساب'); loadAccounts(); });
  });
}
async function loadAccounts() {
  if (!canAdmin() || !$('accountList')) return;
  $('accountListStatus').textContent = 'جارٍ التحميل…';
  const result = await accountAdminRequest({action:'list',query:$('accountSearch')?.value || ''});
  if (result.error) { $('accountList').innerHTML = `<div class="lab-empty"><span>!</span><b>${esc(result.error.message)}</b><small>راجعي ترحيل الحسابات ونشر وظيفة account-admin.</small></div>`; $('accountListStatus').textContent = ''; return; }
  renderAccounts(result.accounts || []); $('accountListStatus').textContent = `${(result.accounts || []).length} حساب`;
}
function showCredentials(username, password, message = 'سلّمي هذه البيانات لصاحبة الحساب عبر قناة آمنة، ولن تظهر مرة أخرى تلقائيًا.') {
  const box = $('accountCredentials'); if (!box) return;
  box.classList.remove('hidden'); box.innerHTML = `<strong>${esc(message)}</strong><div>اسم المستخدم: <b>${esc(username || '—')}</b></div><div>كلمة المرور المؤقتة: <b>${esc(password)}</b></div><small>يجب تغيير كلمة المرور عند أول دخول.</small>`;
}
async function createManagedAccount(event) {
  event.preventDefault();
  if (!canAdmin()) return say('accountMsg','هذه العملية للمديرة الرئيسية فقط.');
  const role = $('accountRole').value, permissions = $('accountPermissions').value.split('،').join(',').split(',').map(x=>x.trim()).filter(Boolean);
  const result = await accountAdminRequest({action:'create',role,temporary_password:$('accountTemporaryPassword').value.trim(),permissions,profile:{full_name:$('accountFullName').value.trim(),student_number:$('accountStudentNumber').value.trim(),class_id:$('accountClass').value.trim(),section:$('accountSection').value.trim(),specialization:$('accountSpecialization').value.trim()},username:$('accountUsername').value.trim()});
  if (result.error) return say('accountMsg',result.error.message);
  say('accountMsg','تم إنشاء الحساب بنجاح.',true); showCredentials(result.credentials.username,result.credentials.temporary_password); $('accountForm').reset(); accountRoleFields(); loadAccounts();
}
$('passwordChangeForm')?.addEventListener('submit', changeOwnPassword);
$('accountRole')?.addEventListener('change', accountRoleFields);
$('accountForm')?.addEventListener('submit', createManagedAccount);
$('accountRefresh')?.addEventListener('click', loadAccounts);
$('accountSearch')?.addEventListener('input', () => { clearTimeout(window.accountSearchTimer); window.accountSearchTimer = setTimeout(loadAccounts,250); });
accountRoleFields();
