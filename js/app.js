'use strict';
/* Story Studio — application module.
   Owns the state object, renders every panel from it and persists it
   to localStorage. Prompt text itself is produced by prompt-engine.js. */
(() => {
  const D = window.STUDIO_DATA;
  const { fa, esc, dateLabel, dayDiff } = window.StudioUtils;
  const { build: buildPrompt, tag: tagOf } = window.StoryPromptEngine;

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'story-studio-v1';

  /* ---------- state shape ---------- */

  const emptyProduct = () => ({ name: '', price: '', url: '', notes: '' });

  const enums = {
    theme: Object.keys(D.themes),
    mode: ['products', 'category'],
    category: Object.keys(D.categories),
    audience: ['unspecified', 'men', 'women', 'unisex', 'kids'],
    presentation: ['reference', 'garment', 'model'],
    detailType: Object.keys(D.detailTypes),
    currency: ['تومان', 'ریال', '€', '$', ''],
    priceMode: ['details', 'all', 'none'],
    display: Object.keys(D.displays),
    layout: Object.keys(D.layouts),
    textMode: ['blank', 'include', 'none'],
    tagMode: ['fa', 'en', 'none'],
  };
  const strings = ['customCategory', 'styleUrl', 'extra', 'headline', 'countdown', 'cta', 'detailHeadline'];
  const numbers = [['day', 0, 6], ['count', 1, 5], ['storyCount', 1, 6]];

  function countdown(theme, day) {
    const t = D.themes[theme], date = t.days[day][0];
    if (!t.event) return '';
    let n = dayDiff(t.event, date), name = theme === 'yalda' ? 'یلدا' : theme === 'christmas' ? 'کریسمس' : 'سال نو میلادی';
    if (theme === 'christmas' && n < 0) { n = dayDiff('2027-01-01', date); name = 'سال نو میلادی'; }
    if (n < 0) return '';
    if (n === 0) return theme === 'yalda' ? 'امشب یلداست!' : theme === 'christmas' ? 'کریسمس مبارک!' : 'سال نو مبارک!';
    return `${fa(n)} روز تا ${name}`;
  }

  function fresh() {
    return {
      theme: 'winter', day: 0, mode: 'products', category: 'sweaters', customCategory: '',
      audience: 'unspecified', count: 3, presentation: 'reference', storyCount: 1, detailType: 'hero',
      details: [0, 1, 2], currency: 'تومان', priceMode: 'details',
      products: Array.from({ length: 5 }, emptyProduct), categoryProduct: emptyProduct(), styleUrl: '',
      display: 'arches', layout: 'auto', backgrounds: [...D.defaults.winter], moods: ['warm', 'luxury', 'magic', 'cinematic'],
      extra: '', textMode: 'blank', tagMode: 'fa',
      headline: D.themes.winter.days[0][3], countdown: '', cta: 'شماره مدل دلخواهتو ریپلای کن!', detailHeadline: '',
    };
  }

  const cleanProduct = (p) => Object.fromEntries(
    Object.keys(emptyProduct()).map((k) => [k, typeof p?.[k] === 'string' ? p[k].slice(0, 4000) : ''])
  );

  /* Accept any parsed JSON but keep only known, valid values. */
  function normalize(raw) {
    let s = fresh();
    if (!raw || typeof raw !== 'object') return s;
    for (const [k, vals] of Object.entries(enums)) if (vals.includes(raw[k])) s[k] = raw[k];
    for (const k of strings) if (typeof raw[k] === 'string') s[k] = raw[k].slice(0, 6000);
    for (const [k, min, max] of numbers) if (Number.isInteger(raw[k])) s[k] = Math.max(min, Math.min(max, raw[k]));
    for (const k of ['backgrounds', 'moods']) if (Array.isArray(raw[k])) s[k] = [...new Set(raw[k].filter((v) => Object.hasOwn(D[k], v)))];
    if (Array.isArray(raw.products)) s.products = Array.from({ length: 5 }, (_, i) => cleanProduct(raw.products[i]));
    s.categoryProduct = cleanProduct(raw.categoryProduct);
    if (Array.isArray(raw.details)) s.details = [...new Set(raw.details.filter((i) => Number.isInteger(i) && i >= 0 && i < 5))];
    return s;
  }

  let state;
  try { state = normalize(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { state = fresh(); }

  let prompts = [];   // current output, one object per story
  let toastTimer;

  /* ---------- tiny UI helpers ---------- */

  function toast(msg) {
    $('toast').textContent = msg;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2500);
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { /* File mode or quota: app remains usable. */ }
  }

  const options = (obj) => Object.entries(obj)
    .map(([v, a]) => `<option value="${esc(v)}">${esc(a[0])}</option>`).join('');

  /* ---------- day / sequence selection ---------- */

  function setDay(theme, day) {
    state.theme = theme;
    state.day = day;
    const d = D.themes[theme].days[day];
    state.display = d[2];
    state.backgrounds = [...D.defaults[theme]];
    state.headline = d[3];
    state.countdown = countdown(theme, day);
    renderAll();
  }

  /* Keep storyCount/details consistent with mode + product count. */
  function normalizeSequence() {
    const n = state.mode === 'category' ? 1 : state.count;
    state.storyCount = Math.min(state.storyCount, state.mode === 'category' ? 1 : n + 1);
    const needed = state.storyCount - 1;
    let valid = state.details.filter((i) => i < n).slice(0, needed);
    for (let i = 0; i < n && valid.length < needed; i++) if (!valid.includes(i)) valid.push(i);
    state.details = valid.sort((a, b) => a - b);
  }

  /* ---------- rendering ---------- */

  function renderCalendar() {
    const t = D.themes[state.theme], d = t.days[state.day];
    $('themes').innerHTML = Object.entries(D.themes).map(([k, v], i) =>
      `<button type="button" class="theme ${k === state.theme ? 'active' : ''}" data-theme="${k}" aria-pressed="${k === state.theme}" style="background:linear-gradient(125deg,${v.colors[0]},${v.colors[1]})"><small>هفته ${fa(i + 1)}</small><strong>${v.name}</strong><small>${dateLabel(v.days[0][0])} – ${dateLabel(v.days[6][0])}</small></button>`).join('');
    $('days').innerHTML = t.days.map((x, i) =>
      `<button type="button" class="day ${i === state.day ? 'active' : ''}" data-day="${i}" aria-pressed="${i === state.day}"><span>روز ${fa(i + 1)} · ${dateLabel(x[0])}</span><strong>${x[1]}</strong><span>${esc(countdown(state.theme, i))}</span></button>`).join('');
    $('dayTitle').textContent = d[1];
    $('dayMeta').textContent = `${dateLabel(d[0])} · ${t.name} · ${countdown(state.theme, state.day) || 'کمپین زمستانی'}`;
    $('palette').innerHTML = t.colors.map((c) => `<b style="background:${c}" title="${c}"></b>`).join('');
  }

  function renderChecks(id, dict) {
    $(id).innerHTML = Object.entries(dict).map(([k, v]) =>
      `<label class="check"><input type="checkbox" data-group="${id}" value="${k}" ${state[id].includes(k) ? 'checked' : ''}>${v[0]}</label>`).join('');
  }

  function renderSequence() {
    normalizeSequence();
    let n = state.mode === 'category' ? 1 : state.count;
    $('countWrap').hidden = state.mode === 'category';
    $('customCategoryWrap').hidden = state.category !== 'custom';
    $('storyCount').innerHTML = Array.from({ length: state.mode === 'category' ? 1 : n + 1 }, (_, i) =>
      `<option value="${i + 1}">${fa(i + 1)} استوری${i === 0 ? ' (معرفی)' : ' (معرفی + ' + fa(i) + ' جزئیات)'}</option>`).join('');
    $('storyCount').value = state.storyCount;
    $('detailTypeWrap').hidden = state.storyCount === 1;
    $('sequenceNote').textContent = state.mode === 'category'
      ? 'یک تصویر معرفی دسته؛ بدون مدل‌های شماره‌دار یا قیمت محصول.'
      : state.storyCount === 1
        ? 'یک استوری برای معرفی همه محصولات انتخاب‌شده.'
        : `استوری اول: ${fa(n)} محصول. سپس ${fa(state.storyCount - 1)} استوری جداگانه برای محصولات تیک‌خورده.`;
    $('detailSelection').innerHTML = state.storyCount === 1 ? '' : Array.from({ length: n }, (_, i) =>
      `<label class="check"><input type="checkbox" data-detail="${i}" ${state.details.includes(i) ? 'checked' : ''}>جزئیات مدل ${fa(i + 1)}</label>`).join('');
  }

  function renderProducts() {
    let category = state.mode === 'category';
    let list = category ? [state.categoryProduct] : state.products.slice(0, state.count);
    $('productBadge').textContent = category ? 'مرجع دسته' : `${fa(list.length)} مدل`;
    $('products').innerHTML = list.map((p, i) => `<div class="product"><div class="product-head"><span class="num">${fa(i + 1)}</span>${category ? 'تصویر نماینده دسته' : `مدل ${fa(i + 1)}`}</div><div class="fields"><label>${category ? 'عنوان دسته' : 'نام / کد محصول'}<input data-product="${i}" data-field="name" value="${esc(p.name)}" placeholder="${category ? 'پوشاک مردانه' : 'مثلاً پلیور زرشکی'}"></label>${category ? '' : `<label>قیمت<input data-product="${i}" data-field="price" value="${esc(p.price)}" placeholder="مثلاً ۱٬۲۹۰٬۰۰۰"></label>`}<label class="wide">URL عکس مرجع<input data-product="${i}" data-field="url" dir="ltr" value="${esc(p.url)}" placeholder="https://…"></label><label class="wide">جزئیات مهم / مرجع دوم (اختیاری)<input data-product="${i}" data-field="notes" value="${esc(p.notes)}" placeholder="رنگ، جنس، نوشته، لینک نمای نزدیک…"></label></div></div>`).join('');
  }

  /* ---------- output ---------- */

  function renderOutput() {
    normalizeSequence();
    let s = state, t = D.themes[s.theme], d = t.days[s.day], n = s.mode === 'category' ? 1 : s.count;
    prompts = [buildPrompt(s, Array.from({ length: n }, (_, i) => i))];
    if (s.mode !== 'category') for (const i of s.details) prompts.push(buildPrompt(s, [i], true));
    $('preview').style.background = `linear-gradient(135deg,${t.colors[0]},${t.colors[1]})`;
    $('preview').innerHTML = `<div><div class="eyebrow">${t.en}</div><h3>${esc(s.headline || d[1])}</h3><p>${esc(s.countdown)}</p><p>${esc(D.displays[s.display][0])} · ${fa(n)} ${s.mode === 'category' ? 'تصویر دسته' : 'مدل'}</p><p>پیش‌نمایش شماتیک چیدمان</p></div><div class="mini-story"><div class="mini-line"></div><div class="mini-items ${n === 1 ? 'single' : ''}">${Array.from({ length: n }, (_, i) => `<span>${s.mode === 'category' ? '✳' : s.tagMode === 'none' ? '◇' : tagOf(s, i)}</span>`).join('')}</div><div class="mini-line"></div></div>`;
    $('outputSummary').textContent = `${fa(prompts.length)} پرامپت مستقل · ${dateLabel(d[0])} · انگلیسی با متن‌های فارسی شما`;
    $('outputList').innerHTML = prompts.map((p, i) => `<article class="prompt-card"><div class="prompt-head"><div><strong>استوری ${fa(i + 1)} · ${esc(p.title)}</strong><small>${esc(p.refs)}</small></div><button class="ghost copy" type="button" data-copy="${i}">کپی پرامپت</button></div><div class="prompt-body"><details ${i === 0 ? 'open' : ''}><summary>نمایش پرامپت</summary><pre class="prompt-text">${esc(p.prompt)}</pre></details>${p.notes ? `<details><summary>متن فارسی برای افزودن در فتوشاپ</summary><div class="note">${esc(p.notes)}</div><button class="ghost copy" type="button" data-notes="${i}">کپی متن فارسی</button></details>` : ''}</div></article>`).join('');
    save();
  }

  function allText() {
    return prompts.map((p, i) =>
      `===== STORY ${i + 1} | ${p.title} =====\n${p.prompt}${p.notes ? '\n\n--- EDITOR NOTES (do not send to image model) ---\n' + p.notes : ''}`
    ).join('\n\n');
  }

  /* ---------- clipboard / files ---------- */

  async function copy(str) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(str);
      } else {
        let t = document.createElement('textarea');
        t.value = str;
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.append(t);
        t.select();
        let ok = document.execCommand('copy');
        t.remove();
        if (!ok) throw Error('copy');
      }
      toast('کپی شد.');
    } catch {
      toast('کپی خودکار ممکن نیست؛ متن را دستی انتخاب کنید یا TXT بگیرید.');
    }
  }

  function download(name, txt, type) {
    let url = URL.createObjectURL(new Blob([txt], { type }));
    let a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- master render ---------- */

  const fields = [...Object.keys(enums).filter((k) => k !== 'theme'), ...strings, 'count', 'storyCount'];

  function renderAll() {
    $('daylightWrap').hidden = state.theme !== 'yalda';
    renderCalendar();
    renderSequence();
    for (const id of fields) if ($(id)) $(id).value = state[id];
    renderChecks('backgrounds', D.backgrounds);
    renderChecks('moods', D.moods);
    renderProducts();
    renderOutput();
  }

  /* ---------- static option lists ---------- */

  function selectOptions() {
    for (const [id, obj] of Object.entries({ category: D.categories, display: D.displays, layout: D.layouts, detailType: D.detailTypes })) $(id).innerHTML = options(obj);
    $('count').innerHTML = Array.from({ length: 5 }, (_, i) => `<option value="${i + 1}">${fa(i + 1)} محصول</option>`).join('');
  }

  /* ---------- events ---------- */

  $('themes').addEventListener('click', (e) => {
    let b = e.target.closest('[data-theme]');
    if (b) setDay(b.dataset.theme, 0);
  });
  $('days').addEventListener('click', (e) => {
    let b = e.target.closest('[data-day]');
    if (b) setDay(state.theme, +b.dataset.day);
  });

  $('today').addEventListener('click', () => {
    let date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    let p = Object.fromEntries(date.map((x) => [x.type, x.value]));
    let iso = `${p.year}-${p.month}-${p.day}`;
    for (const [k, v] of Object.entries(D.themes)) {
      let i = v.days.findIndex((d) => d[0] === iso);
      if (i >= 0) { setDay(k, i); return; }
    }
    toast('امروز خارج از تقویم ۸ دسامبر تا ۴ ژانویه است. روز را دستی انتخاب کنید.');
  });

  for (const id of fields) {
    let el = $(id);
    if (!el) continue;
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
      state[id] = ['count', 'storyCount'].includes(id) ? +el.value : el.value;
      if (['mode', 'count', 'storyCount', 'category'].includes(id)) {
        renderSequence();
        if (id !== 'storyCount') renderProducts();
      }
      renderOutput();
    });
  }

  for (const k of ['backgrounds', 'moods']) $(k).addEventListener('change', () => {
    state[k] = [...$(k).querySelectorAll('input:checked')].map((e) => e.value);
    renderOutput();
  });

  $('detailSelection').addEventListener('change', (e) => {
    if (!e.target.matches('[data-detail]')) return;
    let i = +e.target.dataset.detail;
    let selected = new Set(state.details);
    if (e.target.checked) selected.add(i); else selected.delete(i);
    state.details = [...selected].sort((a, b) => a - b);
    state.storyCount = state.details.length + 1;
    renderSequence();
    renderOutput();
  });

  $('products').addEventListener('input', (e) => {
    let el = e.target;
    if (!el.matches('[data-product]')) return;
    let p = state.mode === 'category' ? state.categoryProduct : state.products[+el.dataset.product];
    p[el.dataset.field] = el.value;
    renderOutput();
  });

  $('addDaylight').addEventListener('click', () => {
    if (state.theme !== 'yalda') return;
    let line = 'مدت روشنایی امروز تهران: ' + fa(D.yaldaDaylight[state.day]);
    if (!state.countdown.includes(line)) {
      state.countdown = [state.countdown, line].filter(Boolean).join(' | ');
      $('countdown').value = state.countdown;
      renderOutput();
    }
  });

  $('resetStyle').addEventListener('click', () => {
    state.display = D.themes[state.theme].days[state.day][2];
    state.backgrounds = [...D.defaults[state.theme]];
    state.moods = ['warm', 'luxury', 'magic', 'cinematic'];
    state.layout = 'auto';
    state.extra = '';
    renderAll();
    toast('طرح پیش‌فرض روز بازگردانده شد.');
  });

  $('copyAll').addEventListener('click', () =>
    copy(prompts.map((p, i) => `===== STORY ${i + 1} =====\n${p.prompt}`).join('\n\n')));

  $('outputList').addEventListener('click', (e) => {
    let b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.copy !== undefined) copy(prompts[+b.dataset.copy].prompt);
    if (b.dataset.notes !== undefined) copy(prompts[+b.dataset.notes].notes);
  });

  $('download').addEventListener('click', () =>
    download(`story-${D.themes[state.theme].days[state.day][0]}.txt`, allText(), 'text/plain;charset=utf-8'));

  $('export').addEventListener('click', () =>
    download('story-studio-settings.json', JSON.stringify({ version: D.version, state }, null, 2), 'application/json'));

  $('import').addEventListener('click', () => $('importFile').click());

  $('importFile').addEventListener('change', async (e) => {
    try {
      let file = e.target.files[0];
      if (!file) return;
      if (file.size > 300000) throw Error('size');
      let obj = JSON.parse(await file.text());
      if (obj.version !== D.version || !obj.state || typeof obj.state !== 'object' || Array.isArray(obj.state)) throw Error('format');
      state = normalize(obj.state);
      renderAll();
      toast('تنظیمات وارد شد.');
    } catch {
      toast('فایل تنظیمات معتبر نیست.');
    } finally {
      e.target.value = '';
    }
  });

  $('reset').addEventListener('click', () => {
    if (confirm('همه تنظیمات و اطلاعات محصولات پاک شوند؟')) {
      state = fresh();
      renderAll();
      toast('تنظیمات بازنشانی شد.');
    }
  });

  /* ---------- init ---------- */

  selectOptions();
  renderAll();
})();
