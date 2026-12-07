// ブラウザ抜きで検証できる純粋なロジックのテスト。
// app.js / progress.js はモジュールではなく1つのグローバルスコープを共有する
// スクリプトなので、ファイルを読んで隔離したコンテキストで評価し、関数を取り出す。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

// pathname はパーセントエンコードされたまま（パスに空白があると開けない）
const root = fileURLToPath(new URL('..', import.meta.url));

// app.js / progress.js は DOM や Supabase に触る関数も含むが、
// ここで呼ぶのは純粋な関数だけなので、最低限のスタブを置いて読み込む。
const sandbox = {
  console,
  localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } },
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    documentElement: {},
    body: { appendChild: () => {} },
    createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {} }),
  },
  window: { addEventListener: () => {}, matchMedia: () => ({ matches: false }) },
  navigator: { userAgent: 'node' },
  location: { protocol: 'http:', hash: '', pathname: '/', search: '' },
  speechSynthesis: { cancel() {}, getVoices: () => [], speak() {} },
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  setTimeout, clearTimeout, setInterval, clearInterval,
  fetch: async () => ({ ok: false }),
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const file of ['app.js', 'progress.js', 'kotora-svg.js', 'mascots.js']) {
  vm.runInContext(readFileSync(root + file, 'utf8'), sandbox, { filename: file });
}

// strictモードのスクリプトでは、トップレベルの const/let はグローバルオブジェクトの
// プロパティにならない（function や var はなる）。定数は式として評価して取り出す。
const get = (name) => vm.runInContext(name, sandbox);

// VM内で作られた配列・オブジェクトは別realmのプロトタイプを持つため
// deepStrictEqual が参照比較で落ちる。構造だけ比べたいのでJSONで往復させる。
const plain = (v) => JSON.parse(JSON.stringify(v));
const eq = (actual, expected, msg) => assert.deepEqual(plain(actual), expected, msg);

const {
  // Word Garden
  srsStageIcon, srsStageKey, isWeakWord, weakVocab, computeGardenCounts,
  // 日記から復習
  splitSentences, buildDiaryQuizPool,
  // 週報
  weekStartOf, previousWeekStart, weekDates, computeWeeklyReport,
  // 単語カードのアイコン
  photoQuery, photoCandidate, photoPatch, needsVocabPhoto, vocabRow, isMissingImageColumn, iconUrl,
} = sandbox;
const DQ_STOPWORDS = get('DQ_STOPWORDS');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ── Word Garden ───────────────────────────────────────────────────────────
test('srsStageIcon が7段階を4つのアイコンに畳む', () => {
  eq([0, 1, 2, 3, 4, 5, 6].map(srsStageIcon),
    ['🌱', '🌱', '🌿', '🌿', '🌷', '🌷', '🌸']);
  eq([0, 1, 2, 3, 4, 5, 6].map(srsStageKey),
    ['seed', 'seed', 'sprout', 'sprout', 'bud', 'bud', 'bloom']);
});

test('srsStageIcon が範囲外の値でも壊れない', () => {
  assert.equal(srsStageIcon(undefined), '🌱');
  assert.equal(srsStageIcon(-5), '🌱');
  assert.equal(srsStageIcon(99), '🌸');
});

test('isWeakWord は wrong>=2 かつ 正答率<60% のときだけ真', () => {
  assert.equal(isWeakWord({ correct: 1, wrong: 2 }), true);   // 33%
  assert.equal(isWeakWord({ correct: 0, wrong: 2 }), true);   // 0%
  assert.equal(isWeakWord({ correct: 1, wrong: 1 }), false);  // wrong が2未満
  assert.equal(isWeakWord({ correct: 0, wrong: 0 }), false);  // 未テスト
  assert.equal(isWeakWord({ correct: 3, wrong: 2 }), false);  // 60%ちょうどは苦手ではない
  assert.equal(isWeakWord({ correct: 4, wrong: 2 }), false);  // 67%
});

