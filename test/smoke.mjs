// ビルド工程もテストランナーも無いので、実ブラウザでアプリを起動し
// 「コンソールエラーが出ないこと」と主要タブが描画されることだけを見る軽いスモークテスト。
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8931';
const stub = readFileSync(new URL('./supabase-stub.js', import.meta.url), 'utf8');

// CHROMIUM_PATH が指定されていればそれを使う（CIではplaywright同梱版が使われる）
const preinstalled = process.env.CHROMIUM_PATH
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch(preinstalled ? { executablePath: preinstalled } : {});
const page = await browser.newPage();
// テストではService Workerを無効化する。有効だと前回実行時のapp.jsが
// キャッシュから配られ、直したはずの挙動が古いままテストされてしまう。
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'serviceWorker', { get: () => undefined });
});
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));

// 外部ネットワーク（フォント・写真）は遮断し、supabase-js だけスタブに差し替える。
// 本体は vendor/ に同梱しているので、同一オリジンでも差し替え対象にする。
// Worker（写真検索の中継）はテストから応答を差し替えられるようにしておく。
let workerCalls = [];
let photoReply = null;      // null のあいだは失敗させる（写真が取れない環境の再現）
let photoImageRequests = 0; // 写真CDNへ実際に出たリクエスト数
// AIの応答。null のあいだは失敗させる。オブジェクトを入れると、それが
// callAI の戻り値（JSON文字列）として返る。AI経路の分岐をブラウザで試すため。
let aiReply = null;

await page.route('**/*', route => {
  const url = route.request().url();
  if (/supabase-js/.test(url)) {
    return route.fulfill({ contentType: 'application/javascript', body: stub });
  }
  if (/workers\.dev/.test(url)) {
    const body = JSON.parse(route.request().postData() || '{}');
    workerCalls.push(body);
    if (body.prompt) {
      if (!aiReply) return route.abort();
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ text: JSON.stringify(aiReply) }),
      });
    }
    if (!photoReply) return route.abort();
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ photos: photoReply }) });
  }
  if (/api\.iconify\.design/.test(url)) { photoImageRequests++; return route.abort(); }
  if (url.startsWith(BASE)) return route.continue();
  return route.abort();
});

const fail = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fail.push(name);
};

