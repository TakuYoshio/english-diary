// Cloudflare Workerの検証ロジックのテスト。
// wranglerを動かさずに済むよう、fetchとKVをスタブしてモジュールを直接呼ぶ。
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';

const ORIGIN = 'https://takuyoshio.github.io';
let aiCalls = [];
let iconCalls = [];
let iconStatus = 200;
let aiReply = '{}';
let aiStatus = 200;
let aiStopReason = 'end_turn';
let authOk = true;
let userPlanValue = 'standard';   // 既定は有料。安いtierの検査は無料でも通る
let planStatus = 200;             // profiles の読み取りを失敗させたいとき用

// Iconifyの応答。実物と同じ形にしてある（実機で確認済み）。
// 素の検索は同じ絵の変種を大量に返すので、Worker側で絞れることを確かめる。
const COLLECTIONS = {
  ph:                 { name: 'Phosphor',          palette: false, license: { title: 'MIT', spdx: 'MIT', url: 'https://github.com/phosphor-icons/core/blob/main/LICENSE' } },
  'material-symbols': { name: 'Material Symbols',  palette: false, license: { title: 'Apache 2.0', spdx: 'Apache-2.0', url: 'https://example.com/apache' } },
  tabler:             { name: 'Tabler Icons',      palette: false, license: { title: 'MIT', spdx: 'MIT', url: 'https://example.com/tabler' } },
  'icon-park':        { name: 'IconPark',          palette: true,  license: { title: 'Apache 2.0', spdx: 'Apache-2.0', url: 'https://example.com/iconpark' } },
  iconmind:           { name: 'IconMind',          palette: false, license: { title: 'Proprietary', spdx: 'LicenseRef-Commercial', url: 'https://example.com/iconmind' } },
};

let iconResults = {};   // query -> ["prefix:name", ...]

function iconBody(query) {
  const icons = iconResults[query] || [];
  const collections = {};
  for (const full of icons) {
    const prefix = full.slice(0, full.indexOf(':'));
    if (COLLECTIONS[prefix]) collections[prefix] = COLLECTIONS[prefix];
  }
  return { icons, total: icons.length, limit: 64, start: 0, collections, request: { query } };
}