test('正解を重ねると苦手から卒業する（列を足さずに成立する）', () => {
  const v = { correct: 1, wrong: 2 };
  assert.equal(isWeakWord(v), true);
  v.correct++; assert.equal(isWeakWord(v), true);   // 2/4 = 50%
  v.correct++; assert.equal(isWeakWord(v), false);  // 3/5 = 60% → 卒業
});

test('computeGardenCounts が段階ごとに数える', () => {
  const g = computeGardenCounts([
    { srs_stage: 0 }, { srs_stage: 1 }, { srs_stage: 2 },
    { srs_stage: 4 }, { srs_stage: 6 }, {},
  ]);
  eq(g, { seed: 3, sprout: 1, bud: 1, bloom: 1 });
  eq(computeGardenCounts([]), { seed: 0, sprout: 0, bud: 0, bloom: 0 });
});

test('weakVocab が苦手だけを返す', () => {
  const list = [{ en: 'a', correct: 0, wrong: 3 }, { en: 'b', correct: 9, wrong: 1 }];
  eq(weakVocab(list).map(v => v.en), ['a']);
});

// ── 日記から復習 ──────────────────────────────────────────────────────────
test('splitSentences が文末で分割する', () => {
  eq(splitSentences('I went to a cafe. It was nice! Did you go?'),
    ['I went to a cafe.', 'It was nice!', 'Did you go?']);
});

test('splitSentences は略語のピリオドで切らない', () => {
  // 誤って切ると意味の通らない断片が出題されてしまう
  eq(splitSentences('I met Mr. Tanaka today.'), ['I met Mr. Tanaka today.']);
  eq(splitSentences('I saw Dr. Smith. She was kind.'),
    ['I saw Dr. Smith.', 'She was kind.']);
  eq(splitSentences('We bought apples, bananas, etc. Then we went home.'),
    ['We bought apples, bananas, etc. Then we went home.']);
});

test('splitSentences が空入力で落ちない', () => {
  eq(splitSentences(''), []);
  eq(splitSentences(null), []);
});

test('buildDiaryQuizPool が短すぎる／長すぎる文を採用しない', () => {
  const pool = buildDiaryQuizPool([
    { id: 1, date: '2026-09-01', jp: '短い', corrected: 'I slept.' },                      // 2語 → 不採用
    { id: 2, date: '2026-09-02', jp: '普通', corrected: 'I went to a cafe with my friend.' }, // 8語 → 採用
  ], []);
  assert.ok(pool.length > 0, '採用された問題が無い');
  assert.ok(pool.every(q => q.words.length >= 5 && q.words.length <= 12));
  assert.ok(pool.every(q => q.entry.id === 2));
});

test('穴埋めの空所に機能語を選ばない', () => {
  const entries = [{ id: 1, date: '2026-09-02', jp: '', corrected: 'I went to a cafe with my friend.' }];
  for (let i = 0; i < 30; i++) {
    buildDiaryQuizPool(entries, []).filter(q => q.kind === 'cloze').forEach(q => {
      assert.ok(!DQ_STOPWORDS.has(q.answer.toLowerCase()),
        `機能語 "${q.answer}" が空所に選ばれた`);
      assert.ok(q.answer.length >= 3);
    });
  }
});

test('単語帳にある語が優先して空所になる', () => {
  const entries = [{ id: 1, date: '2026-09-02', jp: '', corrected: 'I went to a cafe with my friend.' }];
  const vocab = [{ id: 9, en: 'cafe', jp: 'カフェ', next_review_at: '2000-01-01T00:00:00Z' }];
  // 期限切れの単語帳語があれば必ずそれが選ばれる（優先度0）
  for (let i = 0; i < 20; i++) {
    buildDiaryQuizPool(entries, vocab).filter(q => q.kind === 'cloze').forEach(q => {
      assert.equal(q.answer.toLowerCase(), 'cafe');
      assert.equal(q.vocab?.id, 9);
    });
  }
});

