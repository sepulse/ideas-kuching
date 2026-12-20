'use strict';
const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const en = root.lang === 'en-MY';
const text = (ms, english) => en ? english : ms;
const menu = $('.menu');
const drawer = $('#drawer');
const viewer = $('#viewer');
const bar = $('.bar');

function sizeHeader() {
  root.classList.remove('compact');
  if (bar.scrollWidth > bar.clientWidth) root.classList.add('compact');
  root.style.setProperty('--head', $('header').offsetHeight + 'px');
  if (drawer.open && !menu.offsetWidth) drawer.close();
}
menu.onclick = () => {
  menu.setAttribute('aria-expanded','true');
  drawer.showModal();
};
drawer.onclose = () => menu.setAttribute('aria-expanded','false');
for (const dialog of [drawer,viewer]) {
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  };
}
drawer.querySelectorAll('a').forEach(link => link.onclick = event => {
  event.preventDefault();
  drawer.close();
  history.pushState(null,'',link.hash);
  switchLanguage();
  $(link.hash).scrollIntoView();
  const title = $(link.hash).querySelector('h2');
  title.tabIndex = -1;
  title.focus({preventScroll:true});
});
document.querySelectorAll('.poster').forEach(link => link.onclick = event => {
  if (!viewer.showModal || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const image = viewer.querySelector('img');
  image.src = link.href;
  image.alt = link.getAttribute('aria-label');
  viewer.onclose = () => link.focus({preventScroll:true});
  viewer.showModal();
});
if (drawer.showModal) root.classList.add('enhanced');
sizeHeader();
document.fonts.ready.then(sizeHeader);
window.addEventListener('resize',sizeHeader);
const fragments = [
  ['keahlian','membership'],
  ['literasi','literacy'],['inovasi','innovation'],['usahawan','enterprise'],
  ['atas','top'],['utama','main'],['tentang','about'],['jawatankuasa','committee'],['matlamat','goals'],
  ['program','programmes'],['visi','vision'],['rancangan','plans'],['sertai','join'],['soalan','faq'],['kerjasama','contact']
];
function switchLanguage() {
  if ($('.membership').matches(':target')) $('.membership').open = true;
  const pair = fragments.find(ids => ids[Number(en)] === location.hash.slice(1));
  $('[data-switch]').hash = pair ? pair[Number(!en)] : '';
}
switchLanguage();
window.addEventListener('hashchange',switchLanguage);

const profile = $('.profile');
document.addEventListener('click', e => {
  if (!e.target.closest('.profile summary')) profile.open = false;
});
document.addEventListener('focusin', e => {
  if (!profile.contains(e.target)) profile.open = false;
});
profile.addEventListener('keydown',e => {
  if (e.key === 'Escape') {
    profile.open = false;
    profile.querySelector('summary').focus();
  }
});
const links = Array.from(document.querySelectorAll('.desktop a,.bar>.btn'));
const sections = Array.from(document.querySelectorAll('main section[id]'));
let pending = false;
function highlight() {
  pending = false;
  const current = sections.filter(s => s.getBoundingClientRect().top < innerHeight * .34).pop();
  const target = current ? current.id : document.body.id;
  for (const link of links) {
    if (link.hash === '#' + target) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
  profile.classList.toggle('current',!!profile.querySelector('[aria-current]'));
}
window.addEventListener('scroll',()=>{
  if (!pending) {pending = true;requestAnimationFrame(highlight);}
},{passive:true});
highlight();

// Reveal once, staggering siblings in reading order. No JS leaves content visible.
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
if ('IntersectionObserver' in window && motion.matches) {
  const items = document.querySelectorAll([
    '.about > *', '.ajk-note', '.ajk-list', '.goals-head', '.pillar',
    '.focus > .tag', '.focus > h2', '.stories article',
    '.statement', '.missions > *', '.plans-head', '.plan-list li', '.join > .wrap > :first-child',
    '.choices article', '.membership', '.faq > div', '.contact > .wrap > *'
  ].join(','));
  const entrance = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      entrance.unobserve(target);
      target.classList.remove('reveal-pending');
      if (target.matches(':focus-within')) continue;
      target.classList.add('arrived');
      const finish = event => {
        if (event.target !== target && event.type !== 'focusin') return;
        target.classList.remove('arrived');
        target.removeEventListener('animationend', finish);
        target.removeEventListener('focusin', finish);
      };
      target.addEventListener('animationend', finish);
      target.addEventListener('focusin', finish);
    }
  }, {rootMargin:'0px 0px -8% 0px', threshold:0.08});
  const counts = new Map();
  for (const item of items) {
    const index = counts.get(item.parentElement) || 0;
    counts.set(item.parentElement, index + 1);
    item.style.setProperty('--reveal-delay', (index * 70) + 'ms');
    item.classList.add('reveal-pending');
    entrance.observe(item);
  }
  motion.addEventListener('change', () => {
    entrance.disconnect();
    items.forEach(item => item.classList.remove('reveal-pending', 'arrived'));
  }, {once:true});
}