// fetchのスタブ。Supabaseの認証・Claude・Iconify だけを受け止め、
// それ以外は本物に通す（テストでは外には出ない）。
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('/auth/v1/user')) {
    return authOk
      ? new Response(JSON.stringify({ id: 'user-1', email: 'a@b.c' }), { status: 200 })
      : new Response('no', { status: 401 });
  }
  if (u.includes('/rest/v1/profiles')) {
    return planStatus === 200
      ? new Response(JSON.stringify([{ plan: userPlanValue }]), { status: 200 })
      : new Response('no', { status: planStatus });
  }
  if (u.includes('api.iconify.design/search')) {
    const q = decodeURIComponent(new URL(u).searchParams.get('query') || '');
    iconCalls.push(q);
    return new Response(JSON.stringify(iconBody(q)), { status: iconStatus });
  }
  if (u.includes('api.anthropic.com')) {
    aiCalls.push(JSON.parse(init.body));
    if (aiStatus !== 200) {
      return new Response(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'boom' } }),
        { status: aiStatus, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
      content: [{ type: 'text', text: aiReply }],
      stop_reason: aiStopReason, usage: { input_tokens: 10, output_tokens: 5 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return realFetch(url, init);
};

function makeKV() {
  const store = new Map();
  return {
    store,
    get: async k => store.get(k) ?? null,
    put: async (k, v) => { store.set(k, v); },
  };
}

const baseEnv = () => ({
  ALLOWED_ORIGIN: ORIGIN,
  SUPABASE_URL: 'https://sb.example.com',
  SUPABASE_ANON_KEY: 'anon',
  ANTHROPIC_API_KEY: 'key',
  RATE_LIMIT: makeKV(),
});

const post = (body, { env = baseEnv(), headers = {}, auth = 'Bearer t' } = {}) =>
  worker.fetch(new Request('https://w.example.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, Authorization: auth, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }), env);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('CORSに Vary: Origin と Max-Age が付く', async () => {
  const res = await worker.fetch(new Request('https://w/', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), baseEnv());
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Vary'), 'Origin');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.ok(res.headers.get('Access-Control-Max-Age'));
});

test('許可されていないオリジンにはAllow-Originを返さない', async () => {
  const res = await worker.fetch(new Request('https://w/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), baseEnv());
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
});

test('未認証は401', async () => {
  authOk = false;
  const res = await post({ prompt: 'hi' });
  authOk = true;
  assert.equal(res.status, 401);
});

test('従来の {prompt} 形式がそのまま動く', async () => {
  aiCalls = [];
  const res = await post({ prompt: 'hello' });
  assert.equal(res.status, 200);
  assert.deepEqual(aiCalls[0].messages, [{ role: 'user', content: 'hello' }]);
});

test('maxOutputTokensが1024固定ではなくなっている', async () => {
  aiCalls = [];
  await post({ prompt: 'hello' });
  assert.ok(aiCalls[0].max_tokens > 1024, `既定値が ${aiCalls[0].max_tokens} のまま`);
});

test('maxOutputTokensは上限でクランプされる', async () => {
  aiCalls = [];
  await post({ prompt: 'x', maxOutputTokens: 99999 });
  assert.equal(aiCalls[0].max_tokens, 4096);
});

test('マルチターンの contents を受け付ける', async () => {
  aiCalls = [];
  const res = await post({ contents: [
    { role: 'user', parts: [{ text: 'hi' }] },
    { role: 'model', parts: [{ text: 'hello!' }] },
    { role: 'user', parts: [{ text: 'how are you' }] },
  ] });
  assert.equal(res.status, 200);
  assert.equal(aiCalls[0].messages.length, 3);
  // Geminiの 'model' は Claude では 'assistant'
  assert.equal(aiCalls[0].messages[1].role, 'assistant');
});

test('text以外のパートは拒否する（APIキー悪用の防止）', async () => {
  const res = await post({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] }] });
  assert.equal(res.status, 400);
});

test('systemプロンプトを渡せる', async () => {
  aiCalls = [];
  await post({ prompt: 'x', system: 'You are a cat.' });
  assert.equal(aiCalls[0].system, 'You are a cat.');
});

// ── Claude固有 ──────────────────────────────────────────────────────────
test('既定は安いほうのモデル（tier未指定）', async () => {
  aiCalls = [];
  await post({ prompt: 'x' });
  assert.equal(aiCalls[0].model, 'claude-haiku-5-5');
  assert.equal(aiCalls[0].output_config.effort, 'low');
});

test("tier:'deep' で賢いほうのモデルに切り替わる", async () => {
  aiCalls = [];
  await post({ prompt: 'x', tier: 'deep' });
  assert.equal(aiCalls[0].model, 'claude-sonnet-5-5');
  assert.equal(aiCalls[0].output_config.effort, 'medium');
});

test('知らないtierは安いほうに倒す（課金を跳ねさせない）', async () => {
  aiCalls = [];
  await post({ prompt: 'x', tier: 'claude-opus-5-5' });
  assert.equal(aiCalls[0].model, 'claude-haiku-5-5');
});

test('クライアントはモデルを直接指名できない', async () => {
  aiCalls = [];
  await post({ prompt: 'x', model: 'claude-opus-5-5' });
  assert.equal(aiCalls[0].model, 'claude-haiku-5-5');
});

test('temperatureは送らない（Haiku/Sonnetが非既定値を400で弾くため）', async () => {
  aiCalls = [];
  await post({ prompt: 'x', temperature: 1.2 });
  assert.equal(aiCalls[0].temperature, undefined);
});

test('schemaは構造化出力として渡る', async () => {
  aiCalls = [];
  const schema = { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] };
  await post({ prompt: 'x', schema });
  assert.deepEqual(aiCalls[0].output_config.format, { type: 'json_schema', schema });
});

test('応答は { text } の形で返る', async () => {
  aiReply = '{"corrected":"I went."}';
  const res = await post({ prompt: 'x' });
  assert.deepEqual(await res.json(), { text: '{"corrected":"I went."}' });
  aiReply = '{}';
});