test('buildDiaryQuizPool が空入力で落ちない', () => {
  eq(buildDiaryQuizPool([], []), []);
  eq(buildDiaryQuizPool(null, null), []);
});

// ── 週報の週境界 ──────────────────────────────────────────────────────────
test('weekStartOf が月曜を返す', () => {
  // 2026-09-21 は月曜
  assert.equal(weekStartOf('2026-09-21'), '2026-09-21'); // 月曜自身
  assert.equal(weekStartOf('2026-09-22'), '2026-09-21'); // 火曜
  assert.equal(weekStartOf('2026-09-27'), '2026-09-21'); // 日曜 → 同じ週
  assert.equal(weekStartOf('2026-09-28'), '2026-09-28'); // 次の月曜
});

test('日曜に週が閉じる（日曜は前の月曜の週）', () => {
  assert.equal(weekStartOf('2026-09-20'), '2026-09-14'); // 日曜
  assert.equal(weekDates('2026-09-14')[6], '2026-09-20');
});

test('previousWeekStart が1週間前の月曜を返す', () => {
  assert.equal(previousWeekStart('2026-09-21'), '2026-09-14');
  assert.equal(previousWeekStart('2026-09-27'), '2026-09-14');
});

test('週が月をまたいでも正しい', () => {
  // 2026-10-01 は木曜 → その週の月曜は 09-28
  assert.equal(weekStartOf('2026-10-01'), '2026-09-28');
  eq(weekDates('2026-09-28'),
    ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']);
});

test('年をまたいでも正しい', () => {
  // 2027-01-01 は金曜 → その週の月曜は 2026-12-28
  assert.equal(weekStartOf('2027-01-01'), '2026-12-28');
});

// ── 週報の集計 ────────────────────────────────────────────────────────────
const WEEK = '2026-09-14'; // 月曜、週末は 09-20
const sampleEntries = [
  { date: '2026-09-14', jp: '月曜', corrected: 'I started a new book today.', pronunciation_first_attempt: { score: 72 } },
  { date: '2026-09-15', jp: '火曜', corrected: 'I went to the gym after work and felt great.', pronunciation_first_attempt: { score: 91 } },
  { date: '2026-09-16', jp: '水曜', corrected: 'Short one.' },
  { date: '2026-09-21', jp: '週外', corrected: 'This belongs to the next week.', pronunciation_first_attempt: { score: 99 } },
];

test('集計が対象週の日記だけを見る', () => {
  const r = computeWeeklyReport(WEEK, { entries: sampleEntries, vocab: [] });
  assert.equal(r.entryCount, 3);
  assert.equal(r.daysWritten, 3);
  assert.equal(r.weekStart, '2026-09-14');
  assert.equal(r.weekEnd, '2026-09-20');
});

test('発音ベストは対象週の最高点（週外の99点を拾わない）', () => {
  const r = computeWeeklyReport(WEEK, { entries: sampleEntries, vocab: [] });
  assert.equal(r.bestPronunciation, 91);
});

test('発音スコアが1件も無ければ null', () => {
  const r = computeWeeklyReport(WEEK, {
    entries: [{ date: '2026-09-15', corrected: 'No score here at all.' }], vocab: [],
  });
  assert.equal(r.bestPronunciation, null);
});

test('新しい単語は作成日時が週内のものだけ数える', () => {
  const vocab = [
    { created_at: '2026-09-14T00:30:00Z' },  // 週内
    { created_at: '2026-09-20T23:30:00Z' },  // 週内（日曜の終わり）
    { created_at: '2026-09-13T23:00:00Z' },  // 週の前
    { created_at: '2026-09-21T01:00:00Z' },  // 週の後
  ];
  assert.equal(computeWeeklyReport(WEEK, { entries: [], vocab }).newWords, 2);
});

test('ハイライトは週内の最も長い文', () => {
  const r = computeWeeklyReport(WEEK, { entries: sampleEntries, vocab: [] });
  assert.equal(r.highlight.sentence, 'I went to the gym after work and felt great.');
  assert.equal(r.highlight.date, '2026-09-15');
});

test('連続して書けた日数を数える', () => {
  const r = computeWeeklyReport(WEEK, { entries: sampleEntries, vocab: [] });
  assert.equal(r.bestRun, 3); // 14,15,16 の3日連続
});

test('応援メッセージが日数で出し分けられる', () => {
  const mk = dates => dates.map(d => ({ date: d, corrected: 'A sentence for the day.' }));
  assert.equal(computeWeeklyReport(WEEK, { entries: mk(['2026-09-14','2026-09-15','2026-09-16','2026-09-17','2026-09-18']) }).tone, 'great');
  assert.equal(computeWeeklyReport(WEEK, { entries: mk(['2026-09-14','2026-09-15']) }).tone, 'good');
  assert.equal(computeWeeklyReport(WEEK, { entries: mk(['2026-09-14']) }).tone, 'comeback');
});

test('データが無い週でも落ちない', () => {
  const r = computeWeeklyReport(WEEK, {});
  assert.equal(r.entryCount, 0);
  assert.equal(r.daysWritten, 0);
  assert.equal(r.newWords, 0);
  assert.equal(r.bestPronunciation, null);
  assert.equal(r.highlight, null);
  assert.equal(r.bestRun, 0);
  assert.equal(r.tone, 'comeback');
});

// ── 独り言モードの進捗への反映 ────────────────────────────────────────────
const { computeXp, computeBadges, soloTotalMinutes } = sandbox;

const baseStats = (soloMeta = []) => ({
  entriesMeta: [], vocabSummary: { count: 0, correctTotal: 0, wrongTotal: 0 },
  longestStreak: 0, soloMeta,
});
const soloRow = (min, date = '2026-09-20') => ({ date, spoken_seconds: min * 60, word_count: min * 80 });

test('soloTotalMinutes が合計分数を出す', () => {
  assert.equal(soloTotalMinutes([soloRow(5), soloRow(30)]), 35);
  assert.equal(soloTotalMinutes([]), 0);
  assert.equal(soloTotalMinutes(null), 0);
});

test('発話1分あたり2XPが加算される', () => {
  assert.equal(computeXp(baseStats([soloRow(5)])), 10);
  assert.equal(computeXp(baseStats([soloRow(30)])), 60);
  assert.equal(computeXp(baseStats([soloRow(60)])), 120);
  assert.equal(computeXp(baseStats([soloRow(5), soloRow(10)])), 30);
});

test('セッションが無いときXPは従来どおり', () => {
  assert.equal(computeXp(baseStats([])), 0);
  // soloMeta が未定義でも落ちない（古いデータや読み込み失敗時）
  const s = baseStats(); delete s.soloMeta;
  assert.equal(computeXp(s), 0);
});

test('独り言のバッジが閾値で点く', () => {
  const on = (stats, id) => computeBadges(stats).find(b => b.id === id).done;

  assert.equal(on(baseStats([]), 'solo-first'), false);
  assert.equal(on(baseStats([soloRow(1)]), 'solo-first'), true);

  // 29分では点かない
  assert.equal(on(baseStats([soloRow(29)]), 'solo-30min'), false);
  assert.equal(on(baseStats([soloRow(30)]), 'solo-30min'), true);
  // 短いセッションを積み上げても「1回で30分」にはならない
  assert.equal(on(baseStats([soloRow(20), soloRow(20)]), 'solo-30min'), false);

  // 累計5時間
  const many = n => Array.from({ length: n }, () => soloRow(30));
  assert.equal(on(baseStats(many(9)), 'solo-total-300'), false);   // 270分
  assert.equal(on(baseStats(many(10)), 'solo-total-300'), true);   // 300分
});

// ── 単語カードの写真 ──────────────────────────────────────────────────────

test('検索語は英単語だけを通す（Workerを検索プロキシにしない）', () => {
  assert.equal(photoQuery('Grateful'), 'grateful');
  assert.equal(photoQuery('  commute  '), 'commute');
  assert.equal(photoQuery("don't give up"), "don't give up");
  assert.equal(photoQuery('感謝'), '');
  assert.equal(photoQuery('https://evil.example/x'), '');
  assert.equal(photoQuery('a'.repeat(41)), '');
  assert.equal(photoQuery(''), '');
  assert.equal(photoQuery(null), '');
});

// Workerが返す1候補の形
const RAW = {
  icon: 'ph:coffee', set: 'Phosphor', license: 'MIT',
  page: 'https://github.com/phosphor-icons/core', source: 'iconify',
};

test('アイコンのURLを組み立てる（色と高さを入れる）', () => {
  assert.equal(iconUrl('ph:coffee', 64),
    'https://api.iconify.design/ph/coffee.svg?color=%23DB3A00&height=64');
  assert.equal(iconUrl('material-symbols-light:commute-outline', 220),
    'https://api.iconify.design/material-symbols-light/commute-outline.svg?color=%23DB3A00&height=220');
});

test('アイコン名に使えない文字が入っていたら空を返す（URLを作らせない）', () => {
  assert.equal(iconUrl('ph:coffee/../../evil', 64), '');
  assert.equal(iconUrl('ph:coffee?x=1', 64), '');
  assert.equal(iconUrl('../etc/passwd', 64), '');
  assert.equal(iconUrl('PH:Coffee', 64), '', '大文字は想定外なので通さない');
  assert.equal(iconUrl('', 64), '');
  assert.equal(iconUrl(null, 64), '');
});

test('候補は表示とライセンス表示に使うものだけ残す', () => {
  const c = photoCandidate({ ...RAW, extra: 'ignored', total: 99 });
  eq(Object.keys(c).sort(), ['icon', 'large', 'license', 'name', 'page', 'small', 'source']);
  assert.equal(c.name, 'Phosphor');
  assert.equal(c.license, 'MIT');
  assert.equal(c.small, 'https://api.iconify.design/ph/coffee.svg?color=%23DB3A00&height=64');
  assert.equal(c.large, 'https://api.iconify.design/ph/coffee.svg?color=%23DB3A00&height=220');
});

test('アイコン名が不正な候補は捨てる', () => {
  assert.equal(photoCandidate({ ...RAW, icon: 'ph:coffee/../evil' }), null);
  assert.equal(photoCandidate({ ...RAW, icon: undefined }), null);
  assert.equal(photoCandidate(null), null);
});

test('知らない出所の候補は捨てる（クレジットの出し先が決まらない）', () => {
  assert.equal(photoCandidate({ ...RAW, source: 'somewhere-else' }), null);
  assert.equal(photoCandidate({ ...RAW, source: undefined }), null);
});

test('候補のpageがhttpsでなければ空にする（リンク先に任意のURLを入れさせない）', () => {
  assert.equal(photoCandidate({ ...RAW, page: 'javascript:alert(1)' }).page, '');
});

test('image_url の3状態: nullだけが自動取得の対象', () => {
  assert.equal(needsVocabPhoto({ image_url: null }), true, 'まだ探していない');
  assert.equal(needsVocabPhoto({}), true, '列がまだ無い行もnull扱い');
  assert.equal(needsVocabPhoto({ image_url: '' }), false, '利用者が外した語を探し直してはいけない');
  assert.equal(needsVocabPhoto({ image_url: 'https://i/x.svg', image_credit: { source: 'iconify' } }), false);
});

test('写真時代に保存された行は作り直す（見た目が混ざらないように）', () => {
  assert.equal(needsVocabPhoto({ image_url: 'https://images.unsplash.com/1', image_credit: { source: 'unsplash' } }),
    true, '提供元を変えたら古い行は入れ替える');
  assert.equal(needsVocabPhoto({ image_url: '', image_credit: { source: 'unsplash' } }),
    false, '外した語は提供元が変わっても探し直さない');
});

test('アイコンのパッチは2つの列だけを書く', () => {
  const c = photoCandidate(RAW);
  const patch = photoPatch(c);
  eq(Object.keys(patch).sort(), ['image_credit', 'image_url']);
  assert.equal(patch.image_url, c.small);
  eq(patch.image_credit, {
    name: 'Phosphor', page: RAW.page, large: c.large,
    source: 'iconify', icon: 'ph:coffee', license: 'MIT',
  });
});

test('単語の挿入は画像の列を一切送らない（保存が画像に依存しない）', () => {
  const row = vocabRow({ en: 'grateful', jp: '感謝している', note: '' }, { includeDefaults: true });
  assert.equal('image_url' in row, false);
  assert.equal('image_credit' in row, false);
});

test('列が無いエラーは image_url / image_credit の両方で拾う', () => {
  const e = col => ({ code: 'PGRST204', message: `Could not find the '${col}' column of 'vocab' in the schema cache` });
  assert.equal(isMissingImageColumn(e('image_url')), true);
  assert.equal(isMissingImageColumn(e('image_credit')), true);
  assert.equal(isMissingImageColumn(e('srs_stage')), false, '無関係な列の欠落を握り潰さない');
  assert.equal(isMissingImageColumn({ code: '23505', message: 'duplicate key' }), false);
  assert.equal(isMissingImageColumn(null), false);
});

// ── 仲間たち（マスコット） ────────────────────────────────────────────────
// 表情・首輪・成長段階は style.css が kt-* クラスを display で切り替えて出す。
// つまりSVGにそのクラスが無いと、エラーも出ないまま「笑わないキャラ」が生まれる。
// 新しい子を足したときに静かに壊れないよう、契約を機械的に確かめる。
const MOOD_CRITICAL = [
  'kt-eyes-open', 'kt-eyes-happy', 'kt-eyes-sad', 'kt-eyes-star',
  'kt-eye', 'kt-pupil',
  'kt-mouth-smile', 'kt-mouth-open', 'kt-mouth-frown',
  'kt-brow-l', 'kt-brow-r', 'kt-cheek-l', 'kt-cheek-r',
  'kt-head', 'kt-ear-l', 'kt-ear-r', 'kt-tail', 'kt-body',
  'kt-collar', 'kt-collar-charm',
];

// MASCOTS / MASCOT_ORDER は const なのでグローバルに乗らない（冒頭の注記のとおり）
// mascots.js は LS（app.js のlocalStorageラッパー）を参照する
const MASCOT_ORDER = get('MASCOT_ORDER');
const MASCOTS = get('MASCOTS');
const { mascotUnlocked, mascotSvgFor } = sandbox;

for (const key of MASCOT_ORDER) {
  test(`${key}: 表情に必要なクラスが全部ある`, () => {
    const svg = mascotSvgFor(key);
    const missing = MOOD_CRITICAL.filter(c => !svg.includes(`class="${c}"`) && !svg.includes(`${c}"`) && !svg.includes(`${c} `));
    assert.deepEqual(missing, [], `${key} に足りない: ${missing.join(', ')}`);
  });

  test(`${key}: 既定で出ている表情は1種類だけ`, () => {
    const svg = mascotSvgFor(key);
    // happy/sad/star と open口/frown口 は display="none" で隠れていること。
    // 隠し忘れると目が二重に描かれる。
    for (const c of ['kt-eyes-happy', 'kt-eyes-sad', 'kt-eyes-star', 'kt-mouth-open', 'kt-mouth-frown', 'kt-brow-l', 'kt-brow-r']) {
      const at = svg.indexOf(c);
      assert.ok(at > -1, `${c} が無い`);
      const tagEnd = svg.indexOf('>', at);
      assert.ok(svg.slice(at, tagEnd).includes('display="none"'), `${key}: ${c} が既定で表示されている`);
    }
  });

  test(`${key}: 同じ viewBox で描かれている`, () => {
    assert.ok(mascotSvgFor(key).includes('viewBox="0 0 320 480"'));
  });
}

test('解放はレベルで決まる', () => {
  assert.equal(mascotUnlocked('neko', 1), true, 'ネコは最初から');
  assert.equal(mascotUnlocked('akita', 4), false);
  assert.equal(mascotUnlocked('akita', 5), true);
  assert.equal(mascotUnlocked('kuma', 8), false);
  assert.equal(mascotUnlocked('kuma', 9), true);
  assert.equal(mascotUnlocked('nobody', 99), false, '知らないキーは解放しない');
});

test('前のキー名で保存されていても読み替える', () => {
  const { currentMascotKey, setMascotKey } = sandbox;
  // 名前を変える前に選んでいた人の相棒が黙って既定に戻らないこと。
  // LS は const なので get() で取る（setMascotKey は旧キーを弾くため直接書く）
  const LS = get('LS');
  LS.set('mascot', 'moko');
  assert.equal(currentMascotKey(9), 'kuma');
  LS.set('mascot', 'hachi');
  assert.equal(currentMascotKey(5), 'akita');
  setMascotKey('neko');
});

test('解放されていない相棒を保存してあっても既定に戻す', () => {
  const { currentMascotKey, setMascotKey } = sandbox;
  setMascotKey('kuma');
  assert.equal(currentMascotKey(9), 'kuma', '解放済みなら選べる');
  assert.equal(currentMascotKey(3), 'neko', 'レベルが下がる環境でも破綻しない');
  setMascotKey('neko');
});

// ── 採用イラストへの差し替え ──────────────────────────────────────────────
test('素材の有無で描き方が切り替わる', () => {
  const { mascotBodyHtml } = sandbox;
  for (const key of MASCOT_ORDER) {
    const html = mascotBodyHtml(key, 'idle');
    if (MASCOTS[key].art) {
      assert.ok(html.includes(`character/${key}/`), `${key}: 素材があるのに画像で描いていない`);
    } else {
      assert.ok(html.includes('<svg'), `${key}: 素材が無いのにSVGで描いていない`);
    }
  }
});

test('素材が未設置のキャラはSVGに落ちる', () => {
  const { mascotBodyHtml } = sandbox;
  const was = MASCOTS.neko.art;
  MASCOTS.neko.art = false;
  assert.ok(mascotBodyHtml('neko', 'idle').includes('<svg'));
  MASCOTS.neko.art = was;
});

test('素材があるときは表情の画像で描く', () => {
  const { mascotBodyHtml } = sandbox;
  const was = MASCOTS.neko.art;
  MASCOTS.neko.art = true;
  const html = mascotBodyHtml('neko', 'delighted');
  assert.ok(html.includes('character/neko/sparkle.webp'), html.slice(0, 120));
  assert.ok(html.includes('data-motion="jump"'), '喜びはジャンプで表す');
  assert.ok(html.includes('onerror='), '読み込み失敗の逃げ道が無い');
  MASCOTS.neko.art = was;
});

test('idle はまばたき用の画像も指している', () => {
  const { mascotBodyHtml } = sandbox;
  const was = MASCOTS.neko.art;
  MASCOTS.neko.art = true;
  assert.ok(mascotBodyHtml('neko', 'idle').includes('data-blink="character/neko/blink.webp"'));
  MASCOTS.neko.art = was;
});

test('既存のmood8種すべてに表情と動きが割り当ててある', () => {
  const MOODS = get('MASCOT_MOODS');
  const FACES = get('MASCOT_FACES_ART');
  // CSSが使っている8種。割り当てが無いとidleに落ちて無反応になる
  for (const mood of ['idle', 'excited', 'delighted', 'happy', 'sad', 'angry', 'levelup', 'badge']) {
    assert.ok(MOODS[mood], `${mood} の割り当てが無い`);
    assert.ok(FACES.includes(MOODS[mood].face),
      `${mood} が未定義の表情 ${MOODS[mood].face} を指している`);
  }
});

test('要望された8アニメーションがすべて表現できる', () => {
  const MOODS = get('MASCOT_MOODS');
  // idle / happy / correct / incorrect / thinking / wave / celebrate / sleeping
  const wanted = ['idle', 'happy', 'delighted', 'sad', 'thinking', 'wave', 'levelup', 'sleeping'];
  for (const m of wanted) assert.ok(MOODS[m], `${m} が割り当てられていない`);
});

test('知らないキーを渡されても既定の絵を返す', () => {
  assert.ok(mascotSvgFor('nobody').includes('viewBox'));
});

test('解放レベルは既存の節目とぶつからない', () => {
  // Lv4 シルバー/young、Lv7 ゴールド、Lv8 adult、Lv10 ダイヤ
  const taken = new Set([4, 7, 8, 10]);
  for (const key of MASCOT_ORDER) {
    const lv = MASCOTS[key].unlock;
    if (lv === 1) continue;
    assert.ok(!taken.has(lv), `${key} の解放Lv${lv}が既存のご褒美と重なっている`);
  }
});

// ── AIの単語検索とフィードバックの語 ──────────────────────────────────────

test('メモは注意・例文・訳の順に並ぶ', () => {
  const composeWordNote = get('composeWordNote');
  assert.equal(
    composeWordNote({ note: 'casual', example_en: 'I got it.', example_jp: 'できた。' }),
    'casual\nI got it.\nできた。');
});

test('空の項目は行として残さない', () => {
  const composeWordNote = get('composeWordNote');
  // Worker の normalizeSchema が全プロパティを required にするため、
  // AIは空文字を返してくる。空行だけのメモを作らせない。
  assert.equal(composeWordNote({ note: '', example_en: 'I got it.', example_jp: '' }), 'I got it.');
  assert.equal(composeWordNote({}), '');
  assert.equal(composeWordNote({ note: '  ', example_en: '  ' }), '');
});

test('単語検索のスキーマが言い換えと例文を要求する', () => {
  const props = get('VOCAB_LOOKUP_SCHEMA').properties;
  for (const key of ['translation', 'alternatives', 'example_en', 'example_jp', 'note']) {
    assert.ok(props[key], `${key} が無い`);
  }
  assert.equal(props.alternatives.type, 'array');
});

test('フィードバックの new_vocab は訳と例文を必須にする', () => {
  const item = get('DETAILED_FEEDBACK_SCHEMA').properties.new_vocab.items;
  eq(item.required, ['en', 'jp', 'example_en', 'example_jp']);
});

test('new_vocab は corrections の中に入れない', () => {
  // corrections に入れると、Worker が全プロパティを required にする都合で
  // 文法・表現の添削にも例文が必須になり、無駄な出力が増える。
  const correction = get('DETAILED_FEEDBACK_SCHEMA')
    .properties.categories.items.properties.corrections.items.properties;
  assert.ok(!correction.example_en, 'corrections に例文が混ざっている');
});

test('添削プロンプトが「自分では使えていなかった語」に絞る', () => {
  const p = get('buildDetailedFeedbackPrompt')('日本語', 'en1', [], 'en2', []);
  assert.ok(/new_vocab/.test(p));
  assert.ok(/did NOT manage to use/.test(p), '条件の指示が入っていない');
});

test('単語検索のプロンプトが候補を無理に埋めさせない', () => {
  const p = get('buildVocabLookupPrompt')('コツ', 'jp2en', '日記の文');
  assert.ok(/0-3 OTHER ways/.test(p));
  assert.ok(/rather than padding/.test(p), '埋め合わせを禁じていない');
  assert.ok(/日記の文/.test(p), '文脈が渡っていない');
});

// ── 実行 ──────────────────────────────────────────────────────────────────
let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
if (failed) { console.error(`\n${failed} 件失敗`); process.exit(1); }
console.log(`\nユニット: ${tests.length} 件すべて通過`);