// Keep the form inert until all local draft handlers are ready.
const form = $('form');
const fields = form.elements;
const preview = $('[data-draft-box]');
const statusLine = $('[data-draft-status]');
const email = form.dataset.email;
const copyEmail = $('[data-email-copy]');
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch { return false; }
}
copyEmail.onclick = async () => {
  $('.mail + small').textContent = await copy(email)
    ? text('Alamat disalin.','Address copied.')
    : text('Pilih dan salin alamat di atas.','Select and copy the address above.');
};
copyEmail.hidden = false;
document.querySelectorAll('[data-topic]').forEach(link => link.onclick = event => {
  event.preventDefault();
  history.pushState(null,'',link.hash);
  switchLanguage();
  $(link.hash).scrollIntoView();
  fields.topik.value = link.dataset.topic;
  if (!preview.hidden) draft(null);
  fields.topik.focus({preventScroll:true});
  if (fields.topik.getBoundingClientRect().bottom > innerHeight) fields.topik.scrollIntoView({block:'center'});
});
const errors = {
  nama:text('Masukkan nama anda.','Enter your name.'),
  hubung:text('Masukkan e-mel atau nombor telefon supaya kami boleh membalas.','Enter an email or phone number so we can reply.'),
  mesej:text('Tuliskan mesej anda.','Enter your message.')
};
for (const [name,message] of Object.entries(errors)) {
  const field = fields[name];
  const hint = document.createElement('div');
  hint.id = name + '-error';
  hint.className = 'error';
  hint.hidden = true;
  hint.textContent = message;
  field.after(hint);
  field.setAttribute('aria-describedby',hint.id);
  field.oninput = () => {
    hint.hidden = true;
    field.removeAttribute('aria-invalid');
  };
}
form.oninput = () => { if (!preview.hidden) draft(null); };
async function draft(shouldCopy) {
  let first;
  if (shouldCopy !== null) for (const name of Object.keys(errors)) {
    const field = fields[name];
    if (!field.value.trim()) {
      first ||= field;
      field.setAttribute('aria-invalid','true');
      $('#'+name+'-error').hidden = false;
    }
  }
  if (first) {
    first.focus({preventScroll:true});
    first.scrollIntoView({block:'center'});
    return;
  }
  const value = name => fields[name].value.trim();
  const subject = (value('topik')+' — '+value('nama')).replace(/[\r\n]/g,' ');
  const body = [
    text('Salam sejahtera pasukan IDEAS Kuching,','Hello IDEAS Kuching,'),'',
    text('Tujuan: ','Topic: ')+value('topik'),
    text('Nama: ','Name: ')+value('nama'),
    text('Untuk dihubungi: ','Contact: ')+value('hubung'),
    ...(value('lokasi') ? [text('Komuniti: ','Community: ')+value('lokasi')] : []),
    '',value('mesej')
  ].join('\r\n');
  const full = text('Kepada: ','To: ')+email+'\n'+text('Subjek: ','Subject: ')+subject+'\n\n'+body;
  $('[data-draft-preview]').textContent = full;
  preview.hidden = false;
  statusLine.classList.remove('error');
  statusLine.textContent = '';
  if (shouldCopy === null) return;
  if (preview.getBoundingClientRect().bottom > innerHeight) {
    preview.scrollIntoView({block:'start'});
  }
  if (shouldCopy) {
    const ok = await copy(full);
    statusLine.classList.toggle('error',!ok);
    statusLine.textContent = ok ? text('Teks disalin.','Message copied.') : text('Pilih dan salin teks di atas secara manual.','Select and copy the text above manually.');
  } else {
    statusLine.textContent = text('Jika aplikasi e-mel tidak dibuka, salin teks di atas.','If your email app does not open, copy the text above.');
    location.href = 'mailto:'+email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  }
}
// Hantar terus melalui Worker (/api/hubungi). Draf e-mel di atas kekal sebagai sandaran jika penghantaran gagal.
const sendStatus = $('[data-send-status]');
const submit = form.querySelector('button[type="submit"]');
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9\-\s()]{6,19}$/;
function flag(name, message) {
  const field = fields[name], hint = $('#'+name+'-error');
  field.setAttribute('aria-invalid','true');
  if (hint) { if (message) hint.textContent = message; hint.hidden = false; }
  return field;
}
function check() {
  let first;
  for (const name of Object.keys(errors)) {
    $('#'+name+'-error').textContent = errors[name];
    if (!fields[name].value.trim()) { const f = flag(name); first ||= f; }
  }
  const contact = fields.hubung.value.trim();
  if (contact && !EMAIL_RE.test(contact) && !PHONE_RE.test(contact)) {
    const f = flag('hubung', text('Masukkan alamat e-mel atau nombor telefon yang sah.','Enter a valid email address or phone number.'));
    first ||= f;
  }
  if (first) { first.focus({preventScroll:true}); first.scrollIntoView({block:'center'}); }
  return !first;
}
function say(message, isError) {
  sendStatus.textContent = message;
  sendStatus.classList.toggle('error', !!isError);
}
const FAILED = {
  turnstile: text('Pengesahan keselamatan belum selesai atau gagal. Sila cuba lagi.','The security check did not complete. Please try again.'),
  had: text('Terlalu banyak cubaan. Sila tunggu seminit dan cuba lagi.','Too many attempts. Please wait a minute and try again.'),
};
form.onsubmit = async event => {
  event.preventDefault();
  say('');
  if (!check()) return;
  const data = new FormData(form);
  if (!data.get('cf-turnstile-response')) { say(FAILED.turnstile, true); return; }
  submit.disabled = true;
  say(text('Menghantar…','Sending…'));
  let out = {};
  try {
    const res = await fetch(form.action, {method:'POST', body:data, headers:{Accept:'application/json'}});
    out = await res.json().catch(() => ({}));
    if (res.ok && out.ok) {
      form.reset();
      preview.hidden = true;
      say(text('Terima kasih. Mesej anda telah diterima dan kami akan menghubungi anda.','Thank you. Your message has been received and we will get back to you.'));
      return;
    }
  } catch {}
  finally {
    submit.disabled = false;
    if (window.turnstile) window.turnstile.reset();
  }
  if (out.ralat === 'medan' && Array.isArray(out.medan)) {
    let first;
    for (const name of out.medan) if (fields[name]) { const f = flag(name); first ||= f; }
    if (first) first.focus();
    say(text('Sila semak medan yang ditanda.','Please check the highlighted fields.'), true);
  } else if (FAILED[out.ralat]) {
    say(FAILED[out.ralat], true);
  } else {
    // Sandaran: tunjuk draf supaya pengunjung masih boleh menghantar melalui e-mel.
    await draft(null);
    say(text('Mesej tidak dapat dihantar buat masa ini. Salin draf di bawah dan e-mel ke ','Your message could not be sent right now. Copy the draft below and email it to ')+email+'.', true);
  }
};
form.noValidate = true;
$('[data-copy-preview]').onclick = () => draft(true);
$('fieldset').disabled = false;
$('fieldset').hidden = false;