test('モデルが拒否したら空の200ではなく422', async () => {
  aiStopReason = 'refusal';
  const res = await post({ prompt: 'x' });
  assert.equal(res.status, 422);
  aiStopReason = 'end_turn';
});

test('上流のエラーは { error: { message } } で返す', async () => {
  aiStatus = 400;
  const res = await post({ prompt: 'x' });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error.message, 'messageが無い');
  aiStatus = 200;
});

test('長すぎるプロンプトは413', async () => {
  const res = await post({ prompt: 'a'.repeat(60001) });
  assert.equal(res.status, 413);
});

test('Content-Typeがjson以外は415', async () => {
  const res = await post({ prompt: 'x' }, { headers: { 'Content-Type': 'text/plain' } });
  assert.equal(res.status, 415);
});

test('1分あたりのバースト上限を超えると403', async () => {
  const env = baseEnv();
  let last;
  for (let i = 0; i < 12; i++) last = await post({ prompt: 'x' }, { env });
  assert.equal(last.status, 403, '上限超過は403（429だとクライアントが再試行してしまう）');
  const body = await last.json();
  assert.equal(body.error.code, 'BURST_LIMIT');
});

test('1日の上限を超えると403', async () => {
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rlf:user-1:${today}`, '60');   // 有料のfastは1日60回
  const res = await post({ prompt: 'x' }, { env });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, 'DAILY_LIMIT');
});

// ── プラン別の上限 ────────────────────────────────────────────────────────
// 原価が tier で75倍違うので、上限も tier ごとに分けてある。
// 無料は deep が 0 で、これが無料と有料の線そのもの。

test('無料プランは日本語の詳しい解説（deep）を呼べない', async () => {
  userPlanValue = 'free';
  const res = await post({ prompt: 'x', tier: 'deep' });
  userPlanValue = 'standard';
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.error.code, 'PLAN_REQUIRED',
    '「明日また」ではなく「このプランでは使えない」と区別できること');
});

test('無料プランでも英文の書き直し（fast）は通る', async () => {
  userPlanValue = 'free';
  aiCalls = [];
  const res = await post({ prompt: 'x' });
  userPlanValue = 'standard';
  assert.equal(res.status, 200);
  assert.equal(aiCalls[0].model, 'claude-haiku-5-5');
});

test('無料のfastにも1日の上限がある', async () => {
  userPlanValue = 'free';
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rlf:user-1:${today}`, '20');
  const res = await post({ prompt: 'x' }, { env });
  userPlanValue = 'standard';
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, 'DAILY_LIMIT');
});

test('有料プランはdeepを1日5回まで', async () => {
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rld:user-1:${today}`, '4');
  assert.equal((await post({ prompt: 'x', tier: 'deep' }, { env })).status, 200, '5回目は通る');
  const res = await post({ prompt: 'x', tier: 'deep' }, { env });
  assert.equal(res.status, 403, '6回目は止まる');
  assert.equal((await res.json()).error.code, 'DAILY_LIMIT');
});

test('fastとdeepのカウンタは別', async () => {
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rld:user-1:${today}`, '5');   // deepは使い切り
  assert.equal((await post({ prompt: 'x' }, { env })).status, 200,
    'deepを使い切ってもfastは通る');
});

test('プランを変えてもその日の枠は増えない（同じカウンタを使う）', async () => {
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  userPlanValue = 'free';
  await post({ prompt: 'x' }, { env });
  userPlanValue = 'standard';
  assert.equal(env.RATE_LIMIT.store.get(`rlf:user-1:${today}`), '1',
    '無料で使った分が有料に持ち越される');
});

test('profilesが読めないときは無料として扱い、結果を覚えない', async () => {
  const env = baseEnv();
  planStatus = 500;
  const res = await post({ prompt: 'x', tier: 'deep' }, { env });
  assert.equal(res.status, 403, '読めなければ安全側（無料）に倒す');
  assert.equal(env.RATE_LIMIT.store.get('plan:user-1'), undefined,
    '一時的な失敗を覚えると、課金している人が解説を使えない時間ができる');
  planStatus = 200;
  assert.equal((await post({ prompt: 'x', tier: 'deep' }, { env })).status, 200,
    '次の呼び出しでは読み直して有料に戻る');
});

