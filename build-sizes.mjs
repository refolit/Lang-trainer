// ============================================================================
//  Генератор файла «размеры шрифтов.md».
//  Запуск:  node build-sizes.mjs
//  Что делает: читает index.html (CSS и JS-константы размеров) и пересобирает
//  таблицу размеров на всех экранах. Значения не дублируются вручную — они
//  ВСЕГДА вычисляются из актуального index.html, поэтому таблица не устаревает.
//  Запускать после любой правки размеров, до коммита.
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const BASE = fileURLToPath(new URL('.', import.meta.url));
const idxPath = `${BASE}index.html`;
const outPath = `${BASE}размеры шрифтов.md`;

const idx = readFileSync(idxPath, 'utf8');
const APP_VERSION = (idx.match(/const APP_VERSION='([^']+)'/) || [])[1] || '?';

// ---------------------------------------------------------------- разбор CSS
// Простой обход по скобкам: собираем правила вместе с условием вложенного @media,
// чтобы отличать базовый размер (телефон) от десктопного и узкого.
function parseRules(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');          // комментарии не мешают
  const out = [];
  const stack = [];
  let buf = '';
  for (const ch of src) {
    if (ch === '{') {
      const head = buf.trim();
      buf = '';
      const media = stack.filter(s => s.media).map(s => s.media).join(' ');
      stack.push(head.startsWith('@') ? { media: head } : { sel: head, media });
    } else if (ch === '}') {
      const top = stack.pop();
      if (top && top.sel) out.push({ sel: top.sel, media: top.media || '', body: buf });
      buf = '';
    } else buf += ch;
  }
  return out;
}