await page.goto(`${BASE}/index.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  const a = document.getElementById('app');
  return a && getComputedStyle(a).display !== 'none';
}, { timeout: 10000 });

check('アプリ本体が表示される', await page.locator('#app').isVisible());
check('ログイン画面は隠れている', !(await page.locator('#setup-screen').isVisible()));

// 日付がローカル暦日であること（UTC変換で前日にならない）
const dateOk = await page.evaluate(() => todayISO() === new Date().toLocaleDateString('sv-SE'));
check('todayISO() がローカル暦日を返す', dateOk);

// 各タブが例外なく描画されること
for (const [tab, sel] of [
  ['home', '#home-missions .home-mission-card'],
  ['diary', '#tab-diary'],
  ['entries', '#tab-entries'],
  ['vocab', '.vocab-row'],
  ['quiz', '#tab-quiz'],
]) {
  await page.evaluate(t => switchTab(t), tab);
  await page.waitForTimeout(300);
  check(`${tab} タブが描画される`, await page.locator(sel).first().isVisible().catch(() => false));
}

// 単語帳のimage_urlが属性に未エスケープで入っていないこと（XSS回帰テスト）
await page.evaluate(() => {
  allVocab[0].image_url = 'x" onerror="window.__xss=1';
  filterAndRenderVocab();
});
await page.waitForTimeout(200);
check('image_url が属性からエスケープされている', !(await page.evaluate(() => window.__xss === 1)));

// テストタブを開き直しても出題が巻き戻らないこと
await page.evaluate(() => switchTab('quiz'));
await page.waitForTimeout(200);
const firstWord = await page.locator('#quiz-word').textContent();
await page.evaluate(() => { switchTab('home'); switchTab('quiz'); });
await page.waitForTimeout(200);
check('テストタブ再訪で出題が巻き戻らない',
  firstWord === await page.locator('#quiz-word').textContent());

// ── アクセシビリティの回帰テスト ────────────────────────────────────────
// ラベルの関連付け
const unlabelled = await page.evaluate(() =>
  [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea, select')]
    .filter(el => !el.labels?.length && !el.getAttribute('aria-label'))
    .map(el => el.outerHTML.slice(0, 90)));
check('ラベルの無い入力欄が無い', unlabelled.length === 0, unlabelled.join(', '));

// モーダル: Escapeで閉じる・開いたらフォーカスが中に入る・閉じたら戻る
await page.evaluate(() => switchTab('home'));
await page.locator('#home-streak').focus();
await page.evaluate(() => openMascotModal());
await page.waitForTimeout(200);
const focusInside = await page.evaluate(() =>
  document.getElementById('mascot-modal').contains(document.activeElement));
check('モーダルを開くとフォーカスが中に移る', focusInside);
check('モーダルに aria-modal が付く',
  await page.getAttribute('#mascot-modal', 'aria-modal') === 'true');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
check('Escapeでモーダルが閉じる', !(await page.locator('#mascot-modal').isVisible()));
check('閉じたら元の要素にフォーカスが戻る',
  await page.evaluate(() => document.activeElement?.id === 'home-streak'));

// シャドーイング未達のマイクボタンはキーボードからも押せないこと
const micGated = await page.evaluate(() => {
  goToDiaryStep(6); resetShadowingGate();
  return document.getElementById('mic-btn').disabled;
});
check('シャドーイング未達のマイクがdisabled', micGated);

// トーストが読み上げ対象になっていること
await page.evaluate(() => showToast('test', 'info'));
await page.waitForTimeout(100);
check('トーストに aria-live がある',
  await page.getAttribute('#toast-container', 'aria-live') === 'polite');

// ── パフォーマンス回帰 ──────────────────────────────────────────────────
// シャドーイングは最大50回。1回ごとに8KBのSVGを組み直していたので、
// SVG要素が作り直されていないこと（data属性の差し替えで済むこと）を見る。
const svgRebuilds = await page.evaluate(() => {
  goToDiaryStep(6);
  resetShadowingGate();
  const slot = document.getElementById('step6-mascot');
  const before = slot.querySelector('svg');
  for (let i = 0; i < 20; i++) registerShadowingRep();
  const after = slot.querySelector('svg');
  return { same: before === after, mood: slot.querySelector('.kotora-wrap')?.dataset.mood };
});
check('シャドーイング中にSVGを作り直さない', svgRebuilds.same);
check('それでもmoodは更新される', svgRebuilds.mood === 'excited' || svgRebuilds.mood === 'delighted',
  `mood=${svgRebuilds.mood}`);

// ── Phase 3: Word Garden（SRS可視化＋苦手特訓） ──────────────────────────
await page.evaluate(() => switchTab('vocab'));
await page.waitForTimeout(400);

check('単語行に成長アイコンが出る',
  await page.locator('.vocab-row .v-stage').first().isVisible().catch(() => false));
check('単語帳ヘッダーにサマリーチップが出る',
  await page.locator('#vocab-garden .stat-chip').first().isVisible().catch(() => false));
check('苦手単語のチップが出る',
  await page.locator('#vocab-garden .chip-weak').isVisible().catch(() => false));

// 成長アイコンを足しても行が縦積みに崩れないこと（テキストセルが同じ行に並ぶ）
const rowIntact = await page.evaluate(() => {
  const row = document.querySelector('.vocab-row');
  if (!row) return false;
  const en = row.querySelector('.v-en'), stage = row.querySelector('.v-stage');
  if (!en || !stage) return false;
  // 同じ行にあれば垂直方向の中心が近い
  return Math.abs(en.getBoundingClientRect().top - stage.getBoundingClientRect().top) < 30;
});
check('成長アイコンを足しても行レイアウトが崩れない', rowIntact);

await page.evaluate(() => switchTab('quiz'));
await page.waitForTimeout(500);
check('苦手トグルが表示される',
  await page.locator('#weak-toggle-wrap').isVisible().catch(() => false));

const weakFiltered = await page.evaluate(async () => {
  toggleWeakOnly();
  await new Promise(r => setTimeout(r, 400));
  // 苦手だけに絞られたら、出題プールは苦手単語のidのみになる
  const ids = [...queue.map(c => c.v.id), ...(currentCard ? [currentCard.v.id] : [])];
  const weakIds = weakVocab(allVocab).map(v => v.id);
  const onlyWeak = ids.length > 0 && ids.every(id => weakIds.includes(id));
  toggleWeakOnly();
  await new Promise(r => setTimeout(r, 400));
  return { onlyWeak, count: ids.length, weakCount: weakIds.length };
});
check('苦手トグルで出題が苦手単語だけに絞られる', weakFiltered.onlyWeak,
  `出題${weakFiltered.count}件 / 苦手${weakFiltered.weakCount}件`);

// 苦手が0件ならトグル自体が消えること
const hiddenWhenNone = await page.evaluate(async () => {
  const backup = allVocab.map(v => ({ ...v }));
  allVocab.forEach(v => { v.wrong = 0; v.correct = 5; });
  renderWeakToggle();
  const hidden = getComputedStyle(document.getElementById('weak-toggle-wrap')).display === 'none';
  allVocab.length = 0; allVocab.push(...backup);
  renderWeakToggle();
  return hidden;
});
check('苦手が0件ならトグルを出さない', hiddenWhenNone);

// ── Phase 3: 日記から復習 ────────────────────────────────────────────────
await page.evaluate(() => switchQuizMode('diary'));
await page.waitForTimeout(600);
check('日記クイズが出題を生成する',
  await page.locator('#diary-quiz-area').isVisible().catch(() => false));
check('出題元の日付が表示される',
  !!(await page.locator('#dq-source').textContent())?.trim());

const dqJudged = await page.evaluate(async () => {
  // 正解を直接入れて判定させる（穴埋め・並べ替えどちらでも）
  if (!dqCard) return { skipped: true };
  const kind = dqCard.kind;
  if (kind === 'cloze') {
    document.getElementById('dq-input').value = dqCard.answer;
  } else {
    // バンクから正しい順に積む
    dqCard.words.forEach(w => {
      const bank = document.getElementById('dq-bank');
      const idx = bank._words.findIndex((bw, i) =>
        bw === w && !bank.querySelector(`[data-bank="${i}"]`).disabled);
      if (idx >= 0) dqPickWord(idx);
    });
  }
  await checkDiaryAnswer();
  await new Promise(r => setTimeout(r, 300));
  const banner = document.getElementById('dq-banner');
  return { kind, ok: banner.className.includes('result-ok'), recall: getComputedStyle(document.getElementById('dq-recall')).display !== 'none' };
});
check('日記クイズが正解を判定する', dqJudged.skipped || dqJudged.ok, `形式=${dqJudged.kind}`);
check('正解すると思い出しカードが出る', dqJudged.skipped || dqJudged.recall);

// ── Phase 3: コトラの週報 ────────────────────────────────────────────────
await page.evaluate(() => switchTab('home'));
await page.waitForTimeout(300);
await page.evaluate(() => openWeeklyReport());
await page.waitForTimeout(500);
check('週報モーダルが開く', await page.locator('#weekly-modal').isVisible().catch(() => false));
check('週報に数字カードが出る',
  await page.locator('#weekly-modal .stat-card-big').first().isVisible().catch(() => false));
check('週報モーダルにフォーカスが移る',
  await page.evaluate(() => document.getElementById('weekly-modal').contains(document.activeElement)));
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
check('週報モーダルがEscapeで閉じる', !(await page.locator('#weekly-modal').isVisible()));

// ── Phase 4: 英語でひとりごと ────────────────────────────────────────────
// SpeechRecognition と Gemini 呼び出しをスタブして、セッション開始→発話→
// 終了→レポート描画までを実ブラウザで通す。
await page.evaluate(() => {
  class FakeSR {
    constructor() { window.__sr = this; this.onresult = this.onerror = this.onend = null; }
    start() { window.__srStarts = (window.__srStarts || 0) + 1; }
    stop() {}
    say(text) {
      const alt = { transcript: text, confidence: 0.9 };
      const r = [alt]; r.isFinal = true; r.length = 1;
      this.onresult({ resultIndex: 0, results: Object.assign([r], { length: 1 }) });
    }
  }
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
  // レポート生成はAIを呼ぶのでスタブに差し替える。
  // 本物は取っておく（あとのテストはWorkerのスタブ越しに本物を通す）。
  window.__realCallAI = window.callAI;
  window.callAI = async () => JSON.stringify({
    summary_jp: 'よく話せていました。',
    stats: { fluency_score: 72, variety_score: 65, accuracy_score: 80, used_vocab: ['café'] },
    good_expressions: [{ text: 'I went to a cafe', why_jp: '過去形が自然です' }],
    corrections: [
      { before: 'I go store', after: 'I went to the store', explanation_jp: '過去形に', category: 'grammar', confidence: 'high' },
      { before: 'a apple', after: 'an apple', explanation_jp: '母音の前はan', category: 'grammar', confidence: 'low' },
    ],
    upgrade_suggestions: [{ you_said: 'very good', native_way: 'really solid' }],
    suggested_vocab: [{ en: 'errand', jp: '用事', note: '' }],
    next_time_focus_jp: '過去形を意識してみよう',
  });
});

await page.evaluate(() => switchTab('solo'));
await page.waitForTimeout(400);
check('独り言の設定画面が出る', await page.locator('#solo-setup-view').isVisible().catch(() => false));
check('時間の選択チップが出る',
  (await page.locator('#solo-duration-chips .solo-chip').count()) === 4);
check('コトラと会話は準備中で無効',
  await page.locator('#solo-mode-talk').isDisabled().catch(() => false));

await page.evaluate(() => soloStartSession());
await page.waitForTimeout(500);
check('セッション画面に切り替わる', await page.locator('#solo-live-view').isVisible().catch(() => false));
check('お題が表示される', !!(await page.locator('#solo-prompt-en').textContent())?.trim());
check('マイク状態チップが「聞いています」',
  (await page.locator('#solo-mic-chip').textContent())?.includes('聞い'));

// 発話を注入してカウンタが動くこと
await page.evaluate(() => {
  window.__sr.say('I went to a cafe this morning and it was really nice');
});
await page.waitForTimeout(400);
check('語数カウンタが増える',
  Number(await page.locator('#solo-words').textContent()) >= 11);
check('字幕に発話が出る',
  (await page.locator('#solo-transcript').textContent())?.includes('cafe'));

// 認識が落ちても自動再開すること
const restarted = await page.evaluate(async () => {
  const before = window.__srStarts;
  window.__sr.onend();
  await new Promise(r => setTimeout(r, 600));
  return { before, after: window.__srStarts, state: soloSession.mic.state };
});
check('認識が切れても自動再開する', restarted.after > restarted.before,
  `${restarted.before}→${restarted.after} state=${restarted.state}`);

// 中断してもlocalStorageに残ること
const draftSaved = await page.evaluate(() => {
  soloSaveDraft();
  const raw = localStorage.getItem('soloDraft');
  return !!(raw && JSON.parse(raw).segments.length);
});
check('途中経過がlocalStorageに保存される', draftSaved);

// タイピング入力
await page.evaluate(() => {
  soloToggleTyping(true);
  document.getElementById('solo-typing-input').value = 'I also typed this sentence here';
  soloCommitTyping();
});
await page.waitForTimeout(300);
check('タイピング入力も蓄積される',
  (await page.evaluate(() => soloSession.mic.transcript())).includes('typed this'));

// 終了してレポートまで。
// 60秒・40語に満たないとAIを呼ばない仕様なので、条件を満たしてから終了させる。
await page.evaluate(async () => {
  window.__sr.say('one two three four five six seven eight nine ten eleven twelve '
    + 'thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty '
    + 'twentyone twentytwo twentythree twentyfour twentyfive twentysix');
  soloSession.startedAt = Date.now() - 90000;  // 90秒話したことにする
  await soloFinishSession();
});
await page.waitForTimeout(1200);
check('レポート画面が出る', await page.locator('#solo-report-view').isVisible().catch(() => false));
check('スコアメーターが出る',
  (await page.locator('#solo-report-body .solo-meter').count()) === 3);
check('聞き間違いの但し書きが出る',
  await page.locator('.solo-disclaimer').isVisible().catch(() => false));
check('confidence:low は折りたたまれる',
  (await page.locator('.solo-maybe').count()) === 1);
check('レポート生成後にドラフトが消える',
  await page.evaluate(() => !localStorage.getItem('soloDraft')));

// 単語帳への一括追加
await page.evaluate(() => soloAddSuggestedVocab());
await page.waitForTimeout(400);
check('推奨単語を単語帳に追加できる',
  await page.evaluate(() => allVocab.some(v => v.en === 'errand')));

// 短すぎるセッションはAIを呼ばない
const shortSession = await page.evaluate(async () => {
  switchTab('solo');
  await new Promise(r => setTimeout(r, 200));
  let called = false;
  const saved = window.callAI;
  window.callAI = async () => { called = true; return '{}'; };
  soloStartSession();
  await new Promise(r => setTimeout(r, 200));
  await soloFinishSession();
  await new Promise(r => setTimeout(r, 300));
  window.callAI = saved;
  return { called, shown: document.querySelector('.solo-too-short') !== null };
});
check('短すぎるセッションはAIを呼ばない', !shortSession.called);
check('短すぎるときは専用の案内を出す', shortSession.shown);

// ── Phase 4 仕上げ: 進捗システムへの反映 ────────────────────────────────
await page.evaluate(() => switchTab('entries'));
await page.waitForTimeout(300);
await page.evaluate(() => switchEntriesView('speaking'));
await page.waitForTimeout(500);
// 先行するテストでセッションを追加しているので、件数は「2件以上」で見る
check('履歴にスピーキング一覧が出る',
  (await page.locator('#entries-speaking .solo-list-card').count()) >= 2);
check('レポートが無いセッションはその旨を出す',
  await page.locator('.solo-list-failed').first().isVisible().catch(() => false));

// 一覧からタップして過去のレポートを開く
await page.locator('#entries-speaking .solo-list-card').first().click();
await page.waitForTimeout(600);
check('一覧から過去のレポートを開ける',
  await page.locator('#solo-report-view').isVisible().catch(() => false));
check('過去レポートの中身が描画される',
  (await page.locator('#solo-report-body .solo-meter').count()) === 3);

// XPに発話分数が乗っていること
const xpParts = await page.evaluate(() => {
  const withSolo = computeProgressStats().xp;
  const saved = soloMeta.slice();
  soloMeta.length = 0;
  const withoutSolo = computeProgressStats().xp;
  soloMeta.push(...saved);
  return { withSolo, withoutSolo, minutes: soloTotalMinutes(saved) };
});
check('XPに発話分数が反映される',
  xpParts.withSolo - xpParts.withoutSolo === xpParts.minutes * 2,
  `差分${xpParts.withSolo - xpParts.withoutSolo} / ${xpParts.minutes}分`);

// カレンダーに2つ目のドット
await page.evaluate(() => { switchTab('entries'); switchEntriesView('calendar'); });
await page.waitForTimeout(500);
check('カレンダーに話した日のドットが出る',
  (await page.locator('.cal-dot-solo').count()) >= 1);
// 話しただけの日は押せそうに見せない
const soloOnlyCursor = await page.evaluate(() => {
  const cell = document.querySelector('.cal-cell.cal-has-solo');
  return cell ? getComputedStyle(cell).cursor : 'none';
});
check('日記が無い日はポインタにしない', soloOnlyCursor !== 'pointer', `cursor=${soloOnlyCursor}`);

// ── 単語カードの写真 ──────────────────────────────────────────────────────
// 写真は飾りなので、取れなくても単語の記録は通らなければならない。
// 以前はイラスト用の列ひとつで、単語の追加と日記の保存の両方が落ちていた。

// 挿入そのものに画像の列が出てこないこと（＝保存が画像に依存しないこと）
const insertNoImage = await page.evaluate(() => {
  const row = vocabRow({ en: 'ordinary', jp: 'ふつう' }, { includeDefaults: true });
  return Object.keys(row);
});
check('単語の挿入に画像の列が含まれない',
  !insertNoImage.includes('image_url') && !insertNoImage.includes('image_credit'),
  insertNoImage.join(','));

// 写真の取得が失敗する環境（photoReply = null のまま）で単語を追加できること
photoReply = null;
const photoFailAdd = await page.evaluate(async () => {
  switchTab('vocab');
  await new Promise(r => setTimeout(r, 200));
  toggleVocabAdd(true);
  document.getElementById('v-en').value = 'resilient';
  document.getElementById('v-jp').value = 'しぶとい';
  document.getElementById('v-note').value = '';
  await addVocab();
  await _vocabPhotoWork;
  return allVocab.some(v => v.en === 'resilient');
});
check('アイコンの取得が失敗しても単語帳から追加できる', photoFailAdd);

const photoFailBatch = await page.evaluate(async () => {
  const batch = await addVocabBatch([{ en: 'persistence', jp: '粘り強さ', note: '' }]);
  await _vocabPhotoWork;
  return batch.length === 1;
});
check('アイコンの取得が失敗しても一括追加が通る（日記の保存経路）', photoFailBatch);

// 写真が無い行は頭文字のタイルを出し、写真CDNへは一切出ない
photoImageRequests = 0;
const fallback = await page.evaluate(async () => {
  allVocab.forEach(v => { v.image_url = null; v.image_credit = null; });
  filterAndRenderVocab();
  await new Promise(r => setTimeout(r, 100));
  const row = document.querySelector('.vocab-row');
  return {
    hasFallback: !!row.querySelector('.v-thumb-fallback'),
    hasImg: !!row.querySelector('img.v-thumb'),
    initial: row.querySelector('.v-thumb-fallback')?.textContent || '',
    en: row.querySelector('.v-en')?.textContent || '',
    label: row.querySelector('.v-thumb-btn')?.getAttribute('aria-label') || '',
  };
});
check('アイコンが無い行は頭文字タイルを出す', fallback.hasFallback && !fallback.hasImg);
check('アイコンが無い行から外部へリクエストを出さない', photoImageRequests === 0,
  `${photoImageRequests} 件`);
check('サムネイルのボタンに単語を含む読み上げ名が付いている',
  fallback.label.includes(fallback.en) && fallback.label.length > fallback.en.length,
  `${fallback.label} / ${fallback.en}`);
check('頭文字タイルに単語の1文字目が出る',
  fallback.initial === fallback.en.slice(0, 1).toUpperCase(),
  `${fallback.initial} / ${fallback.en}`);

// 穴埋めは1回の描画につきWorker呼び出し1回に収まる
workerCalls = [];
const backfillCalls = await page.evaluate(async () => {
  _photoTried.clear();
  allVocab.forEach(v => { v.image_url = null; });
  backfillVocabPhotos();
  await _vocabPhotoWork;
  return true;
});
check('穴埋めは1回の描画でWorker呼び出し1回', backfillCalls && workerCalls.length === 1,
  `${workerCalls.length} 回`);
check('穴埋めのリクエストは action:photo と語の配列を送る',
  workerCalls[0]?.action === 'photo' && Array.isArray(workerCalls[0]?.words)
  && workerCalls[0].words.length <= 20,
  JSON.stringify(workerCalls[0] || {}).slice(0, 120));

// 写真が取れたら image_url と image_credit が保存される。
// セット名とリンクには、外部由来の危険な値を混ぜて渡す。
photoReply = {
  grateful: [
    { icon: 'ph:hands-praying', set: 'Phosphor "quoted"', license: 'MIT',
      page: 'https://github.com/phosphor-icons/core', source: 'iconify' },
    { icon: 'tabler:heart-handshake', set: 'Tabler Icons', license: 'MIT',
      page: 'javascript:alert(1)', source: 'iconify' },
  ],
};
const ICON1 = 'https://api.iconify.design/ph/hands-praying.svg?color=%23DB3A00&height=64';
const ICON2 = 'https://api.iconify.design/tabler/heart-handshake.svg?color=%23DB3A00&height=64';
const saved = await page.evaluate(async () => {
  _photoTried.clear();
  window.__stubClearPatches();
  const target = allVocab.find(v => v.en === 'grateful');
  target.image_url = null;
  target.image_credit = null;
  await queueVocabPhotos([{ id: target.id, en: 'grateful' }]);
  const row = allVocab.find(v => v.en === 'grateful');
  return { url: row.image_url, credit: row.image_credit, patches: window.__stubPatches().length };
});
check('アイコンが取れたら image_url が保存される', saved.url === ICON1, String(saved.url));
check('アイコンセットとライセンスも保存される',
  saved.credit && saved.credit.name === 'Phosphor "quoted"' && saved.credit.license === 'MIT'
  && saved.credit.icon === 'ph:hands-praying' && saved.credit.source === 'iconify',
  JSON.stringify(saved.credit));

// アイコンモーダル: セット名・ライセンス・Iconifyへのリンクが出る
const modal = await page.evaluate(async () => {
  const target = allVocab.find(v => v.en === 'grateful');
  await openVocabPhoto(target.id);
  const creditEl = document.getElementById('vocab-photo-credit');
  const link = creditEl.querySelector('a');
  return {
    visible: getComputedStyle(document.getElementById('vocab-photo-modal')).display !== 'none',
    word: document.getElementById('vocab-photo-word').textContent,
    creditText: creditEl.textContent,
    linkHref: link ? link.getAttribute('href') : '',
    linkRel: link ? link.getAttribute('rel') : '',
    hasSourceLink: [...creditEl.querySelectorAll('a')].some(a => a.href.includes('iconify.design')),
    nextEnabled: !document.getElementById('vocab-photo-next').disabled,
    imgSrc: document.querySelector('.vocab-photo-img')?.getAttribute('src') || '',
    xss: window.__xss === 1,
  };
});
check('アイコンモーダルが開く', modal.visible && modal.word === 'grateful');
check('アイコンセット名が表示される', modal.creditText.includes('Phosphor "quoted"'), modal.creditText);
check('ライセンスが表示される', modal.creditText.includes('MIT'), modal.creditText);
check('セット名を属性に入れてもXSSにならない', !modal.xss);
check('Iconifyへのリンクがある', modal.hasSourceLink);
check('外部リンクに rel=noopener noreferrer が付く', /noopener/.test(modal.linkRel) && /noreferrer/.test(modal.linkRel), modal.linkRel);
check('モーダルは大きい方のアイコンを使う',
  modal.imgSrc === 'https://api.iconify.design/ph/hands-praying.svg?color=%23DB3A00&height=220',
  modal.imgSrc);
check('別のアイコンにするボタンが押せる', modal.nextEnabled);

// 「別のアイコンにする」で次の候補に進む。javascript: のリンクは空に落とされている。
const cycled = await page.evaluate(async () => {
  await cycleVocabPhoto();
  const row = allVocab.find(v => v.en === 'grateful');
  const link = document.getElementById('vocab-photo-credit').querySelector('a');
  return { url: row.image_url, href: link ? link.getAttribute('href') : '' };
});
check('別のアイコンにすると次の候補が保存される', cycled.url === ICON2, String(cycled.url));
check('候補のjavascript:リンクはIconifyのトップに落とされる',
  cycled.href === 'https://iconify.design/', cycled.href);

// 「写真を外す」は空文字。nullに戻すと穴埋めが拾い直してしまう。
const cleared = await page.evaluate(async () => {
  const target = allVocab.find(v => v.en === 'grateful');
  await openVocabPhoto(target.id);
  await clearVocabPhoto();
  const row = allVocab.find(v => v.en === 'grateful');
  return { url: row.image_url, needs: needsVocabPhoto(row) };
});
check('アイコンを外すと空文字になる', cleared.url === '', JSON.stringify(cleared.url));
check('外したアイコンは穴埋めが拾い直さない', cleared.needs === false);

// ── 回帰: 画像の列が無い環境でも単語を記録できること ──────────────────────
for (const col of ['image_url', 'image_credit']) {
  const noCol = await page.evaluate(async (dropped) => {
    window.__stubDropColumn('vocab', dropped);
    _vocabImageColumnMissing = false;
    warnMissingImageColumn._warned = false;

    toggleVocabAdd(true);
  document.getElementById('v-en').value = `word-${dropped}`;
    document.getElementById('v-jp').value = 'てすと';
    document.getElementById('v-note').value = '';
    await addVocab();
    await _vocabPhotoWork;
    const added = allVocab.some(v => v.en === `word-${dropped}`);

    const batch = await addVocabBatch([{ en: `batch-${dropped}`, jp: 'てすと', note: '' }]);
    await _vocabPhotoWork;

    window.__stubRestoreColumns();
    return { added, batched: batch.length === 1 };
  }, col);
  check(`${col} 列が無くても単語帳から追加できる`, noCol.added);
  check(`${col} 列が無くても一括追加が通る（日記の保存経路）`, noCol.batched);
}

// 画像の列が無いと分かったら、穴埋め自体を止める（無駄な往復を出さない）
workerCalls = [];
const stopsBackfill = await page.evaluate(async () => {
  _vocabImageColumnMissing = true;
  _photoTried.clear();
  allVocab.forEach(v => { v.image_url = null; });
  backfillVocabPhotos();
  await _vocabPhotoWork;
  _vocabImageColumnMissing = false;
  return true;
});
check('画像の列が無い環境では穴埋めをしない', stopsBackfill && workerCalls.length === 0,
  `${workerCalls.length} 回`);

// ── 一覧性: 1語が1行に収まること ──────────────────────────────────────────
// 以前は8要素を横一列に並べていて、iPhone幅では折り返して1語が縦に伸びていた。
const density = await page.evaluate(async () => {
  switchTab('vocab');
  await new Promise(r => setTimeout(r, 300));
  const rows = [...document.querySelectorAll('.vocab-row:not(.vocab-row-editing)')];
  const heights = rows.map(r => Math.round(r.getBoundingClientRect().height));
  const row = rows[0];
  const thumb = row.querySelector('.v-thumb-btn').getBoundingClientRect();
  const main = row.querySelector('.v-main').getBoundingClientRect();
  const meta = row.querySelector('.v-meta').getBoundingClientRect();
  return {
    heights,
    // 3つの固まりが横に並んでいる（折り返していない）こと
    sideBySide: thumb.right <= main.left + 1 && main.right <= meta.left + 1,
    // 開閉できること。前段のテストで開いているので、閉じる→開くで見る
    closed: (toggleVocabAdd(false), document.getElementById('vocab-add').style.display === 'none'),
    closedLabel: document.getElementById('vocab-add-toggle').textContent.trim(),
    reopened: (toggleVocabAdd(), document.getElementById('vocab-add').style.display !== 'none'),
    focused: document.activeElement === document.getElementById('v-en'),
    countLabel: document.getElementById('vocab-count').textContent.trim(),
    emptyNotes: [...document.querySelectorAll('.vocab-row .v-note')].filter(n => !n.textContent.trim()).length,
  };
});
check('単語の行が横1列に並ぶ（折り返さない）', density.sideBySide, JSON.stringify(density.heights));
check('1語あたりの高さが抑えられている',
  density.heights.every(h => h <= 92), JSON.stringify(density.heights));
check('追加フォームを畳める', density.closed);
check('畳むとボタンの文言が「追加」に戻る', /追加|Add/.test(density.closedLabel), density.closedLabel);
check('もう一度押すと開く', density.reopened);
check('開いたら英語欄にフォーカスが入る', density.focused);
check('件数が裸の数字でない', /語|words/.test(density.countLabel), density.countLabel);
check('メモが空の行に空のメモ欄を描かない', density.emptyNotes === 0, String(density.emptyNotes));

// ── AIの単語検索（訳＋言い換え＋例文） ───────────────────────────────────
// Workerはスタブなので、AIの出力の形だけを固定して画面側の分岐を見る。
aiReply = {
  translation: 'get the hang of it',
  alternatives: ['pick it up', 'get used to it'],
  example_en: 'I finally got the hang of it.',
  example_jp: 'ようやくコツをつかめた。',
  note: 'casual',
};
const lookup = await page.evaluate(async () => {
  // 独り言レポート用に差し替えた callAI を本物へ戻す。
  // ここから先は Worker のスタブ（aiReply）で応答を作る。
  window.callAI = window.__realCallAI;
  switchTab('diary');
  // 自動検索はトグルで止まる。ここでは検索そのものを見たいので通す。
  currentProfile = { ...(currentProfile || {}), auto_vocab_lookup: true };
  document.getElementById('unknown-words-list').innerHTML = '';
  addWordRow('コツをつかむ');
  // 高さを測るので、STEP3を実際に表示してから引く（非表示だと0になる）
  maxDiaryStepReached = 3;
  goToDiaryStep(3);
  const row = document.querySelector('.word-row');
  await autoLookupOnBlur(row.querySelector('.word-jp'), 'jp2en');
  const chips = [...row.querySelectorAll('.word-alt-chip')];
  const before = row.querySelector('.word-en').value;
  chips[0].click();
  return {
    en: before,
    note: row.querySelector('.word-note').value,
    chipCount: chips.length,
    noteH: Math.round(row.querySelector('.word-note').clientHeight),
    noteSH: row.querySelector('.word-note').scrollHeight,
    noteFits: row.querySelector('.word-note').scrollHeight <= row.querySelector('.word-note').clientHeight + 1,
    // 押した候補が英語欄に入り、元の語が候補側へ移る（押し間違えても戻せる）
    swappedEn: row.querySelector('.word-en').value,
    swappedChip: chips[0].textContent,
  };
});
check('調べると英訳が入る', lookup.en === 'get the hang of it', lookup.en);
check('メモに注意と例文が入る',
  /casual/.test(lookup.note) && /got the hang of it/.test(lookup.note) && /コツ/.test(lookup.note),
  JSON.stringify(lookup.note));
check('言い換え候補がチップで出る', lookup.chipCount === 2, String(lookup.chipCount));
// 例文を入れると3行になる。高さが固定のままだと3行目が隠れて読めない。
check('例文を入れたメモ欄が隠れない', lookup.noteFits, `高さ${lookup.noteH} / 内容${lookup.noteSH}`);
check('候補を押すと英語欄と入れ替わる',
  lookup.swappedEn === 'pick it up' && lookup.swappedChip === 'get the hang of it',
  `${lookup.swappedEn} / ${lookup.swappedChip}`);

// 自分で書いたメモは上書きしない。候補も例文も無い応答で落ちない。
aiReply = { translation: 'commute', alternatives: [], example_en: '', example_jp: '', note: '' };
const lookup2 = await page.evaluate(async () => {
  document.getElementById('unknown-words-list').innerHTML = '';
  addWordRow('通勤する');
  const row = document.querySelector('.word-row');
  row.querySelector('.word-note').value = '自分のメモ';
  await autoLookupOnBlur(row.querySelector('.word-jp'), 'jp2en');
  return {
    en: row.querySelector('.word-en').value,
    note: row.querySelector('.word-note').value,
    chips: row.querySelectorAll('.word-alt-chip').length,
  };
});
check('自分で書いたメモは上書きされない', lookup2.note === '自分のメモ', lookup2.note);
check('候補も例文も空でも落ちない', lookup2.en === 'commute' && lookup2.chips === 0,
  `${lookup2.en} / チップ${lookup2.chips}`);

// 単語帳タブの「AIで調べる」。トグルがOFFでも、押したときは動くこと。
aiReply = {
  translation: 'run errands',
  alternatives: ['do some errands'],
  example_en: 'I ran errands all morning.',
  example_jp: '午前中ずっと用事を済ませていた。',
  note: '',
};
const formLookup = await page.evaluate(async () => {
  switchTab('vocab');
  currentProfile = { ...(currentProfile || {}), auto_vocab_lookup: false };
  toggleVocabAdd(true);
  document.getElementById('v-en').value = '';
  document.getElementById('v-note').value = '';
  document.getElementById('v-jp').value = '用事を済ませる';
  await lookupVocabFromForm();
  return {
    en: document.getElementById('v-en').value,
    note: document.getElementById('v-note').value,
    chips: document.querySelectorAll('#v-alts .word-alt-chip').length,
  };
});
check('単語帳でもAIで引ける（トグルOFFでも動く）',
  formLookup.en === 'run errands' && formLookup.chips === 1, `${formLookup.en} / チップ${formLookup.chips}`);
check('単語帳の引き直しでも例文がメモに入る', /ran errands/.test(formLookup.note), formLookup.note);

// ── フィードバックの語を単語帳に入れるボタン ─────────────────────────────
const fbVocab = await page.evaluate(async () => {
  renderFeedback({
    good_points: ['ok'],
    new_vocab: [
      { en: 'bump into', jp: 'ばったり会う', example_en: 'I bumped into an old friend.', example_jp: '旧友にばったり会った。' },
    ],
  }, 'ai-feedback-text');
  const btn = document.querySelector('#ai-feedback-text .fb-vocab-add');
  const shown = {
    word: document.querySelector('#ai-feedback-text .fb-vocab-word')?.textContent.trim() || '',
    ex: document.querySelector('#ai-feedback-text .fb-vocab-ex')?.textContent.trim() || '',
    exJp: document.querySelector('#ai-feedback-text .fb-vocab-ex-jp')?.textContent.trim() || '',
  };
  await addVocabFromFeedback(btn);
  await new Promise(r => setTimeout(r, 200));
  const added = allVocab.find(v => v.en === 'bump into');
  // 2度目は押せない（ボタンが落ちている）こと
  const countBefore = allVocab.length;
  await addVocabFromFeedback(btn);
  return {
    ...shown,
    addedJp: added?.jp || '',
    addedNote: added?.note || '',
    disabled: btn.disabled,
    label: btn.textContent.trim(),
    countBefore,
    countAfter: allVocab.length,
  };
});
check('語と訳が出る', /bump into/.test(fbVocab.word) && /ばったり/.test(fbVocab.word), fbVocab.word);
check('例文が英日で出る', /bumped into/.test(fbVocab.ex) && /旧友/.test(fbVocab.exJp),
  `${fbVocab.ex} / ${fbVocab.exJp}`);
check('押すと単語帳に訳つきで入る', fbVocab.addedJp === 'ばったり会う', fbVocab.addedJp);
check('メモに例文が入る（訳はjp列なので入れない）',
  /bumped into/.test(fbVocab.addedNote) && !/ばったり会う/.test(fbVocab.addedNote), fbVocab.addedNote);
check('押したあとはボタンが落ちて印が付く',
  fbVocab.disabled && /単語帳|vocabulary/.test(fbVocab.label), fbVocab.label);
check('二度押しても重複しない', fbVocab.countAfter === fbVocab.countBefore,
  `${fbVocab.countBefore} → ${fbVocab.countAfter}`);

// new_vocab を持たない旧エントリで節が出ないこと
const fbLegacy = await page.evaluate(() => {
  renderFeedback({ good_points: ['ok'] }, 'ai-feedback-text');
  return document.querySelectorAll('#ai-feedback-text .fb-vocab-add').length;
});
check('new_vocab が無い旧エントリでは節が出ない', fbLegacy === 0, String(fbLegacy));

// 保存で勝手に増えないこと（以前は語彙カテゴリの添削を全部黙って入れていた）
const autoAdd = await page.evaluate(async () => {
  switchTab('diary');
  document.getElementById('diary-jp').value  = '自動追加の退行テスト';
  document.getElementById('diary-en1').value = 'regression test';
  document.getElementById('diary-en2').value = 'a regression test';
  document.getElementById('unknown-words-list').innerHTML = '';
  addWordRow();
  window._correctedText = 'This is a regression test.';
  window._aiCorrectionFailed = false;
  window._lastFeedback = {
    good_points: [], categories: [{
      category: 'vocabulary',
      corrections: [{ before: 'test', after: 'dress rehearsal', explanation: 'x', jp: 'リハーサル' }],
    }],
    vocab_usage: '', unused_words: [], new_vocab: [], used_words: [],
  };
  await saveDiary();
  await new Promise(r => setTimeout(r, 300));
  switchTab('vocab');
  await new Promise(r => setTimeout(r, 200));
  return allVocab.some(v => v.en === 'dress rehearsal');
});
check('保存しても添削の語が勝手に増えない', autoAdd === false, String(autoAdd));
aiReply = null;

// ── 仲間の選択 ────────────────────────────────────────────────────────────
const buddy = await page.evaluate(async () => {
  openMascotModal();
  await new Promise(r => setTimeout(r, 200));
  const picks = [...document.querySelectorAll('.mascot-pick')];
  const before = document.querySelector('#mascot-modal-body .kotora-wrap').dataset.mascot;
  // 未解放の子は押せないこと（テスト環境はLv2前後）
  const locked = picks.filter(b => b.disabled).length;
  return {
    count: picks.length,
    locked,
    before,
    // 解放済みの子だけ aria-pressed を持つ
    pressed: picks.filter(b => b.getAttribute('aria-pressed') === 'true').length,
    lockedLabel: picks.find(b => b.disabled)?.textContent.replace(/\s+/g, ' ').trim() || '',
  };
});
check('仲間が3人ぶん並ぶ', buddy.count === 3, String(buddy.count));
check('未解放の子は押せない', buddy.locked >= 1, `${buddy.locked}人が未解放`);
check('いま選んでいる子が1人だけ印になる', buddy.pressed === 1, String(buddy.pressed));
check('未解放の子は解放レベルを見せる', /Lv\.|Lv/.test(buddy.lockedLabel), buddy.lockedLabel);

// 解放済みの子に切り替えると、全スロットが入れ替わること。
// イラストのある子は画像、無い子はSVGで描かれるので、どちらかを見る。
const switched = await page.evaluate(async () => {
  // レベルに依らず検証したいので、解放判定を一時的に通す
  const orig = window.mascotUnlocked;
  window.mascotUnlocked = () => true;
  openMascotModal();
  await new Promise(r => setTimeout(r, 100));
  chooseMascot('kuma');
  await new Promise(r => setTimeout(r, 200));
  const wraps = [...document.querySelectorAll('.kotora-wrap')];
  const art = MASCOTS.kuma.art;
  const one = document.querySelector('.kotora-wrap[data-mascot="kuma"]');
  const out = {
    all: wraps.length > 0 && wraps.every(w => w.dataset.mascot === 'kuma'),
    art,
    // 画像が1枚でも読めないと mascotArtFailed がSVGに戻すので、
    // 表情の画像が残っていること自体が「読めている」証拠になる
    hasFace: art
      ? /(^|\/)character\/kuma\/[a-z]+\.webp$/.test(
          one?.querySelector('.kt-art-img')?.getAttribute('src') || '')
      : !!one?.querySelector('.kt-eyes-happy'),
  };
  chooseMascot('neko');
  window.mascotUnlocked = orig;
  closeModal('mascot-modal');
  return out;
});
check('相棒を変えると全スロットが入れ替わる', switched.all);
check('入れ替えた相棒にも表情が揃っている', switched.hasFace,
  switched.art ? 'イラスト' : 'SVG');

// イラスト素材が実際に配信できること。404でも mascotArtFailed が黙ってSVGに
// 戻してしまい、コンソールエラーも ignorable に吸われるため、明示的に見る。
const artFetch = await page.evaluate(async () => {
  const out = { checked: 0, missing: [] };
  for (const key of MASCOT_ORDER) {
    if (!MASCOTS[key].art) continue;
    for (const face of MASCOT_FACES_ART) {
      const url = `./character/${key}/${face}.webp`;
      out.checked++;
      try {
        const r = await fetch(url, { method: 'GET' });
        if (!r.ok) out.missing.push(`${url} (${r.status})`);
      } catch { out.missing.push(`${url} (取得失敗)`); }
    }
  }
  return out;
});
check('イラスト素材がすべて配信できる', artFetch.checked > 0 && artFetch.missing.length === 0,
  `${artFetch.checked}枚中 ${artFetch.missing.length}枚が欠け ${artFetch.missing.join(', ')}`);

// ── マイクが使えないときの案内 ────────────────────────────────────────────
const micHelp = await page.evaluate(() => ({
  ios: soloMicHelpKey('service-not-allowed'),
  notAllowed: soloMicHelpKey('not-allowed'),
  noApi: soloMicHelpKey('no-api'),
  hasPanel: !!document.getElementById('solo-mic-help'),
}));
check('マイクの案内パネルがHTMLにある', micHelp.hasPanel);
check('原因ごとに案内を出し分ける',
  micHelp.noApi === 'solo-help-no-api' && micHelp.notAllowed.startsWith('solo-help-not-allowed'),
  `${micHelp.noApi} / ${micHelp.notAllowed}`);

// ── メモの改行 ────────────────────────────────────────────────────────────
// 日記Step3のメモは元から textarea だったので、改行入りのメモは保存されていたが、
// 単語帳では1行に潰れて表示されていた。入力側と表示側の両方を直している。
const noteMultiline = await page.evaluate(async () => {
  const el = document.getElementById('v-note');
  const tag = el.tagName;
  toggleVocabAdd(true);
  document.getElementById('v-en').value = 'multiline';
  document.getElementById('v-jp').value = 'かいぎょう';
  el.value = '一行目\n二行目';
  await addVocab();
  await _vocabPhotoWork;
  const row = allVocab.find(v => v.en === 'multiline');
  const noteEl = [...document.querySelectorAll('.vocab-row')]
    .find(r => r.querySelector('.v-en')?.textContent === 'multiline')?.querySelector('.v-note');
  return {
    tag,
    saved: row ? row.note : '',
    whiteSpace: noteEl ? getComputedStyle(noteEl).whiteSpace : '',
  };
});
check('単語帳のメモ欄は textarea', noteMultiline.tag === 'TEXTAREA', noteMultiline.tag);
check('改行入りのメモが保存される', noteMultiline.saved === '一行目\n二行目', JSON.stringify(noteMultiline.saved));
check('メモの表示で改行が保たれる', noteMultiline.whiteSpace === 'pre-wrap', noteMultiline.whiteSpace);

// インライン編集のメモも複数行
const editNote = await page.evaluate(async () => {
  const row = allVocab.find(v => v.en === 'multiline');
  startEditVocab(row.id);
  await new Promise(r => setTimeout(r, 100));
  const el = document.getElementById(`ve-note-${row.id}`);
  const out = { tag: el ? el.tagName : '', value: el ? el.value : '' };
  cancelEditVocab();
  return out;
});
check('インライン編集のメモ欄も textarea', editNote.tag === 'TEXTAREA', editNote.tag);
check('編集欄に改行がそのまま入る', editNote.value === '一行目\n二行目', JSON.stringify(editNote.value));

// ── 吹き出しが操作を塞がないこと ──────────────────────────────────────────
// 吹き出しはマスコットの上端から真上へ伸びるため、上に余白が無い画面では
// 上の要素を覆っていた。独り言では「← ホームへ」を丸ごと覆い、
// pointer-events でタップまで吸い取って戻れなくなっていた。
// モバイル幅で (1) 覆ってはいけない要素（data-kt-keepout）と重ならない
// (2) 戻るボタンが実際にタップできる (3) 画面内に収まる を見る。
await page.setViewportSize({ width: 390, height: 844 });

const bubbleGeometry = (slotId, lineKey) => page.evaluate(async ({ slotId, lineKey }) => {
  kotoraDismiss(slotId);
  // duration を長く取って、測っている間に消えないようにする
  kotoraSay(slotId, lineKey, { typewriter: false, duration: 60000 });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const bubble = document.querySelector(`[data-kt-bubble-for="${slotId}"].kt-bubble-in`);
  if (!bubble) return { shown: false, hits: [] };
  const b = bubble.getBoundingClientRect();
  const hits = [...document.querySelectorAll('[data-kt-keepout]')]
    .filter(el => el.getClientRects().length > 0)
    .filter(el => {
      const k = el.getBoundingClientRect();
      return b.left < k.right && b.right > k.left && b.top < k.bottom && b.bottom > k.top;
    })
    .map(el => el.className || el.tagName);
  const header = document.querySelector('.header');
  const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
  return {
    shown: true,
    hits,
    // 属性ごと消すと「重ならない」が素通りしてしまうので、見えている数も返す
    keepouts: [...document.querySelectorAll('[data-kt-keepout]')]
      .filter(el => el.getClientRects().length > 0).length,
    rect: { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) },
    inViewport: b.top >= headerBottom - 0.5 && b.bottom <= window.innerHeight + 0.5
      && b.left >= -0.5 && b.right <= window.innerWidth + 0.5,
  };
}, { slotId, lineKey });

await page.evaluate(() => { switchTab('solo'); soloSetView('solo-setup-view'); });
await page.waitForTimeout(300);
const soloBubble = await bubbleGeometry('solo-intro-mascot', 'solo-intro');
check('独り言で吹き出しが出る', soloBubble.shown);
check('独り言に data-kt-keepout がある', soloBubble.keepouts >= 1, String(soloBubble.keepouts));
check('独り言の吹き出しが覆ってはいけない要素に重ならない',
  soloBubble.shown && soloBubble.hits.length === 0, soloBubble.hits.join(', '));
check('独り言の吹き出しが画面内に収まる', !!soloBubble.inViewport, JSON.stringify(soloBubble.rect));

const backReachable = await page.evaluate(() => {
  const btn = document.querySelector('#solo-setup-view .solo-back');
  const r = btn.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { ok: !!el && (el === btn || btn.contains(el)), got: el ? (el.className || el.tagName) : 'null' };
});
check('吹き出しが出ていても「← ホームへ」がタップできる', backReachable.ok, backReachable.got);

await page.evaluate(() => { kotoraDismiss('solo-intro-mascot'); switchTab('home'); });
await page.waitForTimeout(300);
const homeBubble = await bubbleGeometry('home-kotora', 'greet-morning');
check('ホームで吹き出しが出る', homeBubble.shown);
check('ホームに data-kt-keepout がある', homeBubble.keepouts >= 1, String(homeBubble.keepouts));
check('ホームの吹き出しが挨拶とストリークに重ならない',
  homeBubble.shown && homeBubble.hits.length === 0, homeBubble.hits.join(', '));
check('ホームの吹き出しが画面内に収まる', !!homeBubble.inViewport, JSON.stringify(homeBubble.rect));

// 吹き出しはタップを吸わない（位置がどうであれ下のボタンに届く）
const bubbleClickThrough = await page.evaluate(() => {
  const bubble = document.querySelector('.kt-bubble.kt-bubble-in');
  if (!bubble) return { ok: false, got: 'no bubble' };
  const b = bubble.getBoundingClientRect();
  const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return { ok: !!el && !el.classList.contains('kt-bubble'), got: el ? (el.className || el.tagName) : 'null' };
});
check('吹き出し自体はタップを吸わない', bubbleClickThrough.ok, bubbleClickThrough.got);

await page.evaluate(() => kotoraDismiss('home-kotora'));
await page.setViewportSize({ width: 1280, height: 720 });

const ignorable = /favicon|ERR_FAILED|net::ERR|Failed to load resource/i;
const real = errors.filter(e => !ignorable.test(e));
check('コンソールエラーが無い', real.length === 0, real.join(' | '));

await browser.close();
if (fail.length) { console.error(`\n${fail.length} 件失敗`); process.exit(1); }
console.log('\nすべて通過');