test('知らないplanの値は無料に倒す', async () => {
  userPlanValue = 'premium_unlimited';
  const res = await post({ prompt: 'x', tier: 'deep' });
  userPlanValue = 'standard';
  assert.equal(res.status, 403);
});

test('KV未バインドでも動く（制限なしで素通し）', async () => {
  const env = baseEnv();
  delete env.RATE_LIMIT;
  const res = await post({ prompt: 'x' }, { env });
  assert.equal(res.status, 200);
});

// ── アイコン検索（Iconify中継） ────────────────────────────────────────────

function resetIcons() {
  iconCalls = [];
  iconStatus = 200;
  iconResults = {
    // 実機の commute と同じ形: 同じ絵の変種だらけ
    commute: [
      'material-symbols:commute', 'material-symbols:commute-outline',
      'material-symbols:commute-rounded', 'tabler:commute', 'ph:commute',
      'icon-park:commute-color', 'iconmind:commute-duotone-bold',
    ],
    // 名前の一致度の検証用: 完全一致が後ろに置いてある
    deadline: ['iconmind:enrol-deadline-duotone-bold', 'tabler:deadline-sort', 'ph:deadline'],
    hesitate: ['ph:hand-palm', 'tabler:hesitate'],
    grateful: [],
    reluctant: [],
  };
}

test('アイコン検索は表示とライセンス表示に必要なものだけ返す', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['commute'] });
  assert.equal(res.status, 200);
  const { photos } = await res.json();
  assert.deepEqual(Object.keys(photos.commute[0]).sort(),
    ['icon', 'license', 'page', 'set', 'source']);
  assert.equal(photos.commute[0].source, 'iconify');
});

test('セットの優先順位で見た目を揃える（Phosphorが先頭）', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['commute'] });
  const { photos } = await res.json();
  assert.equal(photos.commute[0].icon, 'ph:commute', JSON.stringify(photos.commute));
  assert.equal(photos.commute[0].set, 'Phosphor');
});

test('カラーのセットは捨てる（1色に揃えられないため）', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['commute'] });
  const { photos } = await res.json();
  assert.ok(!photos.commute.some(c => c.icon.startsWith('icon-park:')),
    'palette=true のセットを通してはいけない');
});

test('ライセンスが分からないセットは捨てる', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['commute'] });
  const { photos } = await res.json();
  assert.ok(!photos.commute.some(c => c.icon.startsWith('iconmind:')));
});

test('候補は同じセットを重ねない（別のアイコンにするで違う絵が出る）', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['commute'] });
  const { photos } = await res.json();
  const prefixes = photos.commute.map(c => c.icon.split(':')[0]);
  assert.equal(new Set(prefixes).size, prefixes.length, JSON.stringify(prefixes));
});

test('名前が完全一致する候補を優先する', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['deadline'] });
  const { photos } = await res.json();
  assert.equal(photos.deadline[0].icon, 'ph:deadline', JSON.stringify(photos.deadline));
});

test('0件の語はAIに言い換えてもらってから引き直す', async () => {
  resetIcons();
  aiCalls = [];
  aiReply = JSON.stringify({ keywords: ['hesitate'] });
  const res = await post({ action: 'photo', words: ['reluctant'] });
  const { photos } = await res.json();
  assert.equal(aiCalls.length, 1, 'AIに言い換えを頼んでいない');
  assert.deepEqual(iconCalls, ['reluctant', 'hesitate']);
  assert.equal(photos.reluctant[0].icon, 'ph:hand-palm', JSON.stringify(photos.reluctant));
  aiReply = '{}';
});

test('素の検索で当たる語にはAIを使わない', async () => {
  resetIcons();
  aiCalls = [];
  await post({ action: 'photo', words: ['commute'] });
  assert.equal(aiCalls.length, 0);
});

