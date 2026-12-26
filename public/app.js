'use strict';
const $ = (id) => document.getElementById(id);
const STATES = { online: '🟢 متصل', offline: '🔴 غير متصل', connecting: '🟡 يتصل', reconnecting: '🟡 يعيد الاتصال' };
let toastTimer;

function toast(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 3500);
}

async function api(url, body) {
  const response = await fetch(url, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Seraphim': '1' },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && url !== '/api/login') show(false);
    throw new Error(data.error);
  }
  return data;
}

function show(inside) {
  $('login').hidden = inside;
  $('panel').hidden = !inside;
}

// textContent only: names and logs come from Messenger and are not trusted HTML.
function item(text, label, onClick) {
  const li = document.createElement('li');
  const span = document.createElement('span');
  span.textContent = text;
  li.append(span);
  if (label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ghost';
    button.textContent = label;
    button.addEventListener('click', onClick);
    li.append(button);
  }
  return li;
}

async function act(action, data) {
  try {
    await api('/api/action', { action, data });
    toast('تم');
    await refresh();
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
}

const duration = (s) => `${Math.floor(s / 86400)}ي ${Math.floor((s % 86400) / 3600)}س ${Math.floor((s % 3600) / 60)}د`;
const fill = (id, rows, empty) => $(id).replaceChildren(...(rows.length ? rows : [item(empty)]));

async function refresh() {
  const d = await api('/api/overview');
  show(true);
  const stats = [['الحالة', STATES[d.state]], ['مدة الاتصال', duration(d.uptime)], ['مدة التشغيل', duration(d.processUptime)],
    ['المجموعات', d.groups], ['المستخدمون', d.users], ['الذاكرة', `${d.memory} MB`]];
  $('stats').replaceChildren(...stats.map(([name, value]) => {
    const div = document.createElement('div');
    div.className = 'stat';
    const small = document.createElement('small');
    small.textContent = name;
    const b = document.createElement('b');
    b.textContent = value;
    div.append(small, b);
    return div;
  }));
  const accounts = d.accounts.flatMap((a) => [
    item(`${a.active ? '⭐ ' : ''}${a.label}`, a.active ? null : 'تفعيل', () => act('account.activate', { id: a.id })),
    item('', 'حذف الجلسة', () => confirm(`حذف ${a.label}؟`) && act('account.remove', { id: a.id })),
  ]);
  fill('accounts', accounts, 'لا توجد حسابات بعد. أضف AppState بالأسفل.');
  fill('admins', d.admins.map((id) => item(id, 'حذف', () => act('admin.remove', { id }))), 'لا يوجد مشرفون مضافون من الواجهة.');
  fill('replies', d.replies.map((r) => item(`${r.trigger} ← ${r.response}`, 'حذف', () => act('reply.remove', { trigger: r.trigger }))), 'لا توجد ردود.');
  fill('commands', d.commands.map((c) => item(`${c.enabled ? '🟢' : '🔴'} ${c.name} — ${c.description}`,
    c.name === 'help' ? null : c.enabled ? 'تعطيل' : 'تفعيل', () => act('command.toggle', { name: c.name }))), 'لا أوامر');
  const dev = d.developer;
  fill('developer', [`المطور: ${dev.name}`, `البادئة: ${dev.prefix}`, `معرّفات المطور: ${dev.ids.join(', ') || 'غير مضبوطة'}`,
    `عدد المشرفين: ${dev.admins}`, `الذكاء الاصطناعي: ${dev.ai ? 'مفعّل' : 'غير مفعّل'}`].map((t) => item(t)), '');
  fill('logs', d.logs.map((l) => item(`${l.time.slice(5, 19)} ${l.level} ${l.message}`)), 'empty');
}

function onSubmit(id, handler) {
  $(id).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    if (await handler(Object.fromEntries(new FormData(form)))) form.reset();
  });
}

onSubmit('login', async (data) => {
  try {
    await api('/api/login', data);
    await refresh();
    return true;
  } catch (error) {
    toast(error.message);
    return false;
  }
});
onSubmit('addAccount', (data) => act('account.add', data));
onSubmit('addAdmin', (data) => act('admin.add', data));
onSubmit('addReply', (data) => act('reply.add', data));
document.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => act(b.dataset.action, {})));
$('logout').addEventListener('click', async () => { await api('/api/logout', {}); show(false); });

refresh().catch(() => show(false));
setInterval(() => { if (!$('panel').hidden && !document.hidden) refresh().catch(() => {}); }, 5000);