const styleSrc = (idx.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
const RULES = parseRules(styleSrc);

// font-size у селектора в нужном контексте: base — вне @media, desktop — ≥1024px,
// narrow — ≤420px. Если правила с таким селектором нет в нужном контексте — базовое.
function cssSize(sel, ctx = 'base') {
  const mediaWant = { base: '', desktop: 'min-width:1024px', narrow: 'max-width:420px' }[ctx];
  const norm = s => s.split(',').map(x => x.replace(/\s+/g, ' ').trim());
  const wanted = norm(sel);
  const hitAll = RULES.filter(r => norm(r.sel).some(x => wanted.includes(x)));
  const exact = hitAll.find(r => (mediaWant ? r.media.includes(mediaWant) : r.media === ''));
  const r = exact || hitAll.find(x => x.media === '') || hitAll[0];
  if (!r) return '—';
  const m = r.body.match(/(?:^|[;{\s])font-size\s*:\s*([^;}]+)/);
  if (m) return m[1].trim();
  // сокращённая запись font: 18px/1.9 — берём размер перед косой чертой
  const f = r.body.match(/(?:^|[;{\s])font\s*:\s*([^;}]+)/);
  if (f) {
    const size = f[1].trim().match(/([\d.]+(?:px|rem|em|%))/);
    if (size) return size[1];
  }
  return '—';
}

// ------------------------------------------------- размеры из JS (вычислением)
// Берём НАСТОЯЩИЙ код из index.html и считаем им — так таблица не расходится
// с приложением. Стабы минимальные: нужны только settings, activeLang, innerWidth.
const jsStart = idx.indexOf('const STUDY_HZ_MOBILE');
const jsEnd = idx.indexOf('function examRoleStyle');
const jsSrc = idx.slice(jsStart, jsEnd);
const ctx = vm.createContext({ innerWidth: 1440, settings: {}, activeLang: 'zh', console });
vm.runInContext(`${jsSrc}; this.studyFonts=studyFonts; this.examRoleSize=examRoleSize;`, ctx);

const study = (lang, w, chars, rf = false) => {
  ctx.activeLang = lang; ctx.innerWidth = w; ctx.settings = {};
  const r = ctx.studyFonts(chars, null, rf);
  return { hz: Math.round(r.hz), py: Math.round(r.py), tr: Math.round(r.tr) };
};
const role = (name, w) => { ctx.innerWidth = w; return Math.round(ctx.examRoleSize(name)); };

// --------------------------------------------------------------- сам markdown
const now = new Date();
const stamp = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;

const L = [];
const p = s => L.push(s);

p('# Размеры шрифтов');
p('');
p(`Версия приложения: **${APP_VERSION}**. Файл сгенерирован автоматически ${stamp} из \`index.html\`.`);
p('');
p('> **Этот файл не редактируется вручную.** После любой правки размеров запустите');
p('> `node build-sizes.mjs` — таблица пересоберётся из актуального кода и не разойдётся с приложением.');
p('');
p('---');
p('');

// --- 1. Изучение
p('## 1. Изучение (Учить)');
p('');
p('Китайский — единый размер на всех устройствах, сжимается только иероглиф. Английский — отдельные базы для телефона и десктопа (≥1024px).');
p('');
p('| Элемент | Кит. телефон | Кит. десктоп | Англ. телефон | Англ. десктоп |');
p('|---|---|---|---|---|');
const s = (lang, w, n, rf) => study(lang, w, n, rf);
const cell = o => `${o.hz} / ${o.py} / ${o.tr}`;
p(`| Слово, 1–4 знака (иероглиф / пиньинь / перевод) | ${cell(s('zh', 375, 1))} | ${cell(s('zh', 1440, 1))} | ${cell(s('en', 375, 1))} | ${cell(s('en', 1440, 1))} |`);
p(`| Слово, 5 знаков | ${cell(s('zh', 375, 5))} | ${cell(s('zh', 1440, 5))} | ${cell(s('en', 375, 5))} | ${cell(s('en', 1440, 5))} |`);
p(`| Слово, 10+ знаков | ${cell(s('zh', 375, 10))} | ${cell(s('zh', 1440, 10))} | ${cell(s('en', 375, 10))} | ${cell(s('en', 1440, 10))} |`);
p(`| Русский → Кит. (центр / пиньинь / внизу) | ${cell(s('zh', 375, 1, true))} | ${cell(s('zh', 1440, 1, true))} | ${cell(s('en', 375, 1, true))} | ${cell(s('en', 1440, 1, true))} |`);
p('');
const pyCSS = cssSize('.bigpy'), trCSS = cssSize('.bigtr');
p(`Пока карточка рисуется, размеры подставляет скрипт; до этого действуют значения из CSS: пиньинь \`${pyCSS}\`, перевод \`${trCSS}\`.`);
p('');

// --- 2. Экзамен: вопрос
p('## 2. Экзамен — главный вопрос');
p('');
p('Используется тот же расчёт, что в «Изучении», но умноженный на отдельные ползунки экзамена `examMulH` / `examMulP` / `examMulT` (50–250%, по умолчанию 100%).');
p('');
p('| Слово | Кит. | Англ. телефон | Англ. десктоп |');
p('|---|---|---|---|');
p(`| 1 знак (иероглиф / пиньинь / перевод) | ${cell(s('zh', 1440, 1))} | ${cell(s('en', 375, 1))} | ${cell(s('en', 1440, 1))} |`);
p(`| 5 знаков | ${cell(s('zh', 1440, 5))} | ${cell(s('en', 375, 5))} | ${cell(s('en', 1440, 5))} |`);
p('');

// --- 3. Экзамен: варианты
p('## 3. Экзамен — варианты ответов, подбор пар, тоны, письмо');
p('');
p('Здесь **разницы между языками нет**: `examRoleSize()` не смотрит на активный язык. Значения ниже — база при ползунках 100% (те же ползунки их умножают).');
p('');
p('| Роль | Десктоп | Телефон |');
p('|---|---|---|');
const roles = [
  ['Слово-вариант (`choice-hz`)', 'choice-hz'],
  ['Слово-вариант, фраза (`choice-hz-sent`)', 'choice-hz-sent'],
  ['Перевод-вариант (`choice-tr`)', 'choice-tr'],
  ['Подбор пар: слово (`match-hz`)', 'match-hz'],
  ['Подбор пар: слово, фраза (`match-hz-sent`)', 'match-hz-sent'],
  ['Подбор пар: перевод (`match-tr`)', 'match-tr'],
  ['Пиньинь в тонах (`tone-py`)', 'tone-py'],
  ['Перевод в тонах (`tone-tr`)', 'tone-tr'],
  ['Пиньинь в письме (`write-py`)', 'write-py'],
  ['Перевод в письме (`write-tr`)', 'write-tr'],
];
for (const [label, key] of roles) p(`| ${label} | ${role(key, 1440)} | ${role(key, 375)} |`);
p('');
p('Значения в CSS (действуют до того, как скрипт подставит размеры):');
p('');
p('| Селектор | Телефон | Десктоп |');
p('|---|---|---|');
for (const sel of ['.exam-opt', '.exam-opt.hz', '.exam-opt.hz.sent', '.match-pair', '.match-pair.sent', '.match-pair.match-txt', '.tone-cell .tp', '.tone-tr']) {
  p(`| \`${sel}\` | ${cssSize(sel)} | ${cssSize(sel, 'desktop')} |`);
}
p('');

// --- 4. Чтение
p('## 4. Чтение (только китайский)');
p('');
p('| Режим | Размер |');
p('|---|---|');
p(`| «Крупный», по умолчанию | \`${cssSize('.read-large')}\` |`);
p(`| «Крупный», предложение | \`${cssSize('.read-large.read-sentence')}\` |`);
p(`| «Мелкий» (редактор и подсветка) | \`${cssSize('.read-editor textarea, .read-highlight')}\` |`);
p('');
p('В режиме «Крупный → Предложение» размер подбирается автоматически: база 80 px × ползунок, затем уменьшается, пока предложение не поместится в карточку. Сохранённый множитель при этом не меняется.');
p('');

// --- 5. Письмо
p('## 5. Письмо');
p('');
p('### Китайский');
p('');
p('| Элемент | Размер |');
p('|---|---|');
for (const [label, sel] of [
  ['Слово в карточке печати', '.type-word'],
  ['Слово средней длины', '.type-word.mid'],
  ['Слово-предложение', '.type-word.sent'],
  ['Перевод', '#writeTr.type-tr'],
  ['Пиньинь', '#writePy.type-py'],
  ['Поле ввода', '.type-in'],
  ['Иероглиф над полем', '#writeWord .wch'],
  ['Ячейки Wordle', '.wle-cell'],
  ['Слоты «Собери»', '.wslot'],
  ['Банк букв', '.wbank button, .wletter'],
]) p(`| ${label} | \`${cssSize(sel)}\` |`);
p('');
p('Ячейки Wordle и слоты «Собери» — рамки 44×52 px, между словами пустая ячейка 16 px. Банк букв на узком экране (≤420 px): `'
  + cssSize('.wbank-row .wletter', 'narrow').replace(/font-size\s*/, '') + '`.');
p('');
p('### Английский (кубики)');
p('');
p('| Элемент | Размер |');
p('|---|---|');
for (const [label, sel] of [
  ['Ячейки киноленты', '.cube-film .fslot'],
  ['Ячейки «Одним словом»', '.fanfare-chunk .fslot'],
  ['Перевод сверху', '#writeTr.type-tr'],
  ['Перевод в «Одним словом»', '#writeTr.fanfare-tr'],
  ['Итоговая строка «Одним словом»', '.fanfare-result'],
  ['Банк кубиков', '.wbank button, .wletter'],
]) p(`| ${label} | \`${cssSize(sel)}\` |`);
p('');
p(`На узком экране (≤420 px) банк кубиков уменьшается: \`${cssSize('.wbank-row .wletter', 'narrow')}\`.`);
p('');

// --- 6. Словарь
p('## 6. Словарь');
p('');
p('| Элемент | Размер |');
p('|---|---|');
for (const [label, sel] of [
  ['Китайский иероглиф', '.dc.zh'],
  ['Слово в языках без иероглифов (en/tr/ar)', '.dc.zh.nonzh'],
  ['Пиньинь / транскрипция', '.dc.py'],
  ['Перевод', '.dc.tr'],
]) p(`| ${label} | \`${cssSize(sel)}\` |`);
p('');

// --- 7. Исходные константы
p('## 7. Исходные константы');
p('');
p('Что менять, если нужно поправить размеры. Все константы — в `index.html`, рядом с `studyFonts()`.');
p('');
p('| Константа | Значение |');
p('|---|---|');
for (const key of [
  'STUDY_HZ_MOBILE', 'STUDY_HZ_DESKTOP', 'STUDY_PY_MOBILE', 'STUDY_PY_DESKTOP',
  'STUDY_TR_MOBILE', 'STUDY_TR_DESKTOP', 'STUDY_HZ_EN_DESKTOP', 'STUDY_TR_EN_DESKTOP',
  'STUDY_HZ_RF_MOBILE', 'STUDY_HZ_RF_DESKTOP', 'STUDY_PY_RF_MOBILE', 'STUDY_PY_RF_DESKTOP',
  'STUDY_TR_RF_MOBILE', 'STUDY_TR_RF_DESKTOP', 'STUDY_SENT_RATIO', 'STUDY_SENT_BREAK',
  'STUDY_SENT_MIN', 'STUDY_DECAY', 'STUDY_HZ_ZH', 'STUDY_PY_ZH', 'STUDY_TR_ZH', 'STUDY_HZ_ZH_MIN',
]) {
  const m = jsSrc.match(new RegExp(`\\b${key}\\s*=\\s*([^,;\\n]+)`));
  if (m) p(`| \`${key}\` | \`${m[1].trim()}\` |`);
}
p('');
p('Ползунки, которые умножают базу:');
p('');
p('| Где | Параметр | По умолчанию |');
p('|---|---|---|');
p('| Изучение | `settings.mulH` / `mulP` / `mulT` | 1 |');
p('| Экзамен | `settings.examMulH` / `examMulP` / `examMulT` | 1 |');
p('| Чтение | `settings.readFontSize` | 1 |');
p('');

writeFileSync(outPath, L.join('\n'), 'utf8');
console.log(`готово: размеры шрифтов.md (${L.length} строк, версия ${APP_VERSION})`);