test('言い換えても見つからなければ空で返す（落ちない）', async () => {
  resetIcons();
  aiReply = JSON.stringify({ keywords: ['nothingmatches'] });
  const res = await post({ action: 'photo', words: ['grateful'] });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).photos, { grateful: [] });
  aiReply = '{}';
});

test('アイコン検索はAIの枠を消費しない', async () => {
  resetIcons();
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  await post({ action: 'photo', words: ['commute'] }, { env });
  assert.equal(env.RATE_LIMIT.store.get(`rlf:user-1:${today}`), undefined,
    'AI(fast)用のカウンタが増えている');
  assert.equal(env.RATE_LIMIT.store.get(`rld:user-1:${today}`), undefined,
    'AI(deep)用のカウンタが増えている');
  assert.equal(env.RATE_LIMIT.store.get(`rlp:user-1:${today}`), '1');
});

test('AIの1日上限に達していてもアイコンは引ける', async () => {
  resetIcons();
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rlf:user-1:${today}`, '60');
  env.RATE_LIMIT.store.set(`rld:user-1:${today}`, '5');
  assert.equal((await post({ action: 'photo', words: ['commute'] }, { env })).status, 200);
});

test('アイコンにも専用の1日上限がある', async () => {
  resetIcons();
  const env = baseEnv();
  const today = new Date().toISOString().slice(0, 10);
  env.RATE_LIMIT.store.set(`rlp:user-1:${today}`, '200');
  const res = await post({ action: 'photo', words: ['commute'] }, { env });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, 'DAILY_LIMIT');
});

test('2回目はKVから返りIconifyを叩かない', async () => {
  resetIcons();
  const env = baseEnv();
  await post({ action: 'photo', words: ['commute'] }, { env });
  assert.equal(iconCalls.length, 1);
  await post({ action: 'photo', words: ['commute'] }, { env });
  assert.equal(iconCalls.length, 1, '同じ語で2回目もIconifyを叩いている');
});

test('0件だった語もKVに覚えてAIを呼び直さない', async () => {
  resetIcons();
  const env = baseEnv();
  await env.RATE_LIMIT.put('ph:grateful', '[]');
  aiCalls = [];
  const res = await post({ action: 'photo', words: ['grateful'] }, { env });
  assert.deepEqual((await res.json()).photos.grateful, []);
  assert.equal(iconCalls.length, 0);
  assert.equal(aiCalls.length, 0);
});

test('英単語以外の語は捨てる（検索プロキシにしない）', async () => {
  resetIcons();
  const res = await post({ action: 'photo', words: ['感謝', 'https://evil.example/x', '', 'a'.repeat(41), 'commute'] });
  const { photos } = await res.json();
  assert.deepEqual(Object.keys(photos), ['commute']);
  assert.equal(iconCalls.length, 1);
});

test('同じ語を重ねても1回しか引かない', async () => {
  resetIcons();
  await post({ action: 'photo', words: ['commute', 'Commute', ' commute '] }, { env: baseEnv() });
  assert.equal(iconCalls.length, 1);
});

test('語数が多すぎると400', async () => {
  const res = await post({ action: 'photo', words: Array.from({ length: 21 }, (_, i) => `w${i}x`) });
  assert.equal(res.status, 400);
});

test('Iconifyが失敗してもその語を落とすだけで200（キャッシュもしない）', async () => {
  resetIcons();
  const env = baseEnv();
  iconStatus = 500;
  const res = await post({ action: 'photo', words: ['commute'] }, { env });
  iconStatus = 200;
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).photos, {});
  assert.equal(env.RATE_LIMIT.store.get('ph:commute'), undefined, '失敗をキャッシュしてはいけない');
});

test('アイコン検索も未認証なら401', async () => {
  authOk = false;
  const res = await post({ action: 'photo', words: ['commute'] });
  authOk = true;
  assert.equal(res.status, 401);
});

let failed = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
if (failed) { console.error(`\n${failed} 件失敗`); process.exit(1); }
console.log(`\nWorker: ${tests.length} 件すべて通過`);
