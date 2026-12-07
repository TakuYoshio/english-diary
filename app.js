'use strict';

// ── Config ────────────────────────────────────────────────────────────────
const LS = { get: k => localStorage.getItem(k), set: (k,v) => localStorage.setItem(k,v) };
const WORKER_URL = 'https://english-diary-gemini-proxy.taku-yoshio0224.workers.dev';
const SUPABASE_URL = 'https://swbbslowwklhptqsaixn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3YmJzbG93d2tsaHB0cXNhaXhuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyMTcwNjcsImV4cCI6MjA5Nzc5MzA2N30.T_7VD3emSP6DbwCpYkhIjO6yRmueuNeXUkldpaGGp3c';
let currentUserId = null;
let currentUserEmail = '';
let currentProfile = null;
const SHADOWING_TARGETS = { easy: 10, normal: 20, hard: 50 };

// ── i18n ──────────────────────────────────────────────────────────────────
const TRANSLATIONS = {
  ja: {
    'setup-title': '英語日記', 'setup-sub': 'ログインしてください',
    'label-email': 'メールアドレス', 'label-password': 'パスワード',
    'btn-start': 'ログイン →',
    'hint-keys': '招待されたメールアドレスでログインできます',
    'btn-logout': 'ログアウト', 'settings-account-label': 'ログイン中のアカウント',
    'app-title': '英語日記', 'nav-diary': '日記', 'nav-entries': '履歴', 'nav-vocab': '単語帳', 'nav-quiz': 'テスト',
    'step1-title': '日本語で今日の出来事を書く',
    'step2-title': '自分で英訳してみる（1回目）',
    'step3-title': 'わからない単語を控えておく',
    'step3-hint': '英訳できなかった・自信がない単語をメモしておこう',
    'step4-title': '調べた上で再英訳（2回目）',
    'step5-title': 'AIが添削', 'step6-title': '音声入力で発音チェック',
    'ph-diary-jp': '今日は...', 'ph-word-jp': '日本語の単語', 'ph-word-en': '英語（後で調べる）',
    'ph-word-note': 'メモ・解説（任意）', 'ph-word-note-add': 'これ英語で何て言うんだろう…をメモ',
    'btn-word-note-add': '＋ メモ',
    'btn-next': '次へ →', 'btn-step4-next': '調べたら次へ →',
    'btn-ai': 'AIに添削してもらう →', 'btn-shadow': 'シャドーイングできたら次へ →',
    'btn-save-diary': '💾 日記を保存', 'btn-add-word': '＋ 追加',
    'btn-tts': '🔊 音声を再生', 'tts-hint': '再生したらシャドーイングしてみよう',
    'btn-hear-target': '🔊 もう一度聞く',
    'ai-corrected-label': '✨ 添削後の英文', 'ai-feedback-label': '📝 フィードバック',
    'target-label': '目標文', 'mic-label': 'タップして話す',
    'speech-recognized': '認識された文', 'entries-title': '過去の日記',
    'ph-entries-search': '日記を検索…', 'btn-prev': '前へ', 'btn-next-page': '次へ',
    'entries-empty': 'まだ日記がありません', 'entries-no-results': '検索結果がありません',
    'btn-back-entries': '← 履歴に戻る', 'btn-back-step': '← 戻る',
    'ph-v-jp': '日本語', 'ph-v-note': 'メモ（任意）', 'btn-vocab-add': '追加',
    'btn-vocab-add-open': '＋ 単語を追加', 'btn-vocab-add-close': '✕ 閉じる',
    'vocab-count-label': '{n}語',
    'vocab-empty-text': '単語帳が空です<br>日記を書いて追加しよう',
    'quiz-empty': '単語帳に単語を追加してからテストしよう',
    'stat-ok': '正解', 'stat-ng': '不正解', 'stat-left': '残り', 'stat-streak': '連続',
    'btn-hint': 'ヒントを見る', 'btn-hint-hide': 'ヒントを隠す',
    'ph-quiz': '答えを入力…', 'btn-check': '確認', 'btn-skip': 'スキップ',
    'btn-restart': '🔄 最初から', 'settings-title': '設定',
    'btn-cancel': 'キャンセル', 'btn-settings-save': '保存',
    'modal-jp-label': '🇯🇵 日本語', 'modal-en1-label': '✍️ 自分の英訳（1回目）',
    'modal-en2-label': '✍️ 自分の英訳（2回目）', 'modal-corrected-label': '✨ AI添削後',
    'modal-hear': '🔊 もう一度聞く', 'modal-pronounce-label': '🎤 発音チェック',
    // Dynamic
    'alert-write-jp': '日本語で今日の出来事を書いてね',
    'alert-write-en2': '2回目の英訳を書いてね',
    'alert-write-before-save': '日記を書いてから保存してね',
    'alert-vocab-fill': '英語と日本語を入力してね',
    'alert-no-speech': 'このブラウザは音声認識に対応していません。ChromeかSafariをお使いください。',
    'alert-auth-error': 'ログインが必要です。ログインし直してください。',
    'alert-login-fill': 'メールアドレスとパスワードを入力してね',
    'link-forgot': 'パスワードをお忘れですか？',
    'reset-desc': '登録済みのメールアドレスにパスワード再設定用のリンクを送ります',
    'btn-send-reset': 'リセットメールを送信',
    'link-back-login': '← ログインに戻る',
    'alert-reset-fill': 'メールアドレスを入力してね',
    'toast-reset-sent': '登録済みのアドレスなら再設定メールを送信しました。メールをご確認ください',
    'reset-new-title': '新しいパスワードを設定してください',
    'label-new-password': '新しいパスワード',
    'label-new-password2': '新しいパスワード（確認）',
    'btn-update-password': 'パスワードを変更',
    'toast-password-updated': 'パスワードを変更しました！',
    'error-password-mismatch': 'パスワードが一致しません',
    'error-password-short': 'パスワードは6文字以上にしてください',
    'error-reset-expired': 'リンクの有効期限が切れています。もう一度リセットメールを送信してください',
    'btn-edit': '編集', 'btn-save': '保存',
    'aria-entries-page-size': '1ページの表示件数',
    'mascot-name-neko': 'ネコ', 'mascot-name-akita': 'アキタ', 'mascot-name-kuma': 'クマ',
    'mascot-picker-title': 'いっしょに学ぶ仲間',
    'mascot-locked': 'Lv.{n}で解放',
    'toast-mascot-changed': '{name}にかわりました',
    'aria-vocab-en': '英語の単語',
    'aria-vocab-photo': 'アイコンを選び直す:',
    'btn-photo-next': '別のアイコンにする',
    'btn-photo-clear': 'アイコンを外す',
    'photo-credit': 'アイコン:',
    'photo-loading': 'アイコンを探しています…',
    'photo-none': 'この単語に合うアイコンが見つかりませんでした',
    'photo-off': '設定でアイコンの表示をオフにしています',
    'toast-photo-cleared': 'アイコンを外しました',
    'aria-vocab-search': '単語帳を検索',
    'aria-situational-answer': '英文で答える',
    'aria-streak': '連続記録とレベルを見る',
    'page-size-10': '10件', 'page-size-20': '20件', 'page-size-50': '50件',
    'toast-update-ready': '新しいバージョンがあります。次回起動時に更新されます',
    'pref-vocab-images-label': '単語帳にアイコンを表示する',
    'pref-vocab-images-hint': 'オンにすると、登録した英単語がアイコン検索（Iconify）に送られます。中継は自前のサーバーが行います。',
    'error-ai-quota': '今日のAI利用が上限に達しました。また明日どうぞ',
    'error-tts': '音声を再生できませんでした',
    'error-srs': '学習記録を保存できませんでした: ',
    'error-load-entries': '日記を読み込めませんでした',
    'error-load-vocab': '単語帳を読み込めませんでした: ',
    'error-load-profile': '設定を読み込めませんでした: ',
    'error-onboarding-save': '設定を保存できませんでした。設定画面からあとで保存できます: ',
    'toast-onboarding-skipped': '設定はいつでも⚙から変更できます',
    'btn-onboarding-skip': 'あとで設定する',
    'boot-error-title': 'アプリを起動できませんでした',
    'boot-error-hint': '通信状況を確認して、もう一度お試しください。',
    'btn-retry': '再読み込み',
    'loading-correcting': 'AIが添削中…', 'loading-feedback': 'フィードバック生成中…',
    'fb-partial-fail': '添削文は表示できています。詳しい解説だけ取得できませんでした。',
    'fb-both-fail': '添削を取得できませんでした。',
    'btn-ai-retry': '🔁 もう一度添削する',
    'error-ai': 'AI添削エラー: ', 'error-save': '保存エラー: ', 'error-vocab': 'エラー: ',
    'toast-saved': '日記を保存しました！', 'toast-words-added': '件の単語を単語帳に追加。',
    'toast-word-note-added': 'メモを追加しました',
    'vocab-untested': '未テスト',
    'ph-vocab-search': '単語を検索…', 'vocab-no-results': '検索結果がありません',
    'quiz-complete': '🎉 完了！', 'quiz-rate': '正解率 ',
    'quiz-correct': '✓ 正解！「', 'quiz-wrong': '✗ 不正解。正解は「',
    'quiz-dir-en2jp': '英語 → 日本語', 'quiz-dir-jp2en': '日本語 → 英語', 'quiz-dir-listen': '🎧 聞いて和訳',
    'btn-quiz-listen': '🔊 もう一度聞く', 'quiz-streak-toast': '連続正解！',
    'mic-listening': '認識中…', 'btn-tts-playing': '🔊 再生中…', 'btn-tts-replay': '🔊 もう一度再生',
    'score-great': '🎉 すごい！ {score}% 一致 — ネイティブに近い発音です',
    'score-ok': '👍 {score}% 一致 — もう一度練習してみよう',
    'score-try': '💪 {score}% 一致 — ゆっくり音声を聞いてから再挑戦！',
    'feedback-lang': '日本語',
    'ai-corrections-label': '🔍 修正ポイント',
    'fb-good': '👍 良かった点', 'fb-improve': '📈 改善点', 'fb-vocab': '📚 調べた単語の使い方',
    'fb-unused': '🔖 今回は使わなかった単語',
    'fb-new-vocab': '📘 覚えておきたい表現',
    'btn-fb-vocab-add': '＋ 単語帳に入れる',
    'btn-fb-vocab-added': '✓ 単語帳にあります',
    'toast-fb-vocab-added': '単語帳に追加しました',
    'toast-fb-vocab-dup': 'この単語はすでに単語帳にあります',
    'btn-vocab-lookup': 'AIで調べる',
    'alert-vocab-lookup-empty': '英語か日本語のどちらかを入れてください',
    'label-word-alts': 'こうも言えます:',
    'type-grammar': '文法', 'type-vocabulary': '語彙', 'type-naturalness': '自然さ', 'type-spelling': 'スペル',
    'quiz-typo-note': '（スペルに注意！）',
    'word-feedback-hint': '赤い単語が認識されませんでした。もう一度挑戦！',
    // Onboarding / Settings preferences
    'onboarding-title': 'ようこそ！', 'onboarding-sub': 'あなたに合わせて学習をカスタマイズします',
    'pref-skill-label': '伸ばしたいスキル（複数選択可）',
    'skill-grammar': '文法', 'skill-vocabulary': '語彙', 'skill-naturalness': '表現・自然さ', 'skill-pronunciation': '発音',
    'pref-shadowing-label': 'シャドーイングレベル',
    'level-easy': 'Easy（10回）', 'level-normal': 'Normal（20回）', 'level-hard': 'Hard（50回）',
    'pref-auto-lookup-label': '単語のAI自動検索をオンにする',
    'btn-onboarding-start': 'はじめる →',
    'toast-prefs-saved': '設定を保存しました',
    // Categorized feedback
    'cat-grammar': '文法', 'cat-vocabulary': '語彙', 'cat-expression': '表現', 'cat-other': 'その他',
    // Shadowing gate
    'btn-shadow-skip': 'スキップして発音チェックへ',
    // Pronunciation tips
    'loading-pron-tips': '発音のヒントを生成中…', 'pron-tips-label': '💡 発音のヒント',
    // Vocab lookup
    'loading-vocab-lookup': 'AIで調べています…', 'error-vocab-lookup': '単語検索エラー: ',
    // Timeout
    'error-ai-timeout': '応答に時間がかかりすぎたため中断しました。もう一度お試しください',
    // AIの失敗。上流の生のエラー本文は出さず、できることが分かる文面にする。
    'ai-corrected-failed': '添削できませんでした。下はあなたが書いた英文のままです',
    'error-ai-no-credit': 'AIの利用枠が足りていません。管理者にお知らせください',
    'error-ai-bad-key': 'AIの設定に問題があります。管理者にお知らせください',
    'error-ai-busy': 'AIが混み合っています。少し時間をおいてもう一度お試しください',
    'error-ai-declined': 'この内容はAIが添削できませんでした。表現を変えてお試しください',
    'error-ai-failed': 'AIの応答を取得できませんでした。もう一度お試しください',
    // First pronunciation attempt
    'first-attempt-label': '📌 初回の結果',
    'first-attempt-score-label': '初回スコア: {score}%',
    'first-attempt-all-correct': 'すべて認識されました！',
    // Situational sentence practice
    'quiz-mode-flashcard': '単語テスト', 'quiz-mode-situational': '状況文で練習',
    'quiz-mode-diary': '日記から復習',
    // 記憶の育ち具合（Word Garden）
    'stage-seed': '芽が出たところ', 'stage-sprout': '双葉', 'stage-bud': 'つぼみ', 'stage-bloom': '満開',
    'review-next-label': '次の復習',
    'review-due-now': '今日', 'review-due-tomorrow': '明日', 'review-due-days': 'あと{n}日',
    'vocab-weak-chip': '苦手 {n}語',
    'quiz-weak-only': '苦手な{n}語だけ',
    'toast-weak-graduated': '「{word}」が苦手から卒業！🎉',
    // 日記から復習
    'diary-quiz-empty': 'AI添削まで終えた日記がまだありません<br>日記を書いて添削してもらおう',
    'dq-source': '{date} の日記より',
    'dq-kind-cloze': '空いているところに入る単語は？',
    'dq-kind-order': '正しい順に並べてみよう',
    'dq-jp-hint': 'そのとき書いたこと:',
    'dq-tap-words': '下の単語をタップして並べよう',
    'dq-pick-first': '単語を並べてから確認してね',
    'dq-finished': 'おつかれさま！{total}問中{ok}問正解',
    // ── 英語でひとりごと（Solo Talk） ──
    'solo-cta-title': '英語でひとりごと', 'solo-cta-sub': '5分から。英語だけで話してみよう',
    'solo-back': '← ホームへ',
    'solo-title': '英語でひとりごと', 'solo-sub': '英語だけで話し続ける時間をつくろう',
    'solo-unsupported': 'このブラウザは音声認識に対応していません。タイピングで参加できます。',
    'solo-duration-label': 'どれくらい話す？', 'solo-unit-min': '分',
    'solo-mode-label': 'モード',
    'solo-mode-solo': 'ひとりごと', 'solo-mode-solo-desc': 'お題が順番に出ます。AIは最後だけ。',
    'solo-mode-talk': 'コトラと会話', 'solo-mode-talk-desc': 'コトラが相槌と質問を返します。',
    'solo-soon': '準備中',
    'solo-pack-label': 'お題',
    'solo-pack-mixed': 'おまかせ', 'solo-pack-today': '今日の出来事', 'solo-pack-work': '仕事・勉強',
    'solo-pack-surroundings': '身のまわり実況', 'solo-pack-free': '自由（お題なし）',
    'solo-start': '▶ はじめる', 'solo-start-typing': '⌨️ タイピングで参加する',
    'solo-long-warning': '長時間モードの注意\n\n・画面が消えると音声認識が止まります。自動ロックをオフにしてください\n・電池を多く使います\n・認識が切れるたびに数語を取りこぼすことがあります\n・Androidでは再接続のたびに通知音が鳴る端末があります（ヘッドホン推奨）',
    'solo-long-ok': '了解',
    'solo-resume-text': '前回の{min}分セッションが途中で終了しています（約{words}語）。',
    'solo-resume-yes': 'レポートを作る', 'solo-resume-no': '破棄する',
    'solo-mic-listening': '🎙 聞いています', 'solo-mic-reconnecting': '⚠️ 再接続中…',
    'solo-mic-needs-tap': '⚠️ タップして再開', 'solo-mic-paused': '⏸ 一時停止中',
    'solo-mic-dead': '🚫 マイクが使えません', 'solo-mic-typing': '⌨️ タイピング',
    'solo-help-title': 'マイクで続けられません',
    'solo-help-no-api': 'このブラウザは音声認識に対応していません。iPhoneならSafari、パソコンならChromeをお試しください。',
    'solo-help-not-allowed-ios': 'Safariでマイクが許可されていません。アドレスバー左の「ぁあ」→「Webサイトの設定」→「マイク」→「許可」を選んでから、もう一度はじめてください。',
    'solo-help-not-allowed': 'ブラウザでマイクが許可されていません。アドレスバーのマイクのアイコンから許可し、もう一度はじめてください。',
    'solo-help-service-ios': 'iPhoneの音声入力がオフになっている可能性があります。設定 → 一般 → キーボード → 「音声入力」をオンにしてから、もう一度はじめてください。',
    'solo-help-service': '音声認識のサービスに接続できませんでした。通信状況を確かめて、もう一度はじめてください。',
    'solo-help-unknown': 'マイクを開始できませんでした。ページを再読み込みしてから、もう一度お試しください。',
    'solo-help-typing': 'このまま下のタイピング欄で続けられます。記録もレポートも同じように作られます。',
    'solo-tap-resume': '🎙 タップして続ける',
    'solo-another-prompt': '🔀 別のお題',
    'solo-count-words': '語数', 'solo-count-filler': 'filler',
    'solo-pause': '⏸ 一時停止', 'solo-resume': '▶ 再開',
    'solo-typing-toggle': '⌨️ タイピング', 'solo-typing-add': '＋ 追加',
    'solo-typing-label': '英語で書く', 'solo-typing-ph': '英語で書いてみよう…',
    'solo-finish': '終了してレポート',
    'solo-auto-paused': 'アプリを離れたので一時停止しました',
    'solo-wakelock-hint': '画面が消えないよう、自動ロックをオフにしてください',
    'solo-processing-1': '文字起こしを整えています…', 'solo-processing-2': '表現をチェック中…',
    'solo-processing-3': 'レポートをまとめています…',
    'solo-too-short': 'ちょっと短かったにゃ。もう少し話すとレポートが作れるよ',
    'solo-report-limit': '今日のレポート作成は上限に達しました。記録だけ保存します',
    'solo-report-failed': 'レポートを作れませんでした（記録は保存されています）: ',
    'solo-save-failed': '記録を保存できませんでした: ',
    'solo-report-missing': 'レポートは作れませんでしたが、話した内容は保存されています。',
    'solo-report-headline': '{min}分、英語だけで話しきった！',
    'solo-score-fluency': '流暢さ', 'solo-score-variety': '語彙の幅', 'solo-score-accuracy': '正確さ',
    'solo-asr-disclaimer': '音声認識の聞き間違いが含まれることがあります。心当たりのない指摘は無視してOK。',
    'solo-good-title': 'よかった表現', 'solo-fix-title': '直したい表現',
    'solo-maybe-misheard': 'もしかしたら聞き間違いかも（{n}件）',
    'solo-upgrade-title': 'もっと自然に言うなら', 'solo-vocab-title': '単語帳に追加',
    'solo-vocab-add': '＋ まとめて単語帳に追加',
    'solo-vocab-added': '{n}語を単語帳に追加！明日のテストに出るにゃ',
    'solo-vocab-none-added': 'すべて登録済みでした',
    'solo-used-vocab': '単語帳の語が会話で使えていました: {words}',
    'solo-next-title': '次回のテーマ', 'solo-show-transcript': '全文を見る',
    'solo-report-close': 'ホームへ',
    'warn-vocab-no-image-column': 'アイコン用の列が未作成のため、アイコンなしで保存しました（単語は記録されています）',
    'solo-list-empty': 'まだひとりごとの記録がありません',
    'solo-list-sessions': '回数', 'solo-list-total': '合計',
    'solo-list-no-report': 'レポートなし',
    'solo-load-failed': 'セッションを読み込めませんでした',
    'badge-solo-first': 'はじめてのひとりごと',
    'badge-solo-30min': '30分ノンストップ',
    'badge-solo-total-300': '累計5時間スピーキング',
    // コトラの週報
    'weekly-title': 'コトラの週報',
    'weekly-cta': '先週のレポートができたよ',
    'weekly-open': '📮 先週の週報を見る',
    'weekly-close': '今週もがんばる 🔥',
    'weekly-headline': '先週は{n}日書けたにゃ！',
    'weekly-stat-days': '書いた日',
    'weekly-stat-words': '新しい単語',
    'weekly-stat-pron': '発音ベスト',
    'weekly-stat-run': '連続で書けた',
    'weekly-unit-days': '日',
    'weekly-unit-words': '語',
    'weekly-unit-score': '点',
    'weekly-highlight': 'この文、良かったにゃ',
    'btn-close': '閉じる',
    'situational-target-label': '使う単語', 'situational-or': 'または英語でタイピング',
    'ph-situational-answer': 'ここに英語で回答…', 'btn-situational-grade': 'AI採点',
    'btn-situational-next': '次の問題へ →',
    'loading-situational': 'AIがシチュエーションを作成中…', 'loading-situational-grading': 'AIが採点中…',
    'situational-correct': '✓ よくできました！', 'situational-incorrect': '✗ もう少し！下の添削を見てみよう',
    // Confirm modal / toasts
    'confirm-delete-word': 'この単語を削除しますか？', 'btn-delete': '削除', 'toast-word-deleted': '単語を削除しました',
    // Streak / progress
    'streak-title': '現在{current}日連続。最長記録は{longest}日', 'streak-title-zero': '今日書いて連続記録をはじめよう',
    'entries-view-list': '一覧', 'entries-view-calendar': 'カレンダー', 'entries-view-stats': '統計', 'entries-view-speaking': 'スピーキング',
    'stats-diary-trend': '日記数（週次）', 'stats-vocab-trend': '単語帳の登録数推移',
    'stats-pron-trend': '発音スコア（初回）の推移', 'stats-accuracy': '単語テストの正答率',
    'stats-category': 'カテゴリ別の指摘回数', 'stats-entries-suffix': '件', 'stats-words-suffix': '語',
    'stats-empty': 'データが増えてくるとここにグラフが表示されます',
    // Mascot「コトラ」
    'mascot-modal-title': 'コトラ', 'mascot-level-label': 'Lv.{level}',
    'mascot-next-level': 'あと{xp}XPでレベルアップ', 'mascot-badges-title': '実績バッジ',
    'mascot-stage-kitten': '子猫', 'mascot-stage-young': '若猫', 'mascot-stage-adult': '貫禄のある大人猫',
    'badge-first-entry': 'はじめての日記', 'badge-streak-3': '3日連続',
    'badge-streak-7': '7日連続', 'badge-streak-30': '30日連続',
    'badge-vocab-50': '単語50語登録', 'badge-vocab-100': '単語100語登録',
    'badge-pronunciation-90': '発音スコア90%達成',
    'toast-levelup': '🎉 レベル{level}になりました！', 'toast-badge-earned': '🏅「{badge}」を獲得しました！',
    // Home
    'nav-home': 'ホーム',
    'home-greeting-morning': 'おはよう！', 'home-greeting-afternoon': 'こんにちは！', 'home-greeting-evening': 'おかえり！',
    'home-sub': '今日も英語で書いてみよう',
    'home-missions-title': '今日のミッション',
    'mission-diary': '今日の日記を書く', 'mission-review': '単語を復習する（{count}語）',
    'mission-review-none': '復習する単語はなし', 'mission-quiz': 'クイズに挑戦する',
    'mission-done-chip': 'クリア！',
  },
  en: {
    'setup-title': 'English Diary', 'setup-sub': 'Please log in',
    'label-email': 'Email', 'label-password': 'Password',
    'btn-start': 'Log in →',
    'hint-keys': 'Log in with the email address you were invited with',
    'btn-logout': 'Log out', 'settings-account-label': 'Logged in as',
    'app-title': 'English Diary', 'nav-diary': 'Diary', 'nav-entries': 'History', 'nav-vocab': 'Vocabulary', 'nav-quiz': 'Quiz',
    'step1-title': 'Write today\'s diary in your native language',
    'step2-title': 'Try translating it into English (1st attempt)',
    'step3-title': 'Note down words you didn\'t know',
    'step3-hint': 'Write down words you couldn\'t translate or weren\'t sure about',
    'step4-title': 'Look them up and re-translate (2nd attempt)',
    'step5-title': 'AI Correction', 'step6-title': 'Pronunciation Check',
    'ph-diary-jp': 'Write in your native language...', 'ph-word-jp': 'Word in your language', 'ph-word-en': 'English (look it up)',
    'ph-word-note': 'Note / explanation (optional)', 'ph-word-note-add': 'Note down a word you don\'t know in English…',
    'btn-word-note-add': '+ Note',
    'btn-next': 'Next →', 'btn-step4-next': 'Next after looking up →',
    'btn-ai': 'Get AI Correction →', 'btn-shadow': 'Next after shadowing →',
    'btn-save-diary': '💾 Save Diary', 'btn-add-word': '+ Add',
    'btn-tts': '🔊 Play Audio', 'tts-hint': 'Try shadowing after listening',
    'btn-hear-target': '🔊 Listen again',
    'ai-corrected-label': '✨ Corrected English', 'ai-feedback-label': '📝 Feedback',
    'target-label': 'Target sentence', 'mic-label': 'Tap to speak',
    'speech-recognized': 'Recognized speech', 'entries-title': 'Past Entries',
    'ph-entries-search': 'Search diary entries…', 'btn-prev': 'Prev', 'btn-next-page': 'Next',
    'entries-empty': 'No diary entries yet', 'entries-no-results': 'No matching entries',
    'btn-back-entries': '← Back to history', 'btn-back-step': '← Back',
    'ph-v-jp': 'Translation', 'ph-v-note': 'Note (optional)', 'btn-vocab-add': 'Add',
    'btn-vocab-add-open': '+ Add a word', 'btn-vocab-add-close': '✕ Close',
    'vocab-count-label': '{n} words',
    'vocab-empty-text': 'Your vocabulary is empty<br>Write a diary to add words',
    'quiz-empty': 'Add words to your vocabulary first',
    'stat-ok': 'Correct', 'stat-ng': 'Wrong', 'stat-left': 'Left', 'stat-streak': 'Streak',
    'btn-hint': 'Show hint', 'btn-hint-hide': 'Hide hint',
    'ph-quiz': 'Type your answer…', 'btn-check': 'Check', 'btn-skip': 'Skip',
    'btn-restart': '🔄 Restart', 'settings-title': 'Settings',
    'btn-cancel': 'Cancel', 'btn-settings-save': 'Save',
    'modal-jp-label': '🌏 Original', 'modal-en1-label': '✍️ My Translation (1st)',
    'modal-en2-label': '✍️ My Translation (2nd)', 'modal-corrected-label': '✨ AI Corrected',
    'modal-hear': '🔊 Listen again', 'modal-pronounce-label': '🎤 Pronunciation Check',
    // Dynamic
    'alert-write-jp': 'Please write today\'s diary entry first',
    'alert-write-en2': 'Please write your 2nd translation first',
    'alert-write-before-save': 'Please write your diary before saving',
    'alert-vocab-fill': 'Please fill in both English and translation',
    'alert-no-speech': 'Speech recognition is not supported. Please use Chrome or Safari.',
    'alert-auth-error': 'You need to be logged in. Please log in again.',
    'alert-login-fill': 'Please enter your email and password',
    'link-forgot': 'Forgot your password?',
    'reset-desc': 'We\'ll send a password reset link to your registered email address',
    'btn-send-reset': 'Send reset email',
    'link-back-login': '← Back to login',
    'alert-reset-fill': 'Please enter your email address',
    'toast-reset-sent': 'If the address is registered, a reset email has been sent. Please check your inbox',
    'reset-new-title': 'Set a new password',
    'label-new-password': 'New password',
    'label-new-password2': 'New password (confirm)',
    'btn-update-password': 'Update password',
    'toast-password-updated': 'Password updated!',
    'error-password-mismatch': 'Passwords do not match',
    'error-password-short': 'Password must be at least 6 characters',
    'error-reset-expired': 'This link has expired. Please request a new reset email',
    'btn-edit': 'Edit', 'btn-save': 'Save',
    'aria-entries-page-size': 'Entries per page',
    'mascot-name-neko': 'Neko', 'mascot-name-akita': 'Akita', 'mascot-name-kuma': 'Kuma',
    'mascot-picker-title': 'Your study buddy',
    'mascot-locked': 'Unlocks at Lv.{n}',
    'toast-mascot-changed': 'Switched to {name}',
    'aria-vocab-en': 'Word in English',
    'aria-vocab-photo': 'Change the icon for',
    'btn-photo-next': 'Try another icon',
    'btn-photo-clear': 'Remove icon',
    'photo-credit': 'Icon:',
    'photo-loading': 'Looking for an icon…',
    'photo-none': 'No matching icon was found for this word',
    'photo-off': 'Icons are turned off in settings',
    'toast-photo-cleared': 'Icon removed',
    'aria-vocab-search': 'Search your word list',
    'aria-situational-answer': 'Answer in English',
    'aria-streak': 'View your streak and level',
    'page-size-10': '10', 'page-size-20': '20', 'page-size-50': '50',
    'toast-update-ready': 'A new version is ready. It will apply next time you open the app',
    'pref-vocab-images-label': 'Show icons in the word list',
    'pref-vocab-images-hint': 'When on, the English words you save are sent to an icon search (Iconify). Our own server relays the request.',
    'error-ai-quota': "You've reached today's AI limit. See you tomorrow!",
    'error-tts': "Couldn't play the audio",
    'error-srs': "Couldn't save your progress: ",
    'error-load-entries': "Couldn't load your diaries",
    'error-load-vocab': "Couldn't load your word list: ",
    'error-load-profile': "Couldn't load your settings: ",
    'error-onboarding-save': "Couldn't save your settings. You can save them later from Settings: ",
    'toast-onboarding-skipped': 'You can change these any time from ⚙',
    'btn-onboarding-skip': 'Set up later',
    'boot-error-title': "Couldn't start the app",
    'boot-error-hint': 'Check your connection and try again.',
    'btn-retry': 'Reload',
    'loading-correcting': 'AI is correcting…', 'loading-feedback': 'Generating feedback…',
    'fb-partial-fail': 'Your corrected text is ready, but the detailed explanation could not be fetched.',
    'fb-both-fail': 'Could not get the correction.',
    'btn-ai-retry': '🔁 Try correcting again',
    'error-ai': 'AI correction error: ', 'error-save': 'Save error: ', 'error-vocab': 'Error: ',
    'toast-saved': 'Diary saved!', 'toast-words-added': ' words added to vocabulary.',
    'toast-word-note-added': 'Note added',
    'vocab-untested': 'New',
    'ph-vocab-search': 'Search vocabulary…', 'vocab-no-results': 'No matching words',
    'quiz-complete': '🎉 Done!', 'quiz-rate': 'Score: ',
    'quiz-correct': '✓ Correct! "', 'quiz-wrong': '✗ Wrong. Answer: "',
    'quiz-dir-en2jp': 'English → Translation', 'quiz-dir-jp2en': 'Translation → English', 'quiz-dir-listen': '🎧 Listen & translate',
    'btn-quiz-listen': '🔊 Play again', 'quiz-streak-toast': 'in a row!',
    'mic-listening': 'Listening…', 'btn-tts-playing': '🔊 Playing…', 'btn-tts-replay': '🔊 Play again',
    'score-great': '🎉 Excellent! {score}% match — Near-native pronunciation!',
    'score-ok': '👍 {score}% match — Keep practicing!',
    'score-try': '💪 {score}% match — Listen again and try once more!',
    'feedback-lang': 'English',
    'ai-corrections-label': '🔍 Corrections',
    'fb-good': '👍 What you did well', 'fb-improve': '📈 Improvements', 'fb-vocab': '📚 Vocabulary usage',
    'fb-unused': '🔖 Words left out this time',
    'fb-new-vocab': '📘 Worth remembering',
    'btn-fb-vocab-add': '＋ Add to vocabulary',
    'btn-fb-vocab-added': '✓ In your vocabulary',
    'toast-fb-vocab-added': 'Added to your vocabulary',
    'toast-fb-vocab-dup': 'This word is already in your vocabulary',
    'btn-vocab-lookup': 'Look up with AI',
    'alert-vocab-lookup-empty': 'Enter either the English or the translation',
    'label-word-alts': 'You could also say:',
    'type-grammar': 'Grammar', 'type-vocabulary': 'Vocabulary', 'type-naturalness': 'Naturalness', 'type-spelling': 'Spelling',
    'quiz-typo-note': ' (watch the spelling!)',
    'word-feedback-hint': 'Red words were not recognized. Try again!',
    // Onboarding / Settings preferences
    'onboarding-title': 'Welcome!', 'onboarding-sub': "Let's personalize your learning",
    'pref-skill-label': 'Skills to focus on (choose any)',
    'skill-grammar': 'Grammar', 'skill-vocabulary': 'Vocabulary', 'skill-naturalness': 'Expression & naturalness', 'skill-pronunciation': 'Pronunciation',
    'pref-shadowing-label': 'Shadowing level',
    'level-easy': 'Easy (10 reps)', 'level-normal': 'Normal (20 reps)', 'level-hard': 'Hard (50 reps)',
    'pref-auto-lookup-label': 'Turn on AI auto word lookup',
    'btn-onboarding-start': 'Get started →',
    'toast-prefs-saved': 'Settings saved',
    // Categorized feedback
    'cat-grammar': 'Grammar', 'cat-vocabulary': 'Vocabulary', 'cat-expression': 'Expression', 'cat-other': 'Other',
    // Shadowing gate
    'btn-shadow-skip': 'Skip to pronunciation check',
    // Pronunciation tips
    'loading-pron-tips': 'Generating pronunciation tips…', 'pron-tips-label': '💡 Pronunciation tips',
    // Vocab lookup
    'loading-vocab-lookup': 'Looking up with AI…', 'error-vocab-lookup': 'Lookup error: ',
    // Timeout
    'error-ai-timeout': 'Timed out — please try again',
    // AIの失敗。上流の生のエラー本文は出さず、できることが分かる文面にする。
    'ai-corrected-failed': 'Could not correct this. Below is your own English, unchanged',
    'error-ai-no-credit': 'The AI quota has run out. Please let the administrator know',
    'error-ai-bad-key': 'The AI is misconfigured. Please let the administrator know',
    'error-ai-busy': 'The AI is busy right now — please try again in a moment',
    'error-ai-declined': 'The AI could not work with this text. Try rewording it',
    'error-ai-failed': 'Could not get a response from the AI — please try again',
    // First pronunciation attempt
    'first-attempt-label': '📌 First attempt',
    'first-attempt-score-label': 'First attempt: {score}%',
    'first-attempt-all-correct': 'All words recognized!',
    // Situational sentence practice
    'quiz-mode-flashcard': 'Word Quiz', 'quiz-mode-situational': 'Situational Practice',
    'quiz-mode-diary': 'From Your Diary',
    // 記憶の育ち具合（Word Garden）
    'stage-seed': 'Just sprouted', 'stage-sprout': 'Growing', 'stage-bud': 'Budding', 'stage-bloom': 'In full bloom',
    'review-next-label': 'Next review',
    'review-due-now': 'today', 'review-due-tomorrow': 'tomorrow', 'review-due-days': 'in {n} days',
    'vocab-weak-chip': '{n} tricky',
    'quiz-weak-only': 'Only my {n} tricky words',
    'toast-weak-graduated': '"{word}" is no longer tricky! 🎉',
    // 日記から復習
    'diary-quiz-empty': "You don't have any AI-corrected diaries yet<br>Write one and get it corrected",
    'dq-source': 'From your diary on {date}',
    'dq-kind-cloze': 'Which word fills the blank?',
    'dq-kind-order': 'Put the words in the right order',
    'dq-jp-hint': 'What you wrote:',
    'dq-tap-words': 'Tap the words below to build the sentence',
    'dq-pick-first': 'Build the sentence first',
    'dq-finished': 'Nice work! {ok} out of {total} correct',
    // ── 英語でひとりごと（Solo Talk） ──
    'solo-cta-title': 'Talk to yourself in English', 'solo-cta-sub': 'Start with 5 minutes. English only.',
    'solo-back': '← Home',
    'solo-title': 'Solo English', 'solo-sub': 'Make time to keep speaking English',
    'solo-unsupported': "This browser doesn't support speech recognition. You can join by typing.",
    'solo-duration-label': 'How long?', 'solo-unit-min': 'min',
    'solo-mode-label': 'Mode',
    'solo-mode-solo': 'Solo talk', 'solo-mode-solo-desc': 'Prompts appear one by one. AI only at the end.',
    'solo-mode-talk': 'Chat with Kotora', 'solo-mode-talk-desc': 'Kotora reacts and asks questions.',
    'solo-soon': 'Coming soon',
    'solo-pack-label': 'Prompts',
    'solo-pack-mixed': 'Surprise me', 'solo-pack-today': 'Today', 'solo-pack-work': 'Work & study',
    'solo-pack-surroundings': 'Around you', 'solo-pack-free': 'Free (no prompts)',
    'solo-start': '▶ Start', 'solo-start-typing': '⌨️ Join by typing',
    'solo-long-warning': 'Before a long session\n\n• Recognition stops when the screen turns off. Disable auto-lock\n• It uses a lot of battery\n• A few words may be lost each time recognition reconnects\n• Some Android phones play a sound on every reconnect (headphones recommended)',
    'solo-long-ok': 'Got it',
    'solo-resume-text': 'Your last {min}-minute session ended early (about {words} words).',
    'solo-resume-yes': 'Make the report', 'solo-resume-no': 'Discard',
    'solo-mic-listening': '🎙 Listening', 'solo-mic-reconnecting': '⚠️ Reconnecting…',
    'solo-mic-needs-tap': '⚠️ Tap to resume', 'solo-mic-paused': '⏸ Paused',
    'solo-mic-dead': '🚫 Mic unavailable', 'solo-mic-typing': '⌨️ Typing',
    'solo-help-title': 'Can\'t continue with the mic',
    'solo-help-no-api': 'This browser does not support speech recognition. Try Safari on iPhone, or Chrome on a computer.',
    'solo-help-not-allowed-ios': 'Safari does not have microphone access. Tap "ぁあ" in the address bar → Website Settings → Microphone → Allow, then start again.',
    'solo-help-not-allowed': 'The browser does not have microphone access. Allow it from the microphone icon in the address bar, then start again.',
    'solo-help-service-ios': 'Dictation may be turned off on your iPhone. Go to Settings → General → Keyboard → Dictation and turn it on, then start again.',
    'solo-help-service': 'Could not reach the speech recognition service. Check your connection and start again.',
    'solo-help-unknown': 'The microphone could not start. Reload the page and try again.',
    'solo-help-typing': 'You can keep going with the typing box below. The session and report work the same way.',
    'solo-tap-resume': '🎙 Tap to continue',
    'solo-another-prompt': '🔀 Another prompt',
    'solo-count-words': 'words', 'solo-count-filler': 'filler',
    'solo-pause': '⏸ Pause', 'solo-resume': '▶ Resume',
    'solo-typing-toggle': '⌨️ Type', 'solo-typing-add': '+ Add',
    'solo-typing-label': 'Write in English', 'solo-typing-ph': 'Write in English…',
    'solo-finish': 'Finish & get report',
    'solo-auto-paused': 'Paused because you left the app',
    'solo-wakelock-hint': 'Turn off auto-lock so the screen stays on',
    'solo-processing-1': 'Tidying up the transcript…', 'solo-processing-2': 'Checking your expressions…',
    'solo-processing-3': 'Writing your report…',
    'solo-too-short': 'That was a bit short. Talk a little longer and I can write a report',
    'solo-report-limit': "You've hit today's report limit. Saving the session only",
    'solo-report-failed': "Couldn't create the report (your session is saved): ",
    'solo-save-failed': "Couldn't save the session: ",
    'solo-report-missing': "The report couldn't be created, but what you said has been saved.",
    'solo-report-headline': 'You spoke English for {min} minutes straight!',
    'solo-score-fluency': 'Fluency', 'solo-score-variety': 'Vocabulary range', 'solo-score-accuracy': 'Accuracy',
    'solo-asr-disclaimer': "Speech recognition can mishear you. Feel free to ignore anything that doesn't ring true.",
    'solo-good-title': 'Nice expressions', 'solo-fix-title': 'Worth fixing',
    'solo-maybe-misheard': 'Possibly misheard ({n})',
    'solo-upgrade-title': 'More natural ways to say it', 'solo-vocab-title': 'Add to your word list',
    'solo-vocab-add': '+ Add all to word list',
    'solo-vocab-added': 'Added {n} words! They will show up in tomorrow\'s quiz',
    'solo-vocab-none-added': 'All of them were already saved',
    'solo-used-vocab': 'You used these words from your list: {words}',
    'solo-next-title': 'Focus for next time', 'solo-show-transcript': 'Show full transcript',
    'solo-report-close': 'Home',
    'warn-vocab-no-image-column': 'The icon column is missing, so the word was saved without one',
    'solo-list-empty': 'No solo sessions yet',
    'solo-list-sessions': 'Sessions', 'solo-list-total': 'Total',
    'solo-list-no-report': 'no report',
    'solo-load-failed': "Couldn't load that session",
    'badge-solo-first': 'First solo talk',
    'badge-solo-30min': '30 minutes non-stop',
    'badge-solo-total-300': '5 hours of speaking',
    // コトラの週報
    'weekly-title': "Kotora's Weekly Report",
    'weekly-cta': "Last week's report is ready",
    'weekly-open': "📮 See last week's report",
    'weekly-close': "Let's go this week 🔥",
    'weekly-headline': 'You wrote on {n} days last week!',
    'weekly-stat-days': 'Days written',
    'weekly-stat-words': 'New words',
    'weekly-stat-pron': 'Best pronunciation',
    'weekly-stat-run': 'Longest run',
    'weekly-unit-days': 'days',
    'weekly-unit-words': 'words',
    'weekly-unit-score': 'points',
    'weekly-highlight': 'I liked this sentence',
    'btn-close': 'Close',
    'situational-target-label': 'Words to use', 'situational-or': 'or type your answer in English',
    'ph-situational-answer': 'Type your English answer…', 'btn-situational-grade': 'AI Grade',
    'btn-situational-next': 'Next question →',
    'loading-situational': 'AI is creating a scenario…', 'loading-situational-grading': 'AI is grading…',
    'situational-correct': '✓ Well done!', 'situational-incorrect': '✗ Almost — check the correction below',
    // Confirm modal / toasts
    'confirm-delete-word': 'Delete this word?', 'btn-delete': 'Delete', 'toast-word-deleted': 'Word deleted',
    // Streak / progress
    'streak-title': '{current}-day streak. Longest: {longest} days', 'streak-title-zero': 'Write today to start a streak',
    'entries-view-list': 'List', 'entries-view-calendar': 'Calendar', 'entries-view-stats': 'Stats', 'entries-view-speaking': 'Speaking',
    'stats-diary-trend': 'Entries per week', 'stats-vocab-trend': 'Vocabulary growth',
    'stats-pron-trend': 'Pronunciation score (first attempt)', 'stats-accuracy': 'Word quiz accuracy',
    'stats-category': 'Feedback by category', 'stats-entries-suffix': ' entries', 'stats-words-suffix': ' words',
    'stats-empty': 'Charts will appear here as you build up more data',
    // Mascot "Kotora"
    'mascot-modal-title': 'Kotora', 'mascot-level-label': 'Lv.{level}',
    'mascot-next-level': '{xp} XP to next level', 'mascot-badges-title': 'Badges',
    'mascot-stage-kitten': 'Kitten', 'mascot-stage-young': 'Young cat', 'mascot-stage-adult': 'Dignified adult cat',
    'badge-first-entry': 'First entry', 'badge-streak-3': '3-day streak',
    'badge-streak-7': '7-day streak', 'badge-streak-30': '30-day streak',
    'badge-vocab-50': '50 words registered', 'badge-vocab-100': '100 words registered',
    'badge-pronunciation-90': '90%+ pronunciation score',
    'toast-levelup': '🎉 Reached level {level}!', 'toast-badge-earned': '🏅 Earned "{badge}"!',
    // Home
    'nav-home': 'Home',
    'home-greeting-morning': 'Good morning!', 'home-greeting-afternoon': 'Hello!', 'home-greeting-evening': 'Welcome back!',
    'home-sub': "Let's write in English today",
    'home-missions-title': "Today's Missions",
    'mission-diary': "Write today's diary", 'mission-review': 'Review words ({count})',
    'mission-review-none': 'No words due for review', 'mission-quiz': 'Try a quiz',
    'mission-done-chip': 'Done!',
  }
};

// ── Utils ─────────────────────────────────────────────────────────────────
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// 添削文のうち「自分で調べた単語」が使われた箇所を <mark> で囲う。
// どの文字列が該当するかはAIに返させる（used_words）。クライアント側で探すと
// improve と調べて improving と書かれた場合に拾えないため。
// AIの言うことは信じない: corrected に無い文字列は黙って捨てる。
function highlightUsedWords(text, usedWords) {
  const plain = String(text || '');
  const words = (usedWords || []).filter(w => typeof w === 'string' && w.trim());
  if (!words.length) return escapeHtml(plain);

  // 長い語から先に場所を押さえる（短い語が長い語の一部を食わないように）
  const ranges = [];
  const taken = i => ranges.some(r => i < r.end && i + 1 > r.start);
  [...words].sort((a, b) => b.length - a.length).forEach(w => {
    const at = plain.toLowerCase().indexOf(w.toLowerCase());  // 同じ語は最初の1回だけ
    if (at < 0) return;
    const end = at + w.length;
    if (ranges.some(r => at < r.end && end > r.start) || taken(at)) return;
    ranges.push({ start: at, end });
  });
  if (!ranges.length) return escapeHtml(plain);

  ranges.sort((a, b) => a.start - b.start);
  let html = '';
  let cursor = 0;
  ranges.forEach(r => {
    html += escapeHtml(plain.slice(cursor, r.start));
    html += '<mark class="used-word">' + escapeHtml(plain.slice(r.start, r.end)) + '</mark>';
    cursor = r.end;
  });
  return html + escapeHtml(plain.slice(cursor));
}

// Damerau-Levenshtein（隣接文字の入れ替えも距離1と数える）
function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
    }
    prev2 = prev; prev = cur;
  }
  return prev[n];
}

function getLang() { return LS.get('lang') || 'ja'; }
function t(key) { return (TRANSLATIONS[getLang()] || TRANSLATIONS.ja)[key] || TRANSLATIONS.ja[key] || key; }

function applyLang() {
  const lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    el.innerHTML = t(el.getAttribute('data-i18n-html'));
  });
  // 見出しやプレースホルダしか手がかりが無い入力欄・アイコンボタン向け。
  // title属性も翻訳対象にする（従来は日本語がベタ書きのままだった）
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.title = t(el.getAttribute('data-i18n-title'));
  });
  const langBtn = document.getElementById('lang-btn');
  if (langBtn) langBtn.textContent = lang === 'ja' ? 'EN' : 'JA';
  document.documentElement.lang = lang === 'ja' ? 'ja' : 'en';
}

function toggleLang() {
  LS.set('lang', getLang() === 'ja' ? 'en' : 'ja');
  applyLang();
  const homeTab = document.getElementById('tab-home');
  if (currentUserId && homeTab && homeTab.classList.contains('active')) renderHome();
}

// ── Supabase ──────────────────────────────────────────────────────────────
let sb = null;
function initSB() {
  sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// ── Boot / Auth ───────────────────────────────────────────────────────────
async function enterApp(session) {
  currentUserId = session.user.id;
  currentUserEmail = session.user.email || '';
  document.getElementById('setup-screen').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  setDateLabel();
  await loadProfile();
  await Promise.all([loadEntries(), renderVocab(), loadEntriesMeta(), loadSoloMeta()]);
  initQuizTab();
  refreshProgressUI();
  switchTab('home');
  if (!currentProfile.onboarding_completed) openOnboarding();
}

// ── Profile / Preferences ────────────────────────────────────────────────
function defaultProfile() {
  return { user_id: currentUserId, onboarding_completed: false, skill_focus: [], shadowing_level: 'normal', auto_vocab_lookup: false };
}

async function loadProfile() {
  const { data, error } = await sb.from('profiles').select('*').eq('user_id', currentUserId).maybeSingle();
  // profilesテーブルが無い・権限が無い場合でも既定値でアプリは使えるようにし、
  // 原因が分かるようにトーストだけ出す（黙って握り潰すと調査できない）
  if (error) showToast(t('error-load-profile') + error.message, 'warn');
  currentProfile = data || defaultProfile();
}

function collectPreferenceForm(prefix) {
  const skill_focus = Array.from(document.querySelectorAll(`.${prefix}-skill:checked`)).map(el => el.value);
  const shadowingEl = document.querySelector(`input[name="${prefix}-shadowing"]:checked`);
  return {
    user_id: currentUserId,
    onboarding_completed: true,
    skill_focus,
    shadowing_level: shadowingEl ? shadowingEl.value : 'normal',
    auto_vocab_lookup: !!document.getElementById(`${prefix}-auto-lookup`).checked,
    updated_at: new Date().toISOString(),
  };
}

// 写真の表示は端末ごとの設定なのでprofilesには入れず、ここで保存する
function saveVocabImagePref(prefix) {
  const el = document.getElementById(`${prefix}-vocab-images`);
  if (el) setVocabImagesEnabled(el.checked);
}

function openOnboarding() {
  // 設定は任意なのでEscapeで閉じられてよい（閉じられないと詰む不具合があった）
  openModal('onboarding-modal');
}

async function completeOnboarding() {
  const payload = collectPreferenceForm('onboarding');
  saveVocabImagePref('onboarding');
  const { error } = await sb.from('profiles').upsert(payload, { onConflict: 'user_id' });
  // 保存に失敗してもモーダルは閉じる。閉じられないとアプリ全体が操作不能になるため、
  // 選択内容はメモリ上のプロフィールにだけ反映し、設定画面から再保存できる状態にする。
  currentProfile = payload;
  closeModal('onboarding-modal');
  if (error) showToast(t('error-onboarding-save') + error.message, 'error');
}

// オンボーディングを保存せずに閉じる。既定のプロフィールのままアプリを使い始められる。
function skipOnboarding() {
  closeModal('onboarding-modal');
  showToast(t('toast-onboarding-skipped'), 'info');
}

function populateSettingsPreferences(profile) {
  document.querySelectorAll('.settings-skill').forEach(el => {
    el.checked = (profile.skill_focus || []).includes(el.value);
  });
  document.querySelectorAll('input[name="settings-shadowing"]').forEach(el => {
    el.checked = el.value === (profile.shadowing_level || 'normal');
  });
  document.getElementById('settings-auto-lookup').checked = !!profile.auto_vocab_lookup;
  document.getElementById('settings-vocab-images').checked = vocabImagesEnabled();
}

async function savePreferences() {
  const payload = collectPreferenceForm('settings');
  saveVocabImagePref('settings');
  const { error } = await sb.from('profiles').upsert(payload, { onConflict: 'user_id' });
  if (error) { showToast(t('error-save') + error.message, 'error'); return; }
  currentProfile = payload;
  filterAndRenderVocab();
  showToast(t('toast-prefs-saved'), 'success');
}

function showLogin() {
  currentUserId = null;
  currentUserEmail = '';
  document.getElementById('app').style.display = 'none';
  document.getElementById('setup-screen').style.display = 'flex';
  setSetupView('login-view');
}

// ── パスワードリセット ────────────────────────────────────────────────────
function setSetupView(id) {
  ['login-view', 'reset-request-view', 'reset-update-view', 'boot-error-view'].forEach(v => {
    const el = document.getElementById(v);
    if (el) el.style.display = v === id ? 'block' : 'none';
  });
}

function showLoginView() { setSetupView('login-view'); }

// 起動時に例外が出た場合の避難先。これが無いとログイン画面もアプリ本体も
// display:none のままになり、画面が真っ白のまま操作不能になる。
function showBootError(err) {
  document.getElementById('app').style.display = 'none';
  document.getElementById('setup-screen').style.display = 'flex';
  const detail = document.getElementById('boot-error-detail');
  if (detail) detail.textContent = err && err.message ? err.message : String(err || '');
  setSetupView('boot-error-view');
}

function showResetRequestView() {
  const loginEmail = document.getElementById('s-email').value.trim();
  if (loginEmail) document.getElementById('reset-email').value = loginEmail;
  document.getElementById('reset-error').textContent = '';
  setSetupView('reset-request-view');
}

function showPasswordUpdateView() {
  document.getElementById('app').style.display = 'none';
  document.getElementById('setup-screen').style.display = 'flex';
  setSetupView('reset-update-view');
}

async function requestPasswordReset() {
  const email = document.getElementById('reset-email').value.trim();
  const errEl = document.getElementById('reset-error');
  errEl.textContent = '';
  if (!email) { errEl.textContent = t('alert-reset-fill'); return; }
  // 成否を出し分けるとアドレスの登録有無が推測できてしまうため、常に中立メッセージを出す
  await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  showToast(t('toast-reset-sent'), 'success');
  showLoginView();
}

async function submitNewPassword() {
  const pw    = document.getElementById('reset-new-password').value;
  const pw2   = document.getElementById('reset-new-password2').value;
  const errEl = document.getElementById('reset-update-error');
  errEl.textContent = '';
  if (pw.length < 6) { errEl.textContent = t('error-password-short'); return; }
  if (pw !== pw2)    { errEl.textContent = t('error-password-mismatch'); return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) { errEl.textContent = error.message; return; }
  showToast(t('toast-password-updated'), 'success');
  const { data: { session } } = await sb.auth.getSession();
  if (session) { await enterApp(session); } else { showLogin(); }
}

// ── Service Worker（ホーム画面に追加・オフライン起動） ────────────────────
// file:// で開いた場合やSW非対応ブラウザでは何もしない（登録失敗でアプリは壊さない）
function registerServiceWorker() {
  if (!navigator.serviceWorker || location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      // 新しいバージョンが用意できたら、次回起動時に自動で切り替わるよう待機を解除する
      reg.addEventListener('updatefound', () => {
        const sw = reg.installing;
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) {
            showToast(t('toast-update-ready'), 'info');
          }
        });
      });
    }).catch(() => { /* 登録できなくてもオンラインなら通常どおり動く */ });
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  // 起動経路のどこかが失敗しても、必ず何らかの画面を出す。
  // ここでthrowするとログイン画面もアプリ本体もdisplay:noneのままになり真っ白になる。
  try {
    applyLang();
    registerServiceWorker();
    // supabase-jsがハッシュのトークンを消費する前に、リカバリーリンク経由かを覚えておく
    const bootHash = location.hash;
    initSB();
    sb.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') showPasswordUpdateView();
    });
    const { data: { session } } = await sb.auth.getSession();
    if (bootHash.includes('type=recovery')) {
      history.replaceState(null, '', location.pathname + location.search);
      showPasswordUpdateView();
    } else if (bootHash.includes('error=')) {
      history.replaceState(null, '', location.pathname + location.search);
      showLogin();
      showToast(t('error-reset-expired'), 'error');
    } else if (session) { await enterApp(session); } else { showLogin(); }
  } catch (e) {
    showBootError(e);
  }
});

// ── Login / Logout ───────────────────────────────────────────────────────
async function loginUser() {
  const email    = document.getElementById('s-email').value.trim();
  const password = document.getElementById('s-password').value;
  const errEl    = document.getElementById('login-error');
  errEl.textContent = '';
  if (!email || !password) { errEl.textContent = t('alert-login-fill'); return; }
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { errEl.textContent = error.message; return; }
  await enterApp(data.session);
}
function openSettings() {
  document.getElementById('settings-email').textContent = currentUserEmail;
  populateSettingsPreferences(currentProfile || defaultProfile());
  openModal('settings-modal');
}
async function logoutUser() {
  await sb.auth.signOut();
  closeModal('settings-modal');
  showLogin();
}

// ── Tabs ──────────────────────────────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-btn, .bottom-tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  document.querySelectorAll(`[data-tab="${name}"]`).forEach(el => el.classList.add('active'));
  if (name === 'home')    renderHome();
  if (name === 'entries') loadEntries();
  if (name === 'vocab')   renderVocab();
  if (name === 'quiz')    openQuizTab();
  if (name === 'solo')    openSoloTab();
  // 独り言タブを離れるときはマイクを解放し、途中までを保存しておく
  if (name !== 'solo' && typeof soloAbandonIfRunning === 'function') soloAbandonIfRunning();
}

// ── ホーム画面 ─────────────────────────────────────────────────────────────
function countDueVocab() {
  const list = (typeof allVocab !== 'undefined' && allVocab) ? allVocab : [];
  const now = Date.now();
  return list.filter(v => new Date(v.next_review_at || 0).getTime() <= now).length;
}

function renderHome() {
  const el = document.getElementById('home-greeting');
  if (!el) return;
  const h = new Date().getHours();
  el.textContent = t(h >= 5 && h < 11 ? 'home-greeting-morning' : h >= 11 && h < 18 ? 'home-greeting-afternoon' : 'home-greeting-evening');

  renderStreakBadge('home-streak');

  const stats = computeProgressStats();
  document.getElementById('home-level-label').textContent = t('mascot-level-label').replace('{level}', stats.level);
  const xpLeft = stats.xpForNextLevel - stats.xpIntoLevel;
  const capEl = document.getElementById('home-xp-caption');
  if (typeof animateNumber === 'function' && renderHome._lastXpLeft != null && renderHome._lastXpLeft !== xpLeft) {
    animateNumber(capEl, renderHome._lastXpLeft, xpLeft, 600, n => t('mascot-next-level').replace('{xp}', n));
  } else {
    capEl.textContent = t('mascot-next-level').replace('{xp}', xpLeft);
  }
  renderHome._lastXpLeft = xpLeft;
  // 週が明けて先週のレポートが未読なら、ホームに導線を出す（モーダルは勝手に開かない）
  if (typeof checkWeeklyReport === 'function') checkWeeklyReport();
  document.getElementById('home-xp-fill').style.width = Math.round(stats.xpIntoLevel / stats.xpForNextLevel * 100) + '%';

  if (typeof kotoraImg === 'function') {
    document.getElementById('home-kotora').innerHTML =
      kotoraImg('idle', mascotCollarTier(stats.level), mascotGrowthStage(stats.level));
  }
  if (typeof kotoraSay === 'function') {
    const curStreak = computeStreaks(entriesMeta).current;
    if (curStreak >= 3) {
      kotoraSay('home-kotora', 'greet-streak', { vars: { n: curStreak }, once: true });
    } else {
      kotoraSay('home-kotora', h >= 5 && h < 11 ? 'greet-morning' : h >= 11 && h < 18 ? 'greet-afternoon' : 'greet-evening', { once: true });
    }
  }

  const diaryDone = entriesMeta.some(e => e.date === todayISO());
  const dueCount = countDueVocab();
  const quizDone = LS.get('missionQuiz:' + todayISO()) === '1';
  // 期限切れ単語を全部消化しないと達成にならないと、単語を追加するほど達成不能になる。
  // 「今日1語でも復習した」または「期限切れが0」で達成扱いにする。
  const reviewDone = dueCount === 0 || LS.get('missionReview:' + todayISO()) === '1';
  const missions = [
    { icon: 'i-pencil', cls: 'mission-coral', title: t('mission-diary'), done: diaryDone, tab: 'diary' },
    { icon: 'i-book',   cls: 'mission-teal',
      title: dueCount > 0 ? t('mission-review').replace('{count}', dueCount) : t('mission-review-none'),
      done: reviewDone, tab: 'quiz' },
    { icon: 'i-quiz',   cls: 'mission-gold', title: t('mission-quiz'), done: quizDone, tab: 'quiz' },
  ];
  document.getElementById('home-missions').innerHTML = missions.map(m => `
    <button class="home-mission-card${m.done ? ' mission-done' : ''}" onclick="switchTab('${m.tab}')">
      <span class="mission-icon ${m.cls}"><svg class="icon"><use href="#${m.icon}"/></svg></span>
      <span class="mission-title">${escapeHtml(m.title)}</span>
      ${m.done
        ? `<span class="mission-status mission-clear">${escapeHtml(t('mission-done-chip'))}</span>`
        : `<span class="mission-status mission-chevron"><svg class="icon"><use href="#i-chevron"/></svg></span>`}
    </button>
  `).join('');
}

// ── Modal ─────────────────────────────────────────────────────────────────
// モーダルは4種類あるが、いずれもフォーカス管理・Escape・フォーカストラップが
// 無かった。キーボードとスクリーンリーダーの利用者はモーダルの外に取り残されるため、
// 開閉を共通化してここでまとめて面倒を見る。
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const _modalStack = [];

function _focusableIn(el) {
  return [...el.querySelectorAll(FOCUSABLE)].filter(n => n.offsetParent !== null || n === document.activeElement);
}

function _onModalKeydown(e) {
  const top = _modalStack[_modalStack.length - 1];
  if (!top) return;
  if (e.key === 'Escape') {
    if (top.dismissible === false) return;
    e.preventDefault();
    closeModal(top.id);
    return;
  }
  if (e.key !== 'Tab') return;
  const items = _focusableIn(document.getElementById(top.id));
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// dismissible: false を渡すとEscapeで閉じない（確認ダイアログは明示的な選択を求める）
function openModal(id, { dismissible = true } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = 'flex';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  if (!_modalStack.length) document.addEventListener('keydown', _onModalKeydown, true);
  _modalStack.push({ id, dismissible, returnTo: document.activeElement });
  // 開いた直後は最初の操作可能な要素へフォーカスを移す
  const items = _focusableIn(el);
  (items[0] || el).focus({ preventScroll: true });
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
  const i = _modalStack.findIndex(m => m.id === id);
  if (i !== -1) {
    const [entry] = _modalStack.splice(i, 1);
    // 開く前にフォーカスがあった要素へ戻す
    if (entry.returnTo && document.contains(entry.returnTo)) {
      entry.returnTo.focus({ preventScroll: true });
    }
  }
  if (!_modalStack.length) document.removeEventListener('keydown', _onModalKeydown, true);
}

// ── Date ──────────────────────────────────────────────────────────────────
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  const day = d.getDate();
  const sfx = (day % 100 >= 11 && day % 100 <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th');
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${day}${sfx} ${d.getFullYear()}`;
}
function setDateLabel() {
  document.getElementById('today-label').textContent = fmtDate(todayISO());
}
// 端末のローカル暦日を 'YYYY-MM-DD' で返す。
// toISOString()はUTCに変換してしまうため、JST（UTC+9）では朝9時前に書いた日記が
// 「前日」として記録され、ストリーク・カレンダー・ミッション判定がすべてずれる。
function localISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayISO() { return localISO(new Date()); }

// ── 日記ステップ切り替え（1画面1機能ウィザード）────────────────────────────
let currentDiaryStep = 1, maxDiaryStepReached = 1;
function goToDiaryStep(n) {
  if (n > maxDiaryStepReached + 1) return; // ドットで未到達の先のステップへ飛ぶのは不可（次の1歩は許可）
  document.querySelectorAll('.step-card').forEach(el => el.classList.remove('active'));
  const target = document.getElementById('step' + n + '-card');
  target.classList.add('active');
  target.classList.add('just-unlocked');
  setTimeout(() => target.classList.remove('just-unlocked'), 500);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  currentDiaryStep = n;
  maxDiaryStepReached = Math.max(maxDiaryStepReached, n);
  renderDiaryProgress();
  if (typeof mascotShowDiaryStep === 'function') mascotShowDiaryStep(n);
}
function backDiaryStep() { if (currentDiaryStep > 1) goToDiaryStep(currentDiaryStep - 1); }
function renderDiaryProgress() {
  document.querySelectorAll('.diary-progress-dot').forEach(dot => {
    const step = Number(dot.dataset.step);
    dot.classList.toggle('current', step === currentDiaryStep);
    dot.classList.toggle('done', step !== currentDiaryStep && step <= maxDiaryStepReached);
  });
  const label = document.getElementById('diary-progress-label');
  if (label) label.textContent = currentDiaryStep + ' / 6';
}

// ── STEP 1 → 2 ───────────────────────────────────────────────────────────
function goStep2() {
  const jp = document.getElementById('diary-jp').value.trim();
  if (!jp) { showToast(t('alert-write-jp'), 'warn'); return; }
  document.getElementById('jp-ref-2').textContent = jp;
  goToDiaryStep(2);
}

// ── STEP 2 → 3 ───────────────────────────────────────────────────────────
function goStep3() {
  goToDiaryStep(3);
}

// ── STEP 3 word rows ──────────────────────────────────────────────────────
function addWordRow(jp = '') {
  const row = document.createElement('div');
  row.className = 'word-row';
  row.innerHTML = `
    <div class="word-row-main">
      <input type="text" class="input word-jp" placeholder="${escapeHtml(t('ph-word-jp'))}" aria-label="${escapeHtml(t('ph-word-jp'))}" value="${escapeHtml(jp)}" onblur="autoLookupOnBlur(this,'jp2en')" />
      <span class="arrow">→</span>
      <input type="text" class="input word-en" placeholder="${escapeHtml(t('ph-word-en'))}" aria-label="${escapeHtml(t('ph-word-en'))}" onblur="autoLookupOnBlur(this,'en2jp')" />
      <button class="icon-btn red" onclick="removeWordRow(this)">✕</button>
    </div>
    <textarea class="input word-note" placeholder="${escapeHtml(t('ph-word-note'))}" aria-label="${escapeHtml(t('ph-word-note'))}"></textarea>
    <div class="word-ai-alts"></div>
  `;
  document.getElementById('unknown-words-list').appendChild(row);
}
function findEmptyWordRow() {
  return Array.from(document.querySelectorAll('.word-row')).find(row =>
    !row.querySelector('.word-jp').value.trim() &&
    !row.querySelector('.word-en').value.trim() &&
    !row.querySelector('.word-note').value.trim()
  ) || null;
}
function findOrCreateEmptyWordRow(jp = '') {
  let row = findEmptyWordRow();
  if (row) {
    if (jp) row.querySelector('.word-jp').value = jp;
  } else {
    addWordRow(jp);
    row = document.getElementById('unknown-words-list').lastElementChild;
  }
  return row;
}
function addWordNote() {
  const input = document.getElementById('s2-word-note');
  const jp = input.value.trim();
  if (!jp) return;
  findOrCreateEmptyWordRow(jp);
  input.value = '';
  showToast(t('toast-word-note-added'));
}
// 単語帳タブの追加フォームからAIに引かせる。トグル auto_vocab_lookup は見ない。
// あれは「勝手にAIを呼ぶか」の設定で、利用者が押した操作を止めるものではない。
async function lookupVocabFromForm() {
  const enEl = document.getElementById('v-en');
  const jpEl = document.getElementById('v-jp');
  const noteEl = document.getElementById('v-note');
  const btn = document.getElementById('v-lookup-btn');
  const en = enEl.value.trim(), jp = jpEl.value.trim();
  if (!en && !jp) { showToast(t('alert-vocab-lookup-empty'), 'warn'); return; }

  // 英語が入っていればそれを基準にする（両方埋まっていても引き直せる）
  const direction = en ? 'en2jp' : 'jp2en';
  const word = en || jp;
  const targetEl = direction === 'en2jp' ? jpEl : enEl;

  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = t('loading-vocab-lookup');
  try {
    const res = await callAI(buildVocabLookupPrompt(word, direction, ''), VOCAB_LOOKUP_SCHEMA);
    const data = JSON.parse(res);
    if (data.translation) targetEl.value = data.translation;
    if (!noteEl.value.trim()) noteEl.value = composeWordNote(data);
    if (direction === 'jp2en') renderAltChips(document.getElementById('v-alts'), data.alternatives, 'pickVocabAlt');
  } catch (e) {
    showToast(t('error-vocab-lookup') + e.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

function removeWordRow(btn) {
  const rows = document.querySelectorAll('.word-row');
  if (rows.length > 1) btn.closest('.word-row').remove();
}

// ── AI単語自動検索（トグルON時、Step3の入力欄からフォーカスが外れたら発火） ──
const VOCAB_LOOKUP_SCHEMA = {
  type: 'object',
  properties: {
    translation: { type: 'string' },
    // 同じ意味で使える別の言い方。訳が1つだけだと「これで合っているのか」が
    // 分からず、結局自分で調べ直すことになる。
    alternatives: { type: 'array', items: { type: 'string' } },
    example_en: { type: 'string' },
    example_jp: { type: 'string' },
    note: { type: 'string' },
  },
  required: ['translation'],
};

// Worker の normalizeSchema が全プロパティを required に補うため、AIは
// 空文字・空配列を返してくる。受け取る側は必ず既定値で読む。
const LOOKUP_OUTPUT_RULES = `Fill the JSON fields as follows:
- "translation": the single most natural, commonly-used translation.
- "alternatives": 0-3 OTHER ways to say the same thing, each usable in place of "translation". Do not repeat "translation". Leave the array empty rather than padding it with words that do not really fit.
- "example_en": one short English sentence (max 12 words) that uses the word naturally.
- "example_jp": the translation of "example_en".
- "note": a usage caution ONLY if there is one worth knowing (max 15 words). Empty string otherwise.`;

function buildVocabLookupPrompt(word, direction, contextJp) {
  return direction === 'jp2en'
    ? `Translate this Japanese word/phrase into natural, commonly-used English suitable for a diary sentence: "${word}". Diary context (for disambiguation): "${contextJp || ''}". If the context fits, make "example_en" close to how the word would be used in that diary.

${LOOKUP_OUTPUT_RULES}`
    : `Translate this English word/phrase into natural Japanese: "${word}". "translation", "alternatives" and "example_jp" are Japanese; "example_en" is English and uses "${word}".

${LOOKUP_OUTPUT_RULES}`;
}

// 例文はシャドーイングと復習のときに効くので、メモ欄に残して単語帳まで運ぶ。
// 専用の列を足さずに済み、単語カードとクイズのヒントにそのまま出る。
function composeWordNote(data) {
  return [data.note, data.example_en, data.example_jp]
    .map(s => String(s || '').trim())
    .filter(Boolean)
    .join('\n');
}

// 言い換え候補のチップ。押すと英語欄と入れ替わるので、押し間違えても戻せる。
function renderAltChips(container, alts, pickFn) {
  if (!container) return;
  const list = (alts || []).map(a => String(a || '').trim()).filter(Boolean);
  if (!list.length) { container.innerHTML = ''; return; }
  container.innerHTML = `<span class="word-alt-label">${escapeHtml(t('label-word-alts'))}</span>`
    + list.map(a =>
      `<button type="button" class="word-alt-chip" data-alt="${escapeHtml(a)}" onclick="${pickFn}(this)">${escapeHtml(a)}</button>`
    ).join('');
}

// 候補と入力欄を入れ替える。消さずに差し替えるので、元の語も候補として残る。
function swapAltInto(input, btn) {
  const picked = btn.dataset.alt || '';
  const previous = input.value.trim();
  input.value = picked;
  btn.dataset.alt = previous;
  btn.textContent = previous;
  if (!previous) btn.remove();
}

function pickWordAlt(btn) {
  const row = btn.closest('.word-row');
  if (row) swapAltInto(row.querySelector('.word-en'), btn);
}

function pickVocabAlt(btn) {
  swapAltInto(document.getElementById('v-en'), btn);
}

const _lastLookupValue = new WeakMap();

async function autoLookupOnBlur(input, direction) {
  if (!currentProfile?.auto_vocab_lookup) return;
  const row = input.closest('.word-row');
  const jpInput = row.querySelector('.word-jp'), enInput = row.querySelector('.word-en');
  const jp = jpInput.value.trim(), en = enInput.value.trim();
  const word = direction === 'jp2en' ? jp : en;
  const otherFilled = direction === 'jp2en' ? en : jp;
  if (!word || otherFilled) return;
  if (_lastLookupValue.get(input) === word) return;
  _lastLookupValue.set(input, word);

  const targetInput = direction === 'jp2en' ? enInput : jpInput;
  const noteEl = row.querySelector('.word-note');
  const original = targetInput.value;
  targetInput.disabled = true;
  targetInput.placeholder = t('loading-vocab-lookup');
  try {
    const contextJp = document.getElementById('diary-jp').value.trim();
    const res = await callAI(buildVocabLookupPrompt(word, direction, contextJp), VOCAB_LOOKUP_SCHEMA);
    const data = JSON.parse(res);
    if (!targetInput.value.trim()) targetInput.value = data.translation || '';
    // 自分で書いたメモは絶対に上書きしない
    if (!noteEl.value.trim()) noteEl.value = composeWordNote(data);
    // 候補は日本語→英語のときだけ意味がある（英語欄に差し込むため）
    if (direction === 'jp2en') renderAltChips(row.querySelector('.word-ai-alts'), data.alternatives, 'pickWordAlt');
  } catch (e) {
    showToast(t('error-vocab-lookup') + e.message);
    targetInput.value = original;
  } finally {
    targetInput.disabled = false;
    targetInput.placeholder = direction === 'jp2en' ? t('ph-word-en') : t('ph-word-jp');
  }
}

// ── STEP 3 → 4 ───────────────────────────────────────────────────────────
function goStep4() {
  const jp = document.getElementById('diary-jp').value.trim();
  document.getElementById('jp-ref-4').textContent = jp;

  const en2El = document.getElementById('diary-en2');
  if (!en2El.value.trim()) en2El.value = document.getElementById('diary-en1').value.trim();

  const hints = document.getElementById('word-hints');
  hints.innerHTML = '';
  document.querySelectorAll('.word-row').forEach(row => {
    const wordJp = row.querySelector('.word-jp').value.trim();
    const wordEn = row.querySelector('.word-en').value.trim();
    if (wordJp || wordEn) {
      const chip = document.createElement('span');
      chip.className = 'word-hint-item';
      chip.textContent = wordJp + (wordEn ? ` → ${wordEn}` : ' → ?');
      hints.appendChild(chip);
    }
  });

  goToDiaryStep(4);
}

// ── STEP 4 → 5 (Gemini, 高速添削 + 詳細フィードバックの並列2コール) ──────────
const FAST_CORRECTION_SCHEMA = {
  type: 'object',
  properties: {
    corrected: { type: 'string' },
    // corrected の中に実際に現れる文字列（活用後の形）。ハイライトに使う。
    // requiredに入れない: 旧エントリや単語ゼロの回でも落ちないように。
    used_words: { type: 'array', items: { type: 'string' } },
  },
  required: ['corrected'],
};

const DETAILED_FEEDBACK_SCHEMA = {
  type: 'object',
  properties: {
    good_points: { type: 'array', items: { type: 'string' } },
    categories: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['grammar', 'vocabulary', 'expression', 'other'] },
          summary:  { type: 'string' },
          corrections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                before:      { type: 'string' },
                after:       { type: 'string' },
                explanation: { type: 'string' },
                jp:          { type: 'string' },
              },
              required: ['before', 'after', 'explanation'],
            },
          },
        },
        required: ['category', 'corrections'],
      },
    },
    vocab_usage: { type: 'string' },
    // 調べたのに使わなかった単語と、その理由。requiredには入れない。
    unused_words: {
      type: 'array',
      items: {
        type: 'object',
        properties: { word: { type: 'string' }, reason: { type: 'string' } },
        required: ['word', 'reason'],
      },
    },
    // 単語帳に入れる候補。訳と例文を必ず持たせる。corrections の中に入れると
    // Worker の normalizeSchema が全プロパティを required にするため、文法や
    // 表現の添削にも例文が必須になって無駄が出る。だから独立した配列にする。
    new_vocab: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          en:         { type: 'string' },
          jp:         { type: 'string' },
          example_en: { type: 'string' },
          example_jp: { type: 'string' },
        },
        required: ['en', 'jp', 'example_en', 'example_jp'],
      },
    },
  },
  required: ['good_points', 'categories'],
};

const SKILL_FOCUS_LABELS = {
  grammar: 'grammar',
  vocabulary: 'vocabulary and word choice',
  naturalness: 'natural, native-like expression',
};

// 調べた単語の扱い。「なるべく使って」程度の指示だと、文脈に合わない語まで
// 押し込まれて英文が不自然になる（シャドーイング教材として使えなくなる）。
// 自然さが先、単語は同点のときだけ、と順位を明示する。
function vocabPriorityBlock(words) {
  if (!words.length) return '';
  return `
Vocabulary the student looked up (format "native word → English"): ${words.join(', ')}

Follow this priority order, in this exact order:
1. The rewrite MUST be natural English that a native speaker would actually say. This outranks everything below.
2. ONLY when two or more phrasings are equally natural, choose the one that uses a word the student looked up.
3. NEVER force a looked-up word in. If a word does not fit the context, leave it out — an unnatural sentence is worse than an unused word.
4. Inflected forms count as used (go → went, improve → improving).

In "used_words", list the exact substrings of your "corrected" text that came from that list (the inflected form as it appears). Empty array if none.`;
}

function buildFastCorrectionPrompt(jp, en1, words, en2) {
  return `You are an experienced native English teacher.

Original diary entry (learner's native language): "${jp}"
Student's 1st English attempt: "${en1 || '(none)'}"
Student's 2nd English attempt: "${en2}"
${vocabPriorityBlock(words || [])}

Return ONLY the single most natural native-English rewrite of the 2nd attempt in the "corrected" field. Keep the same meaning and personal tone, keep the student's wording wherever it is already correct, and do not add information that is not in the diary. Do not include any explanation.`;
}

function buildDetailedFeedbackPrompt(jp, en1, words, en2, skillFocus) {
  const chosen = (skillFocus || []).filter(f => f in SKILL_FOCUS_LABELS);
  const focusInstruction = chosen.length
    ? `The student specifically wants to improve: ${chosen.map(f => SKILL_FOCUS_LABELS[f]).join(', ')}. For these categories, look harder for issues and give deeper, more detailed explanations (aim for 2-4 items). For categories NOT listed, keep it brief (0-2 items, or omit the category entirely if nothing notable).`
    : `The student has no specific focus area this time — give balanced feedback, aiming for roughly 1-3 items per relevant category.`;

  return `You are an experienced native English teacher helping a language learner improve through diary writing.

Original diary entry (learner's native language): "${jp}"
Student's 1st English attempt: "${en1 || '(none)'}"
Vocabulary the student looked up: ${words.length ? words.join(', ') : '(none)'}
Student's 2nd English attempt (after looking up words): "${en2}"

${focusInstruction}

Fill in the JSON fields as follows:
- "good_points": exactly 2 specific things the student did well.
- "categories": group corrections into up to 4 categories — "grammar" (tense, articles, agreement, sentence structure), "vocabulary" (word choice, collocations), "expression" (naturalness, tone, phrasing, flow), and "other" (spelling, punctuation, register, or anything not covered above). Only include a category object if there's at least one correction or a summary comment. For each category, optionally add a one-sentence "summary", and a "corrections" array where each item has "before", "after", "explanation" (one short sentence), and — ONLY for "vocabulary" — "jp" with a short Japanese translation of "after".
- "vocab_usage": if the student looked up vocabulary, one short comment on whether they used those words correctly; otherwise an empty string.
- "unused_words": ONLY the looked-up words that do NOT appear in your corrected version of the diary. For each, give "word" (the English word from the list) and "reason" — one short sentence on why it does not fit here (too formal for this context, a different word is more natural, the sentence does not call for it, ...). Natural English always comes first, so a word that cannot be used naturally belongs in this list rather than being forced in. Empty array if every looked-up word was used, or if the student looked none up.

- "new_vocab": 0-5 words or phrases from your corrected version that the student did NOT manage to use themselves and that are worth learning. For each, give "en" (the form as it appears in the correction), "jp" (a short translation), "example_en" (one short sentence using it, max 12 words) and "example_jp" (the translation of that sentence). All four are required for every item — omit the item entirely rather than leaving a field empty. Do not list words the student already used correctly. Empty array if there is nothing worth adding.

Be encouraging and specific. Write "good_points", every "summary", every "explanation", every "reason", "vocab_usage", and every "jp" / "example_jp" in ${t('feedback-lang')}.`;
}

// 待っている間の仮表示。読み込み中だと一目で分かる灰色の帯。
function skeletonHtml(lines, label) {
  const bars = Array.from({ length: lines }, (_, i) =>
    `<span class="sk-line" style="width:${[100, 92, 78, 64][i % 4]}%"></span>`).join('');
  return `<div class="sk-block" role="status" aria-live="polite" aria-label="${escapeHtml(label)}">${bars}</div>`;
}

// 進捗バー。待ち時間が最大60秒になったので、90%へは時間をかけて近づける。
// （以前は20秒かからず90%に張り付き、止まったように見えていた）
const AI_PROGRESS_SPAN_MS = 60000;

function startAiProgress() {
  const track = document.getElementById('ai-progress-track');
  const bar   = document.getElementById('ai-progress-bar');
  track.style.display = 'block';
  bar.style.width = '0%';
  const start = Date.now();
  const timer = setInterval(() => {
    // 残りを少しずつ詰める曲線。90%に漸近して到達はしない。
    const ratio = Math.min(1, (Date.now() - start) / AI_PROGRESS_SPAN_MS);
    bar.style.width = (90 * (1 - Math.pow(1 - ratio, 2.2))).toFixed(1) + '%';
  }, 400);
  return () => {
    clearInterval(timer);
    bar.style.width = '100%';
    setTimeout(() => { track.style.display = 'none'; }, 300);
  };
}

let _aiCorrecting = false;

async function goStep5() {
  const en2 = document.getElementById('diary-en2').value.trim();
  if (!en2) { showToast(t('alert-write-en2'), 'warn'); return; }
  // 連打すると進捗バーのタイマーとGemini呼び出しが二重に走り、
  // 遅いほうの応答が新しいほうを上書きしてしまう
  if (_aiCorrecting) return;
  _aiCorrecting = true;

  goToDiaryStep(5);
  if (typeof mascotSetMood === 'function') mascotSetMood('step5-mascot', 'thinking');
  if (typeof kotoraSay === 'function') kotoraSay('step5-mascot', 'step5-thinking');
  const correctedEl = document.getElementById('ai-corrected-text');
  const feedbackEl  = document.getElementById('ai-feedback-text');
  correctedEl.innerHTML = skeletonHtml(3, t('loading-correcting'));
  feedbackEl.innerHTML  = skeletonHtml(4, t('loading-feedback'));
  renderCategorizedFeedback([]);
  setStep5Busy(true);
  const stopProgress = startAiProgress();

  const jp  = document.getElementById('diary-jp').value.trim();
  const en1 = document.getElementById('diary-en1').value.trim();

  const words = [];
  document.querySelectorAll('.word-row').forEach(row => {
    const wj = row.querySelector('.word-jp').value.trim();
    const we = row.querySelector('.word-en').value.trim();
    if (wj && we) words.push(`${wj} → ${we}`);
  });

  window._correctedText = en2;
  window._lastFeedback  = null;
  window._usedWords = [];
  window._aiCorrectionFailed = false;
  window._aiDetailFailed = false;

  // 再試行ボタンから同じ呼び出しを繰り返せるよう、引数を取っておく。
  // 詳細フィードバックは4カテゴリ分の添削と日本語解説を含むため長くなる。
  // Worker側の既定値では足りず、JSONが途中で切れてparseに失敗することがあった。
  _aiDetailArgs = { jp, en1, words, en2 };

  const fastPromise = runFastCorrection();
  const detailedPromise = runDetailedFeedback();

  await Promise.allSettled([fastPromise, detailedPromise]);
  _aiCorrecting = false;
  stopProgress();
  setStep5Busy(false);
  settleStep5Mascot();
  renderRetryButton();
}

// 再試行ボタンは1つだけ置く。英文と解説の両方が落ちたときに2つ並ぶと、
// どちらを押せばいいのか分からなくなる。押せば失敗したほうが両方やり直る。
// 英文が出ていないほうが困るので、落ちていれば英文の側に置く。
function renderRetryButton() {
  document.querySelectorAll('.ai-retry-wrap').forEach(el => el.remove());
  if (!window._aiCorrectionFailed && !window._aiDetailFailed) return;
  const boxId = window._aiCorrectionFailed ? 'ai-corrected-text' : 'ai-feedback-text';
  const wrap = document.createElement('div');
  wrap.className = 'ai-retry-wrap';
  wrap.innerHTML =
    `<button type="button" class="btn btn-sm" id="ai-retry-btn" onclick="retryAiCorrection()">${t('btn-ai-retry')}</button>`;
  document.getElementById(boxId).appendChild(wrap);
}

// 添削の結果に合わせて表情を決める。
// 解説だけ取れなかったときに全力で喜ばれると、エラー表示と噛み合わない。
function settleStep5Mascot() {
  if (typeof mascotSetMood !== 'function') return;
  if (window._aiCorrectionFailed && window._aiDetailFailed) {
    mascotSetMood('step5-mascot', 'sad');
  } else if (window._aiDetailFailed) {
    mascotSetMood('step5-mascot', 'idle');
  } else {
    mascotSetMood('step5-mascot', 'delighted');
    if (typeof kotoraSay === 'function') kotoraSay('step5-mascot', 'step5-done');
  }
}

// 添削の引数。初回と「もう一度添削する」で共用する。
let _aiDetailArgs = null;

// 英文の書き直しだけを投げる。これが落ちたままだと、利用者には自分の書いた英文が
// そのまま出る。シャドーイングの材料が元の文では意味が無いので、再試行できる形で
// 切り出してある（以前は再試行が解説にしか効かず、英文は直らないままだった）。
function runFastCorrection() {
  const { jp, en1, words, en2 } = _aiDetailArgs;
  const correctedEl = document.getElementById('ai-corrected-text');
  return callAI(buildFastCorrectionPrompt(jp, en1, words, en2), FAST_CORRECTION_SCHEMA)
    .then(res => {
      const data = JSON.parse(res);
      if (!data.corrected) throw new Error('empty response');
      window._aiCorrectionFailed = false;
      // _correctedText は保存とTTSに使うので、常にプレーンなまま保つ
      window._correctedText = data.corrected;
      window._usedWords = Array.isArray(data.used_words) ? data.used_words : [];
      correctedEl.innerHTML = highlightUsedWords(data.corrected, window._usedWords);
    })
    .catch(e => {
      // 自分の書いた英文をそのまま出すと、添削されたものと見分けがつかない。
      // 添削が通らなかったことを必ず画面に明示する。
      correctedEl.innerHTML =
        `<p class="fb-fail-lead">${escapeHtml(t('ai-corrected-failed'))}</p>` +
        `<p class="ai-text-original">${escapeHtml(en2)}</p>`;
      window._correctedText = en2;
      window._usedWords = [];
      // 添削に失敗した事実を残す。これを見ずに保存するとエラー文がDBのcorrectedに入る。
      window._aiCorrectionFailed = true;
      showToast(t('error-ai') + e.message, 'error');
    });
}

function runDetailedFeedback() {
  const { jp, en1, words, en2 } = _aiDetailArgs;
  const feedbackEl = document.getElementById('ai-feedback-text');
  return callAI(
    buildDetailedFeedbackPrompt(jp, en1, words, en2, currentProfile?.skill_focus || []),
    DETAILED_FEEDBACK_SCHEMA,
    60000,
    // 日本語の解説がこの機能の価値なので、ここだけ賢いほうのモデルを使う
    { maxOutputTokens: 3072, tier: 'deep' }
  ).then(res => {
    const data = JSON.parse(res);
    window._aiDetailFailed = false;
    renderFeedback(data);
    renderCategorizedFeedback(data.categories);
    window._lastFeedback = {
      good_points:  data.good_points  || [],
      categories:   data.categories   || [],
      vocab_usage:  data.vocab_usage  || '',
      unused_words: data.unused_words || [],
      // ここは明示列挙。足し忘れると保存時に落ちて、履歴から開いたときに
      // 「単語帳に入れる」ボタンが消える。
      new_vocab:    data.new_vocab    || [],
      // 速い添削が返したハイライト位置をここに同居させる。feedback は jsonb なので
      // 列を増やさずに済み、履歴から開き直したときも同じ場所を光らせられる。
      used_words:   window._usedWords || [],
    };
  }).catch(e => {
    // 速いほうの添削が通っていれば、英文は出せている。
    // エラー文だけを残さず「解説だけ取れなかった」と伝えて再試行させる。
    window._aiDetailFailed = true;
    const lead = window._aiCorrectionFailed ? t('fb-both-fail') : t('fb-partial-fail');
    feedbackEl.innerHTML =
      `<p class="fb-fail-lead">${escapeHtml(lead)}</p>` +
      `<p class="fb-fail-detail">${escapeHtml(e.message)}</p>`;
    renderCategorizedFeedback([]);
  });
}

// 失敗したほうを投げ直す。英文と解説は別々に落ちうるので、両方見る。
async function retryAiCorrection() {
  if (_aiCorrecting || !_aiDetailArgs) return;
  _aiCorrecting = true;
  setStep5Busy(true);
  if (typeof mascotSetMood === 'function') mascotSetMood('step5-mascot', 'thinking');
  const stopProgress = startAiProgress();

  const jobs = [];
  if (window._aiCorrectionFailed) {
    document.getElementById('ai-corrected-text').innerHTML = skeletonHtml(3, t('loading-correcting'));
    jobs.push(runFastCorrection());
  }
  if (window._aiDetailFailed) {
    document.getElementById('ai-feedback-text').innerHTML = skeletonHtml(4, t('loading-feedback'));
    jobs.push(runDetailedFeedback());
  }
  await Promise.allSettled(jobs);

  _aiCorrecting = false;
  stopProgress();
  setStep5Busy(false);
  settleStep5Mascot();
  renderRetryButton();
}

// 添削を待っている間は先に進ませない（空の結果のまま保存されるのを防ぐ）
function setStep5Busy(busy) {
  // 「戻る」は押せるままにする（待っている間に抜けられないと困るため）
  document.querySelectorAll('#step5-card .step-actions .btn-primary').forEach(b => {
    b.disabled = busy;
  });
}

function renderFeedback(data, feedbackElId = 'ai-feedback-text') {
  const el = document.getElementById(feedbackElId);
  const section = (label, items) => items && items.length
    ? `<div class="fb-section"><div class="fb-head">${t(label)}</div><ul class="fb-list">${items.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></div>`
    : '';
  let html = section('fb-good', data.good_points) + section('fb-improve', data.improvements);
  if (data.vocab_usage) {
    html += `<div class="fb-section"><div class="fb-head">${t('fb-vocab')}</div><p>${escapeHtml(data.vocab_usage)}</p></div>`;
  }
  // 調べたのに使わなかった単語。黙って消えると「調べ損」に見えるので理由を出す。
  const unused = (data.unused_words || []).filter(u => u && u.word && u.reason);
  if (unused.length) {
    html += `<div class="fb-section"><div class="fb-head">${t('fb-unused')}</div><ul class="fb-list">`
      + unused.map(u => `<li><b>${escapeHtml(u.word)}</b> — ${escapeHtml(u.reason)}</li>`).join('')
      + '</ul></div>';
  }
  // 添削に出てきた語を、押した分だけ単語帳に入れる。値はdata属性に持たせる。
  // グローバル配列を介さないので、STEP5と履歴詳細で同じHTMLがそのまま効く。
  const newVocab = (data.new_vocab || []).filter(v => v && v.en && v.jp);
  if (newVocab.length) {
    html += `<div class="fb-section"><div class="fb-head">${t('fb-new-vocab')}</div><ul class="fb-vocab-list">`
      + newVocab.map(v => `<li class="fb-vocab-item">
          <div class="fb-vocab-main">
            <div class="fb-vocab-word"><b>${escapeHtml(v.en)}</b> — ${escapeHtml(v.jp)}</div>
            ${v.example_en ? `<div class="fb-vocab-ex">${escapeHtml(v.example_en)}</div>` : ''}
            ${v.example_jp ? `<div class="fb-vocab-ex-jp">${escapeHtml(v.example_jp)}</div>` : ''}
          </div>
          <button type="button" class="btn btn-sm fb-vocab-add"
            data-en="${escapeHtml(v.en)}" data-jp="${escapeHtml(v.jp)}"
            data-ex-en="${escapeHtml(v.example_en || '')}" data-ex-jp="${escapeHtml(v.example_jp || '')}"
            onclick="addVocabFromFeedback(this)">${escapeHtml(t('btn-fb-vocab-add'))}</button>
        </li>`).join('')
      + '</ul></div>';
  }
  el.innerHTML = html;
}

// フィードバックの語を1件だけ単語帳に入れる。重複判定・写真の後追い・
// クイズの無効化は addVocabBatch が面倒を見るので、そのまま呼ぶ。
async function addVocabFromFeedback(btn) {
  if (btn.disabled) return;
  const en = btn.dataset.en || '', jp = btn.dataset.jp || '';
  if (!en || !jp) return;
  // 訳は jp 列に入るので、メモ欄には例文だけを残す
  const note = composeWordNote({ example_en: btn.dataset.exEn, example_jp: btn.dataset.exJp });

  btn.disabled = true;
  const added = await addVocabBatch([{ en, jp, note }]);
  // 押したのに何も起きていないように見えるのを防ぐ。すでにある語でも印は付ける。
  btn.textContent = t('btn-fb-vocab-added');
  showToast(added.length ? t('toast-fb-vocab-added') : t('toast-fb-vocab-dup'),
    added.length ? 'success' : 'warn');
  if (added.length) await renderVocab();
}

// 旧形式（type別フラットリスト）のレンダラー。旧エントリの表示用に維持。
function renderCorrections(list, boxId = 'ai-corrections-box', listId = 'ai-corrections-list') {
  const box = document.getElementById(boxId);
  const el  = document.getElementById(listId);
  if (!list || !list.length) { box.style.display = 'none'; el.innerHTML = ''; return; }
  box.style.display = 'block';
  el.innerHTML = list.map(c => `
    <div class="correction-item">
      <div class="correction-diff">
        <span class="corr-before">${escapeHtml(c.before)}</span>
        <span class="corr-arrow">→</span>
        <span class="corr-after">${escapeHtml(c.after)}</span>
        <span class="corr-tag corr-tag-${escapeHtml(c.type)}">${escapeHtml(t('type-' + c.type))}</span>
      </div>
      <div class="correction-exp">${escapeHtml(c.explanation)}</div>
    </div>`).join('');
}

// 新形式（文法/語彙/表現/その他カテゴリ別）のレンダラー
const CATEGORY_ORDER = ['grammar', 'vocabulary', 'expression', 'other'];

function renderCategorizedFeedback(categories, boxId = 'ai-corrections-box', listId = 'ai-corrections-list') {
  const box = document.getElementById(boxId);
  const el  = document.getElementById(listId);
  if (!categories || !categories.length) { box.style.display = 'none'; el.innerHTML = ''; return; }
  box.style.display = 'block';
  const ordered = CATEGORY_ORDER.map(k => categories.find(c => c.category === k)).filter(Boolean);
  el.innerHTML = ordered.map(cat => `
    <div class="fb-category fb-category-${escapeHtml(cat.category)}">
      <div class="fb-category-head">
        <span class="fb-category-tag">${escapeHtml(t('cat-' + cat.category))}</span>
        ${cat.summary ? `<span class="fb-category-summary">${escapeHtml(cat.summary)}</span>` : ''}
      </div>
      ${(cat.corrections || []).map(c => `
        <div class="correction-item">
          <div class="correction-diff">
            <span class="corr-before">${escapeHtml(c.before)}</span>
            <span class="corr-arrow">→</span>
            <span class="corr-after">${escapeHtml(c.after)}</span>
          </div>
          <div class="correction-exp">${escapeHtml(c.explanation)}</div>
        </div>`).join('')}
    </div>`).join('');
}

// ── TTS (ブラウザ内蔵 Web Speech API) ────────────────────────────────────
// opts.btnId: 再生中ラベルを出すボタン。nullを渡すとどのボタンも触らない（クイズ音声など）
// opts.onSettled(ok): 成功・失敗どちらでも必ず1回だけ呼ばれる。呼び出し側のボタン復帰用。
// onRepEnd は「最後まで読み上げられた」ときだけ呼ぶ（シャドーイングの回数カウント用）。
function speakText(text, onRepEnd, opts = {}) {
  const btnId = opts.btnId === undefined ? 'tts-btn' : opts.btnId;
  const btn = btnId ? document.getElementById(btnId) : null;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'en-US';
  utter.rate = 0.9;
  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
  if (voices.length) utter.voice = voices[0];

  let settled = false;
  const finish = (ok) => {
    if (settled) return;
    settled = true;
    clearTimeout(watchdog);
    if (btn) { btn.textContent = t('btn-tts-replay'); btn.disabled = false; }
    if (opts.onSettled) opts.onSettled(ok);
    if (ok && onRepEnd) onRepEnd();
  };

  utter.onend = () => finish(true);
  // onerrorを配線しないと、再生に失敗したときボタンが無効のまま戻らず操作不能になる
  utter.onerror = (e) => {
    finish(false);
    if (e && e.error !== 'interrupted' && e.error !== 'canceled') {
      showToast(t('error-tts'), 'warn');
    }
  };
  // 一部ブラウザはonend/onerrorを一切発火せずに黙って終わることがあるため保険をかける
  const watchdog = setTimeout(() => finish(false), Math.max(8000, text.length * 220));

  if (btn) { btn.textContent = t('btn-tts-playing'); btn.disabled = false; }
  speechSynthesis.speak(utter);
}

function speakCorrected() {
  const text = document.getElementById('ai-corrected-text').textContent;
  if (!text || text.includes('添削中') || text.includes('correcting')) return;
  speakText(text);
}

function playShadowingRep(text) {
  const btn = document.getElementById('hear-target-btn');
  if (btn) btn.disabled = true;
  speakText(text, registerShadowingRep, {
    btnId: null,
    // 成功・失敗どちらでもボタンを戻す。失敗時に戻さないとシャドーイングが進めなくなる。
    onSettled: () => { if (btn) btn.disabled = false; },
  });
}

function speakTarget() {
  const text = document.getElementById('target-sentence').textContent;
  if (text) playShadowingRep(text);
}

// ── Shadowing gate (Step 6) ──────────────────────────────────────────────
let shadowingReps = 0;
let shadowingTarget = SHADOWING_TARGETS.normal;

function resetShadowingGate() {
  shadowingReps = 0;
  shadowingTarget = SHADOWING_TARGETS[currentProfile?.shadowing_level || 'normal'];
  updateShadowingUI();
  document.getElementById('step6-speech-area').classList.add('gated');
}
function registerShadowingRep() {
  shadowingReps++;
  updateShadowingUI();
}
function updateShadowingUI() {
  const pct = Math.min(100, Math.round(shadowingReps / shadowingTarget * 100));
  document.getElementById('shadow-progress-bar').style.width = pct + '%';
  document.getElementById('shadow-progress-label').textContent =
    `${Math.min(shadowingReps, shadowingTarget)} / ${shadowingTarget}`;
  const reachedGoal = shadowingReps >= shadowingTarget;
  const area = document.getElementById('step6-speech-area');
  area.classList.toggle('gated', !reachedGoal);
  // CSSの pointer-events:none はマウスしか塞げず、キーボードではTabで到達して
  // Enterで録音が始まってしまう。実際にdisabledも立てる。
  const micBtn = document.getElementById('mic-btn');
  if (micBtn) {
    micBtn.disabled = !reachedGoal;
    micBtn.setAttribute('aria-disabled', String(!reachedGoal));
  }
  if (typeof mascotUpdateShadowPose === 'function') mascotUpdateShadowPose(pct, reachedGoal);
}
function skipShadowingGate() {
  shadowingReps = shadowingTarget;
  updateShadowingUI();
}

let _modalCorrectedText = '';
function speakModalText() { if (_modalCorrectedText) speakText(_modalCorrectedText, null, { btnId: null }); }

// ── STEP 5 → 6 ───────────────────────────────────────────────────────────
function goStep6() {
  const corrected = window._correctedText || document.getElementById('ai-corrected-text').textContent;
  document.getElementById('target-sentence').textContent = corrected;
  goToDiaryStep(6);
  resetShadowingGate();
  firstPronunciationAttempt = null;
  document.getElementById('speech-first-attempt').style.display = 'none';
  // iOS Safariはユーザー操作を伴わない再生をブロックするため自動再生はしない。
  // 「もう一度聞く」ボタンをタップして始めてもらう。
}

// ── Web Speech API (Step 6 / 過去日記詳細ページ共通) ───────────────────────
const STEP6_CTX  = { target: 'target-sentence', micBtn: 'mic-btn', result: 'speech-result', text: 'speech-text', score: 'speech-score', feedback: 'word-feedback', tips: 'pron-tips' };
const DETAIL_CTX = { target: 'detail-corrected', micBtn: 'detail-mic-btn', result: 'detail-speech-result', text: 'detail-speech-text', score: 'detail-speech-score', feedback: 'detail-word-feedback', tips: 'detail-pron-tips' };

let recognition = null;
let isRecording = false;

function toggleMic(ctx = STEP6_CTX) {
  if (isRecording) { stopMic(ctx); return; }
  startMic(ctx);
}

function startMic(ctx = STEP6_CTX) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast(t('alert-no-speech'), 'warn'); return; }

  recognition = new SR();
  recognition.lang = 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;

  const btn = document.getElementById(ctx.micBtn);
  btn.classList.add('recording');
  btn.querySelector('.mic-label').textContent = t('mic-listening');
  isRecording = true;

  document.getElementById(ctx.result).style.display = 'none';

  recognition.onresult = (e) => {
    const transcript = Array.from(e.results).map(r => r[0].transcript).join(' ');
    document.getElementById(ctx.text).textContent = transcript;
    document.getElementById(ctx.result).style.display = 'block';
    const last = e.results[e.results.length - 1];
    if (last.isFinal) {
      if (ctx.onFinal) {
        ctx.onFinal(transcript);
      } else {
        const prefix = Array.from(e.results).slice(0, -1).map(r => r[0].transcript).join(' ');
        const alternatives = Array.from(last).map(a => (prefix + ' ' + a.transcript).trim());
        scorePronunciation(alternatives, ctx);
      }
    }
  };

  recognition.onerror = (e) => {
    stopMic(ctx);
    if (e.error !== 'no-speech') showToast('Error: ' + e.error, 'error');
  };

  recognition.onend = () => stopMic(ctx);
  recognition.start();
}

function stopMic(ctx = STEP6_CTX) {
  if (recognition) { recognition.stop(); recognition = null; }
  isRecording = false;
  const btn = document.getElementById(ctx.micBtn);
  btn.classList.remove('recording');
  btn.querySelector('.mic-label').textContent = t('mic-label');
}

const CONTRACTIONS = {
  "i'm":"i am","you're":"you are","he's":"he is","she's":"she is","it's":"it is",
  "we're":"we are","they're":"they are","that's":"that is","there's":"there is",
  "what's":"what is","let's":"let us","i've":"i have","you've":"you have",
  "we've":"we have","they've":"they have","i'll":"i will","you'll":"you will",
  "he'll":"he will","she'll":"she will","we'll":"we will","they'll":"they will",
  "i'd":"i would","you'd":"you would","don't":"do not","doesn't":"does not",
  "didn't":"did not","isn't":"is not","aren't":"are not","wasn't":"was not",
  "weren't":"were not","can't":"cannot","couldn't":"could not","won't":"will not",
  "wouldn't":"would not","shouldn't":"should not","haven't":"have not",
  "hasn't":"has not","hadn't":"had not","mustn't":"must not",
};

// 小文字化・アクセント記号除去・短縮形展開・記号除去して単語配列にする
function speechWords(text) {
  return text.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'").split(/\s+/)
    .map(w => {
      const bare = w.replace(/[^a-z0-9']/g, '');
      return CONTRACTIONS[bare] || bare.replace(/'/g, '');
    })
    .join(' ').split(/\s+/).filter(Boolean);
}

// LCS（最長共通部分列）で語順を考慮したアライメント。target各語の一致フラグを返す
function lcsMatchFlags(target, spoken) {
  const n = target.length, m = spoken.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = target[i] === spoken[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const flags = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (target[i] === spoken[j]) { flags[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return flags;
}

function scorePronunciation(spokenAlternatives, ctx = STEP6_CTX) {
  const alts = Array.isArray(spokenAlternatives) ? spokenAlternatives : [spokenAlternatives];
  const targetText = document.getElementById(ctx.target).textContent;

  // 表示用トークンと正規化語の対応（短縮形は複数語に展開されるため）
  const tokens = targetText.trim().split(/\s+/).filter(Boolean);
  const norm = [], tokenOf = [];
  tokens.forEach((tok, ti) => speechWords(tok).forEach(w => { norm.push(w); tokenOf.push(ti); }));

  let best = { score: 0, flags: new Array(norm.length).fill(false) };
  alts.forEach(alt => {
    const flags = lcsMatchFlags(norm, speechWords(alt));
    const matched = flags.filter(Boolean).length;
    const score = norm.length ? Math.round(matched / norm.length * 100) : 0;
    if (score >= best.score) best = { score, flags };
  });
  const score = best.score;

  // 単語ごとの色分け表示（一致=緑、不一致=赤）
  const tokenMatched = tokens.map((_, ti) => {
    const idxs = tokenOf.reduce((acc, tv, i) => (tv === ti ? (acc.push(i), acc) : acc), []);
    return idxs.length ? idxs.every(i => best.flags[i]) : true;
  });
  const missedWords = tokens.filter((_, ti) => !tokenMatched[ti]).slice(0, 8);

  const wfEl = document.getElementById(ctx.feedback);
  if (wfEl) {
    const anyMiss = tokenMatched.some(m => !m);
    wfEl.innerHTML = tokens.map((tok, ti) =>
      `<span class="wf-word ${tokenMatched[ti] ? 'wf-ok' : 'wf-miss'}">${escapeHtml(tok)}</span>`
    ).join(' ') + (anyMiss ? `<div class="wf-hint">${escapeHtml(t('word-feedback-hint'))}</div>` : '');
    wfEl.style.display = 'block';

    maybeFetchPronunciationTips(missedWords, ctx);
  }

  const scoreEl = document.getElementById(ctx.score);
  const fmt = (key) => t(key).replace('{score}', score);
  if (score >= 80) {
    scoreEl.className = 'speech-score score-great';
    scoreEl.textContent = fmt('score-great');
  } else if (score >= 50) {
    scoreEl.className = 'speech-score score-ok';
    scoreEl.textContent = fmt('score-ok');
  } else {
    scoreEl.className = 'speech-score score-try';
    scoreEl.textContent = fmt('score-try');
  }

  recordFirstAttemptIfNeeded(ctx, {
    score, missedWords,
    transcript: document.getElementById(ctx.text).textContent,
    scoredAt: new Date().toISOString(),
  });
}

// ── 初回発音チェック結果の保存（リトライでは上書きしない） ──────────────
let firstPronunciationAttempt = null;

function recordFirstAttemptIfNeeded(ctx, attempt) {
  if (ctx === STEP6_CTX) {
    if (!firstPronunciationAttempt) firstPronunciationAttempt = attempt;
  } else if (ctx === DETAIL_CTX) {
    if (!_modalEntryData?.pronunciation_first_attempt) {
      _modalEntryData.pronunciation_first_attempt = attempt;
      sb.from('entries').update({ pronunciation_first_attempt: attempt }).eq('id', _modalEntryId);
    }
  }
  renderFirstAttemptBadge(ctx);
}

function renderFirstAttemptBadge(ctx, attemptOverride) {
  const boxId = ctx === STEP6_CTX ? 'speech-first-attempt' : 'detail-first-attempt';
  const box = document.getElementById(boxId);
  if (!box) return;
  const data = attemptOverride !== undefined ? attemptOverride
    : (ctx === STEP6_CTX ? firstPronunciationAttempt : _modalEntryData?.pronunciation_first_attempt);
  if (!data) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  const scoreEl = box.querySelector('.first-attempt-score');
  scoreEl.className = 'first-attempt-score speech-score ' +
    (data.score >= 80 ? 'score-great' : data.score >= 50 ? 'score-ok' : 'score-try');
  scoreEl.textContent = t('first-attempt-score-label').replace('{score}', data.score);
  box.querySelector('.first-attempt-words').innerHTML = data.missedWords.length
    ? data.missedWords.map(w => `<span class="wf-word wf-miss">${escapeHtml(w)}</span>`).join(' ')
    : `<span class="wf-word wf-ok">${escapeHtml(t('first-attempt-all-correct'))}</span>`;
}

// ── 発音アドバイス（不一致単語のみ、非同期・fire-and-forget） ─────────────
const PRONUNCIATION_TIPS_SCHEMA = {
  type: 'object',
  properties: {
    tips: {
      type: 'array',
      items: {
        type: 'object',
        properties: { word: { type: 'string' }, tip: { type: 'string' } },
        required: ['word', 'tip'],
      },
    },
  },
  required: ['tips'],
};

function buildPronunciationTipsPrompt(missedWords, detailed) {
  const depthInstruction = detailed
    ? 'Give a slightly more detailed tip (mouth/tongue position or a rhyming/sound-alike cue) in 1-2 short sentences.'
    : 'Give a very short, practical tip (max 1 sentence) — e.g. which syllable to stress, a commonly confused sound, or a similar-sounding word.';
  return `A Japanese learner of English tried to say the following English words but a speech recognizer failed to detect them correctly (usually mispronunciation, but could be recognizer error — give your best-effort pronunciation guidance assuming mispronunciation):

Words: ${missedWords.join(', ')}

For each word, ${depthInstruction} Write tips in ${t('feedback-lang')}. Return one entry per word in "tips", preserving the given spelling in "word".`;
}

const _lastTipsKey = {};
async function maybeFetchPronunciationTips(missedTokens, ctx) {
  const tipsEl = document.getElementById(ctx.tips);
  if (!tipsEl) return;
  const key = missedTokens.join('|').toLowerCase();
  if (!key) { tipsEl.style.display = 'none'; tipsEl.innerHTML = ''; _lastTipsKey[ctx.tips] = ''; return; }
  if (_lastTipsKey[ctx.tips] === key) return;
  _lastTipsKey[ctx.tips] = key;
  tipsEl.style.display = 'block';
  tipsEl.innerHTML = `<span class="loading-text">${t('loading-pron-tips')}</span>`;
  try {
    const detailed = (currentProfile?.skill_focus || []).includes('pronunciation');
    const res = await callAI(buildPronunciationTipsPrompt(missedTokens, detailed), PRONUNCIATION_TIPS_SCHEMA);
    renderPronunciationTips(JSON.parse(res).tips || [], ctx);
  } catch (e) {
    tipsEl.style.display = 'none';
    tipsEl.innerHTML = '';
  }
}

function renderPronunciationTips(tips, ctx) {
  const el = document.getElementById(ctx.tips);
  if (!tips.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
  el.innerHTML = `<div class="ai-label">${t('pron-tips-label')}</div>` + tips.map(tp =>
    `<div class="pron-tip-item"><span class="pron-tip-word">${escapeHtml(tp.word)}</span><span class="pron-tip-text">${escapeHtml(tp.tip)}</span></div>`
  ).join('');
  el.style.display = 'block';
}

// ── Save Diary ────────────────────────────────────────────────────────────
let _savingDiary = false;

async function saveDiary() {
  // 連打すると同じ日記が2件作られるため、保存中は弾く
  if (_savingDiary) return;
  const saveBtn = document.getElementById('save-diary-btn');
  _savingDiary = true;
  if (saveBtn) saveBtn.disabled = true;
  try {
    await saveDiaryInner();
  } finally {
    _savingDiary = false;
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function saveDiaryInner() {
  const jp        = document.getElementById('diary-jp').value.trim();
  const en1       = document.getElementById('diary-en1').value.trim();
  const en2       = document.getElementById('diary-en2').value.trim();
  // AI呼び出しが失敗したときはエラー文が_correctedTextに入っているため、そのまま保存しない
  const corrected = window._aiCorrectionFailed ? '' : (window._correctedText || '');
  if (!jp) { showToast(t('alert-write-before-save'), 'warn'); return; }

  const newWords = [];
  document.querySelectorAll('.word-row').forEach(row => {
    const wordJp   = row.querySelector('.word-jp').value.trim();
    const wordEn   = row.querySelector('.word-en').value.trim();
    const wordNote = row.querySelector('.word-note').value.trim();
    if (wordJp && wordEn) newWords.push({ jp: wordJp, en: wordEn, note: wordNote });
  });

  // 添削に出てきた語は、フィードバックの「単語帳に入れる」で押した語だけが入る。
  // 以前はここで語彙カテゴリの添削を全部入れていたが、画面に何も出ないため
  // 「いつ何が増えたのか分からない」状態だった。上の .word-row は自分で打った
  // 語なので、そのまま自動で入れてよい。
  const prevStreak = computeStreaks(entriesMeta).current;
  const prevStats = (typeof computeProgressStats === 'function') ? computeProgressStats() : null;

  const { error } = await sb.from('entries').insert({
    date: todayISO(), jp, en1, en2, corrected, feedback: window._lastFeedback || null,
    pronunciation_first_attempt: firstPronunciationAttempt, user_id: currentUserId,
  });
  if (error) { showToast(t('error-save') + error.message, 'error'); return; }

  const toAdd = await addVocabBatch(newWords);

  document.getElementById('diary-jp').value  = '';
  document.getElementById('diary-en1').value = '';
  document.getElementById('diary-en2').value = '';
  document.getElementById('s2-word-note').value = '';
  document.getElementById('unknown-words-list').innerHTML = '';
  addWordRow();
  window._correctedText = '';
  window._lastFeedback  = null;
  maxDiaryStepReached = 1;
  goToDiaryStep(1);
  document.getElementById('speech-result').style.display = 'none';
  document.getElementById('ai-corrected-text').textContent = '';
  document.getElementById('ai-feedback-text').textContent  = '';
  renderCorrections([]);
  document.getElementById('word-feedback').innerHTML = '';
  document.getElementById('target-sentence').textContent   = '';
  firstPronunciationAttempt = null;
  document.getElementById('speech-first-attempt').style.display = 'none';

  await loadEntries();
  await loadEntriesMeta();
  invalidateFeedbackWindow();
  refreshProgressUI();
  renderHome();
  const newStreak = computeStreaks(entriesMeta).current;
  const newStats = (typeof computeProgressStats === 'function') ? computeProgressStats() : null;
  const leveledUp = !!(prevStats && newStats && newStats.level > prevStats.level);
  const badgeEarned = (prevStats && newStats)
    ? newStats.badges.find(b => b.done && !prevStats.badges.find(p => p.id === b.id && p.done))
    : null;
  if (typeof mascotCelebrateSave === 'function') {
    mascotCelebrateSave({ streakGrew: newStreak > prevStreak, leveledUp, badgeEarned: !!badgeEarned });
  }
  if (typeof burstConfetti === 'function') burstConfetti();
  if (typeof floatXpText === 'function') floatXpText('+15 XP');
  const wordsMsg = toAdd.length ? `${toAdd.length}${t('toast-words-added')}` : '';
  showToast(t('toast-saved') + (wordsMsg ? ' ' + wordsMsg : ''), 'success');
  if (leveledUp) showToast(t('toast-levelup').replace('{level}', newStats.level), 'success');
  else if (badgeEarned) showToast(t('toast-badge-earned').replace('{badge}', t('badge-' + badgeEarned.id)), 'success');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ── Past Entries ──────────────────────────────────────────────────────────
let entriesPage = 1, entriesPageSize = 10, entriesSearch = '';
let entriesSearchTimer = null;

function sanitizeSearchTerm(term) {
  return term.trim().replace(/[,()%]/g, '');
}

// 入力が速いと前のクエリが後から返って新しい結果を上書きすることがある。
// 発行順に番号を振り、最新の応答だけを描画する。
let _entriesQuerySeq = 0;

async function loadEntries() {
  const seq = ++_entriesQuerySeq;
  const section  = document.getElementById('entries-section');
  const list     = document.getElementById('entries-list');
  const pageInfo = document.getElementById('entries-page-info');

  const term = sanitizeSearchTerm(entriesSearch);
  let query = sb.from('entries').select('*', { count: 'exact' }).order('date', { ascending: false });
  if (term) {
    query = query.or(`jp.ilike.%${term}%,en1.ilike.%${term}%,en2.ilike.%${term}%,corrected.ilike.%${term}%`);
  }
  const from = (entriesPage - 1) * entriesPageSize;
  const to   = from + entriesPageSize - 1;
  const { data, count, error } = await query.range(from, to);
  if (seq !== _entriesQuerySeq) return; // より新しい検索が走っている

  // エラーを捨てると読み込み失敗が「まだ日記がありません」と表示され、
  // データが消えたように見えてしまう
  if (error) {
    section.style.display = 'block';
    list.innerHTML = `<div class="empty-state-small">${escapeHtml(t('error-load-entries'))}</div>`;
    pageInfo.textContent = '';
    showToast(t('error-load-entries'), 'error');
    return;
  }

  if (!count && !term) { section.style.display = 'none'; return; }
  section.style.display = 'block';

  const totalPages = Math.max(1, Math.ceil((count || 0) / entriesPageSize));
  if (entriesPage > totalPages) { entriesPage = totalPages; return loadEntries(); }

  if (!data || !data.length) {
    list.innerHTML = `<div class="empty-state-small">${escapeHtml(t(term ? 'entries-no-results' : 'entries-empty'))}</div>`;
  } else {
    list.innerHTML = data.map(e => `
      <div class="entry-card" onclick="openEntryDetail(${e.id})">
        <div class="entry-date">${fmtDate(e.date)}</div>
        <div class="entry-preview">${escapeHtml(e.jp)}</div>
      </div>
    `).join('');
  }

  pageInfo.textContent = `${entriesPage} / ${totalPages}`;
  document.getElementById('entries-prev').disabled = entriesPage <= 1;
  document.getElementById('entries-next').disabled = entriesPage >= totalPages;
}

function onEntriesSearchInput(value) {
  entriesSearch = value;
  entriesPage = 1;
  clearTimeout(entriesSearchTimer);
  entriesSearchTimer = setTimeout(loadEntries, 300);
}
function changeEntriesPageSize(size) {
  entriesPageSize = Number(size);
  entriesPage = 1;
  loadEntries();
}
function entriesPrevPage() { if (entriesPage > 1) { entriesPage--; loadEntries(); } }
function entriesNextPage() { entriesPage++; loadEntries(); }

const ENTRY_EDIT_FIELDS = ['jp', 'en1', 'en2', 'corrected'];
let _modalEntryId = null;
let _modalEntryData = null;

async function openEntryDetail(id) {
  const { data } = await sb.from('entries').select('*').eq('id', id).single();
  if (!data) return;
  _modalEntryId   = data.id;
  _modalEntryData = data;
  document.getElementById('detail-date').textContent      = fmtDate(data.date);
  document.getElementById('detail-jp').textContent        = data.jp || '—';
  document.getElementById('detail-en1').textContent       = data.en1 || '—';
  document.getElementById('detail-en2').textContent       = data.en2 || '—';
  // 編集は _modalEntryData から読むので、ここをHTMLにしても編集・保存には影響しない。
  // 添削文を編集したあとは used_words が一致しなくなるが、見つからない語は黙って捨てる。
  document.getElementById('detail-corrected').innerHTML =
    highlightUsedWords(data.corrected || '—', data.feedback?.used_words);
  _modalCorrectedText = data.corrected || '';
  document.getElementById('detail-speech-result').style.display = 'none';
  document.getElementById('detail-speech-text').textContent = '';
  document.getElementById('detail-word-feedback').innerHTML = '';
  document.getElementById('detail-pron-tips').style.display = 'none';
  document.getElementById('detail-pron-tips').innerHTML = '';
  _lastTipsKey['detail-pron-tips'] = '';
  renderFirstAttemptBadge(DETAIL_CTX, data.pronunciation_first_attempt || null);
  renderFeedback(data.feedback || {}, 'detail-feedback-text');
  if (data.feedback?.categories) {
    renderCategorizedFeedback(data.feedback.categories, 'detail-corrections-box', 'detail-corrections-list');
  } else {
    renderCorrections(data.feedback?.corrections || [], 'detail-corrections-box', 'detail-corrections-list');
  }
  setEntryEditMode(false);

  document.querySelectorAll('.tab').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-btn, .bottom-tab-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-entry-detail').classList.add('active');
  window.scrollTo({ top: 0 });
}

function backToEntries() { switchTab('entries'); }

function setEntryEditMode(on) {
  ENTRY_EDIT_FIELDS.forEach(f => {
    document.getElementById('detail-' + f).style.display = on ? 'none' : 'block';
    document.getElementById('detail-' + f + '-edit').style.display = on ? 'block' : 'none';
  });
  document.getElementById('detail-edit-btn').style.display = on ? 'none' : 'inline-block';
  document.getElementById('detail-edit-actions').style.display = on ? 'block' : 'none';
}

function toggleEntryEdit() {
  ENTRY_EDIT_FIELDS.forEach(f => {
    document.getElementById('detail-' + f + '-edit').value = _modalEntryData[f] || '';
  });
  setEntryEditMode(true);
}

function cancelEntryEdit() { setEntryEditMode(false); }

async function saveEntryEdit() {
  const vals = {};
  ENTRY_EDIT_FIELDS.forEach(f => { vals[f] = document.getElementById('detail-' + f + '-edit').value.trim(); });
  const { error } = await sb.from('entries').update(vals).eq('id', _modalEntryId);
  if (error) { showToast(t('error-save') + error.message, 'error'); return; }
  _modalEntryData = { ..._modalEntryData, ...vals };
  ENTRY_EDIT_FIELDS.forEach(f => {
    document.getElementById('detail-' + f).textContent = vals[f] || '—';
  });
  _modalCorrectedText = vals.corrected || '';
  setEntryEditMode(false);
  await loadEntries();
}

// ── Vocab ─────────────────────────────────────────────────────────────────
// 単語カードの絵は Iconify のピクトグラムを使う。Worker が中継し、
// 語ごとに KV へキャッシュする（worker/src/index.js）。
//
// 生成AI → ストックフォト → ピクトグラム と変えてきた経緯:
//   1. 生成AIは grateful のような抽象語で絵にならず、行ごとに生成を頼むので遅かった
//   2. 写真は「きれいに見えること」が目的なので、deadline を引くと
//      締め切りっぽい雰囲気の机が返ってきて、狙った語を指さない
//   3. ピクトグラムは「一つの概念を伝えること」だけが目的で、52pxでも潰れない。
//      SVGなので色を指定でき、コーラルのパレットに揃えられる
//
// 表示するかどうかは端末ごとの設定としてlocalStorageに持つ（既定はオン）。
// profilesテーブルに列を足すと手動マイグレーションが必要になるため。
function vocabImagesEnabled() { return LS.get('vocabImages') !== '0'; }
function setVocabImagesEnabled(on) { LS.set('vocabImages', on ? '1' : '0'); }

// image_url は3つの状態を持つ。列を増やさずに「意図的に絵なし」を表すため。
//   null … まだ探していない（自動で探す対象）
//   ''   … 利用者が「アイコンを外す」を選んだ（探し直さない）
//   URL  … 選ばれたアイコン。image_credit に出所が入る
// 写真時代に保存された行は作り直す（アイコンと写真が混在すると見た目が割れる）。
function needsVocabPhoto(v) {
  if (!v) return false;
  if (v.image_url == null) return true;
  const src = v.image_credit && v.image_credit.source;
  return !!v.image_url && src !== undefined && !PHOTO_SOURCES[src];
}

const PHOTO_WORDS_PER_REQUEST = 20;   // Worker側の MAX_PHOTO_WORDS と揃える

// アイコンの出所。ライセンス表示のためにセット名とリンクを出す。
// 保存済みの行が指す出所から表示を決める（将来ほかを足しても壊れない）。
const PHOTO_SOURCES = {
  iconify: { label: 'Iconify', home: 'https://iconify.design/' },
};

// アイコンの色。style.css の --accent-on-white-text と同じ値にすること。
// SVGのURLに直接入れる必要があるのでここだけ値を複製している。
// ズレは scripts/check-contrast.mjs が検出する。
const ICON_COLOR = '#DB3A00';

// "ph:coffee" → https://api.iconify.design/ph/coffee.svg?color=...&height=...
function iconUrl(icon, height) {
  if (!/^[a-z0-9-]+:[a-z0-9-]+$/.test(String(icon || ''))) return '';
  const [prefix, name] = icon.split(':');
  return `https://api.iconify.design/${prefix}/${name}.svg`
    + `?color=${encodeURIComponent(ICON_COLOR)}&height=${height}`;
}

// この語はもう探した、という記録。見つからなかった語を描画ごとに
// 探し直して無限に往復するのを防ぐ（リロードすればまた探す）。
const _photoTried = new Set();

// Workerへ渡す検索語。英単語そのまま引き、0件のときだけWorker側でAIが言い換える。
// Worker側でも同じ条件で弾くが、無駄な往復を減らすため手前でも揃えておく。
function photoQuery(en) {
  const w = String(en || '').trim().toLowerCase();
  if (!w || w.length > 40) return '';
  return /^[a-z][a-z0-9 '-]*$/.test(w) ? w : '';
}

// Workerの応答をそのまま信じない。表示とクレジットに使うものだけ取り出す。
function photoCandidate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const https = v => (typeof v === 'string' && v.startsWith('https://') ? v : '');
  const source = PHOTO_SOURCES[raw.source] ? raw.source : '';
  const small = iconUrl(raw.icon, 64);    // 一覧の52pxサムネイル
  const large = iconUrl(raw.icon, 220);   // モーダルの大きい表示
  if (!small || !large || !source) return null;
  return {
    icon: String(raw.icon),
    name: String(raw.set || '').slice(0, 60),
    license: String(raw.license || '').slice(0, 60),
    page: https(raw.page),
    small, large, source,
  };
}

// 保存するのは表示とライセンス表示に必要なものだけ。
// icon も残しておくと、配色を変えたくなったときURLを作り直せる。
function photoPatch(c) {
  return {
    image_url: c.small,
    image_credit: {
      name: c.name, page: c.page, large: c.large,
      source: c.source, icon: c.icon, license: c.license,
    },
  };
}

// アイコンは飾りなので、失敗しても例外を投げずに空で返す。
// 呼び出し側（単語の保存）を巻き添えにしない。
async function fetchVocabPhotos(words) {
  const out = new Map();
  if (!vocabImagesEnabled()) return out;
  const list = [...new Set((words || []).map(photoQuery).filter(Boolean))]
    .slice(0, PHOTO_WORDS_PER_REQUEST);
  if (!list.length) return out;
  try {
    const data = await _postWorker({ action: 'photo', words: list }, 12000);
    for (const [word, raw] of Object.entries((data && data.photos) || {})) {
      const candidates = (Array.isArray(raw) ? raw : []).map(photoCandidate).filter(Boolean);
      if (candidates.length) out.set(word, candidates);
    }
  } catch (e) {
    console.warn('写真の取得に失敗しました（単語の記録には影響しません）', e);
  }
  return out;
}

// 保存済みの行に写真を当てる。単語はもう保存されているので、
// ここで失敗しても記録は失われない。戻り値は更新できた件数。
async function attachVocabPhotos(rows) {
  const targets = (rows || []).filter(r => r && photoQuery(r.en));
  if (!targets.length) return 0;
  // 取得の成否にかかわらず「探した」と記録する。失敗を無限に繰り返さないため。
  targets.forEach(r => _photoTried.add(photoQuery(r.en)));

  const photos = await fetchVocabPhotos(targets.map(r => r.en));
  if (!photos.size) return 0;

  let updated = 0;
  for (const row of targets) {
    const candidates = photos.get(photoQuery(row.en));
    if (!candidates) continue;
    // 挿入直後は id が手元に無いので、その場合は en で引く（RLSで自分の行だけ）
    const q = sb.from('vocab').update(photoPatch(candidates[0]));
    const { error } = row.id ? await q.eq('id', row.id) : await q.eq('en', row.en);
    if (error) {
      if (isMissingImageColumn(error)) { warnMissingImageColumn(); break; }
      console.warn('写真の保存に失敗しました', error);
      break;
    }
    updated++;
  }
  return updated;
}

// 写真の取得は最長12秒かかるので、単語の保存を待たせない。
// 取れたら静かに差し替える。テストから待てるように最後の処理を保持しておく。
let _vocabPhotoWork = Promise.resolve(0);
function queueVocabPhotos(rows) {
  _vocabPhotoWork = attachVocabPhotos(rows)
    .then(n => (n ? renderVocab().then(() => n) : n))
    .catch(e => { console.warn('写真の付与に失敗しました', e); return 0; });
  return _vocabPhotoWork;
}


// ── 単語の書き込み ────────────────────────────────────────────────────────
// 単語カードの写真は飾りであって、単語そのものの記録を止めてよい理由にはならない。
// ところが画像用の列が未作成の環境では PostgREST が挿入を丸ごと拒否し、
// 単語の追加だけでなく日記の保存まで巻き添えで失敗する。
// 列が無いと分かったら写真を諦めて記録だけ通す。
let _vocabImageColumnMissing = false;
const VOCAB_IMAGE_COLUMNS = ['image_url', 'image_credit'];

// PostgREST はスキーマキャッシュに無い列を PGRST204 で返す
function isMissingImageColumn(error) {
  if (!error) return false;
  const msg = String(error.message || '');
  if (error.code !== 'PGRST204' && !/schema cache/i.test(msg)) return false;
  return VOCAB_IMAGE_COLUMNS.some(col => msg.includes(col));
}

// 一度しか出さない。毎回出すと記録のたびに警告が出て鬱陶しい。
function warnMissingImageColumn() {
  if (warnMissingImageColumn._warned) return;
  warnMissingImageColumn._warned = true;
  _vocabImageColumnMissing = true;
  showToast(t('warn-vocab-no-image-column'), 'warn');
}

// 挿入・更新に渡す1行分のオブジェクトを組み立てる。
// 写真は保存後に別便で当てるので、ここでは画像の列を一切送らない。
// こうしておくと、単語の追加と日記の保存が画像の列に依存しなくなる。
function vocabRow(word, { includeDefaults = false } = {}) {
  const row = { en: word.en, jp: word.jp, note: word.note || '' };
  if (includeDefaults) {
    row.correct = 0;
    row.wrong = 0;
    row.user_id = currentUserId;
  }
  return row;
}

// 画像の列が無い環境では、その列を外して1回だけやり直す。
// 成功したらセッション中は覚えておき、以降は最初から送らない。
async function writeVocab(run, rows) {
  const { error } = await run(rows);
  if (!error) return { ok: true };
  if (!isMissingImageColumn(error)) return { ok: false, error };

  const stripped = rows.map(r => {
    const copy = { ...r };
    VOCAB_IMAGE_COLUMNS.forEach(col => { delete copy[col]; });
    return copy;
  });
  const retry = await run(stripped);
  if (retry.error) return { ok: false, error: retry.error };
  warnMissingImageColumn();
  return { ok: true };
}

// 写真だけを更新する。writeVocab は画像の列を外して再試行する関数なので、
// 画像しか入っていない更新には使えない（外すと空の更新になってしまう）。
async function savePhotoPatch(id, patch) {
  const { error } = await sb.from('vocab').update(patch).eq('id', id);
  if (!error) return true;
  if (isMissingImageColumn(error)) { warnMissingImageColumn(); return false; }
  showToast(t('error-vocab') + error.message, 'error');
  return false;
}

// 単語帳の主な用途は「見る・復習する」なので、追加フォームは畳んでおく。
// 以前は3入力＋ボタンが常時トップを占有し、6語しかなくても
// 1語目からスクロールが必要だった。
function toggleVocabAdd(force) {
  const box = document.getElementById('vocab-add');
  const btn = document.getElementById('vocab-add-toggle');
  if (!box || !btn) return;
  const open = force === undefined ? box.style.display === 'none' : !!force;
  box.style.display = open ? 'flex' : 'none';
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  btn.textContent = open ? t('btn-vocab-add-close') : t('btn-vocab-add-open');
  if (open) document.getElementById('v-en').focus();
}

async function addVocab() {
  const en   = document.getElementById('v-en').value.trim();
  const jp   = document.getElementById('v-jp').value.trim();
  const note = document.getElementById('v-note').value.trim();
  if (!en || !jp) { showToast(t('alert-vocab-fill'), 'warn'); return; }
  const res = await writeVocab(rows => sb.from('vocab').insert(rows),
    [vocabRow({ en, jp, note }, { includeDefaults: true })]);
  if (!res.ok) { showToast(t('error-vocab') + res.error.message, 'error'); return; }
  document.getElementById('v-en').value = '';
  document.getElementById('v-jp').value = '';
  document.getElementById('v-note').value = '';
  // 候補を残すと、次に足す語の候補として誤解される
  document.getElementById('v-alts').innerHTML = '';
  invalidateQuiz();
  await renderVocab();
  queueVocabPhotos([{ en }]);
}

// 複数語をまとめて単語帳に入れる。既存の語と、同じバッチ内の重複を除いてから挿入する。
// 日記の保存と独り言レポートの両方から呼ぶため、saveDiary からここへ切り出した。
// 戻り値は実際に追加された語の配列（呼び出し側が件数を表示するため）。
async function addVocabBatch(words) {
  if (!words || !words.length) return [];

  const { data: existing, error: readError } = await sb.from('vocab').select('en').limit(VOCAB_LIMIT);
  if (readError) { showToast(t('error-vocab') + readError.message, 'error'); return []; }

  const existingSet = new Set((existing || []).map(v => String(v.en || '').toLowerCase()));
  const seenInBatch = new Set();
  const toAdd = words.filter(w => {
    const key = String(w.en || '').trim().toLowerCase();
    if (!key || existingSet.has(key) || seenInBatch.has(key)) return false;
    seenInBatch.add(key);
    return true;
  });
  if (!toAdd.length) return [];

  const res = await writeVocab(rows => sb.from('vocab').insert(rows),
    toAdd.map(w => vocabRow(w, { includeDefaults: true })));
  // 失敗を黙って捨てると「◯語追加しました」と嘘のトーストが出る
  if (!res.ok) { showToast(t('error-vocab') + res.error.message, 'error'); return []; }

  invalidateQuiz();
  // 写真は待たない。日記の保存を最長12秒も止めてしまうため。
  queueVocabPhotos(toAdd);
  return toAdd;
}
async function deleteVocab(id) {
  const ok = await showConfirm({ message: t('confirm-delete-word'), okLabel: t('btn-delete'), danger: true });
  if (!ok) return;
  const { error } = await sb.from('vocab').delete().eq('id', id);
  if (error) { showToast(t('error-vocab') + error.message, 'error'); return; }
  invalidateQuiz();
  await renderVocab();
  showToast(t('toast-word-deleted'), 'success');
}
let allVocab = [];
let vocabSearch = '';
let editingVocabId = null;

// PostgRESTは上限未指定だと1000行で黙って打ち切る。SRSの出題プールや
// 重複判定が静かに狂うのを避けるため、どのクエリにも明示的に上限を置く。
const VOCAB_LIMIT = 2000;

async function renderVocab() {
  const { data, error } = await sb.from('vocab')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(VOCAB_LIMIT);
  if (error) { showToast(t('error-load-vocab') + error.message, 'error'); return; }
  allVocab = data || [];
  editingVocabId = null;
  filterAndRenderVocab();
  backfillVocabPhotos();
}

// 写真がまだ無い行を、1回の描画につき1リクエストぶんだけ埋める。
// 探した語は _photoTried に入るので、見つからなくても描画ごとに探し直さない。
// 20語を超える場合は、埋まるたびの再描画で次の20語に進んで自然に収束する。
function backfillVocabPhotos() {
  if (!vocabImagesEnabled() || _vocabImageColumnMissing) return;
  const pending = allVocab
    .filter(v => needsVocabPhoto(v) && !_photoTried.has(photoQuery(v.en)))
    .slice(0, PHOTO_WORDS_PER_REQUEST);
  if (pending.length) queueVocabPhotos(pending);
}

function startEditVocab(id) { editingVocabId = id; filterAndRenderVocab(); }
function cancelEditVocab() { editingVocabId = null; filterAndRenderVocab(); }
async function saveEditVocab(id) {
  const en   = document.getElementById(`ve-en-${id}`).value.trim();
  const jp   = document.getElementById(`ve-jp-${id}`).value.trim();
  const note = document.getElementById(`ve-note-${id}`).value.trim();
  if (!en || !jp) { showToast(t('alert-vocab-fill'), 'warn'); return; }
  const patch = vocabRow({ en, jp, note });
  // 単語そのものが変わったら、前の単語で選んだ写真は合わないので探し直す
  const prev = allVocab.find(v => v.id === id);
  const enChanged = prev && String(prev.en || '').toLowerCase() !== en.toLowerCase();
  if (enChanged && !_vocabImageColumnMissing) {
    patch.image_url = null;
    patch.image_credit = null;
  }
  const res = await writeVocab(rows => sb.from('vocab').update(rows[0]).eq('id', id), [patch]);
  if (!res.ok) { showToast(t('error-vocab') + res.error.message, 'error'); return; }
  editingVocabId = null;
  invalidateQuiz();
  await renderVocab();
}

function filterAndRenderVocab() {
  const list  = document.getElementById('vocab-list');
  const empty = document.getElementById('vocab-empty');
  const count = document.getElementById('vocab-count');

  const term = vocabSearch.trim().toLowerCase();
  const vocab = term
    ? allVocab.filter(v => v.en.toLowerCase().includes(term) || v.jp.toLowerCase().includes(term))
    : allVocab;

  renderVocabGarden();

  if (!vocab.length) {
    count.textContent = '';
    if (allVocab.length && term) {
      empty.style.display = 'none';
      list.innerHTML = `<div class="empty-state-small">${escapeHtml(t('vocab-no-results'))}</div>`;
    } else {
      list.innerHTML = '';
      empty.style.display = 'block';
    }
    return;
  }
  empty.style.display = 'none';
  count.textContent   = t('vocab-count-label').replace('{n}', vocab.length);
  list.innerHTML = vocab.map(v => {
    if (editingVocabId === v.id) {
      return `<div class="vocab-row vocab-row-editing">
        <input type="text" class="input" id="ve-en-${v.id}" value="${escapeHtml(v.en)}" />
        <input type="text" class="input" id="ve-jp-${v.id}" value="${escapeHtml(v.jp)}" />
        <textarea class="input" id="ve-note-${v.id}" rows="2">${escapeHtml(v.note||'')}</textarea>
        <button class="icon-btn" onclick="saveEditVocab(${v.id})" title="${escapeHtml(t('btn-save'))}" aria-label="${escapeHtml(t('btn-save'))}">💾</button>
        <button class="icon-btn" onclick="cancelEditVocab()" title="${escapeHtml(t('btn-cancel'))}" aria-label="${escapeHtml(t('btn-cancel'))}">✕</button>
      </div>`;
    }
    const total = (v.correct||0) + (v.wrong||0);
    const rate  = total ? Math.round(v.correct/total*100) : null;
    const cls   = rate===null ? 'rate-new' : rate>=70 ? 'rate-ok' : 'rate-ng';
    // 設定がオフなら保存済みのURLも読みに行かない（第三者へのリクエストを出さない）
    const imgSrc = vocabImagesEnabled() ? (v.image_url || '') : '';
    // 記憶の育ち具合。.vocab-rowはflex-wrapで、伸びるのは3つのテキストセルだけなので
    // flex-shrink:0 の要素を足しても既存レイアウトは潰れない。
    const stageTitle = `${t('stage-' + srsStageKey(v.srs_stage))} ・ ${t('review-next-label')} ${nextReviewLabel(v)}`;
    // 以前は8要素を横一列に並べていたが、iPhone幅では入りきらず2段に折り返して
    // 1語が縦に間延びしていた。英語に幅を譲るため、育ち具合と正答率は
    // 日本語と同じ行に置き、右端には操作ボタンだけを残す。
    // メモは中身があるときだけ出す（空のdivで高さを使わない）。
    return `<div class="vocab-row${isWeakWord(v) ? ' vocab-row-weak' : ''}">
      ${vocabThumb(v, imgSrc)}
      <div class="v-main">
        <div class="v-en">${escapeHtml(v.en)}</div>
        <div class="v-sub">
          <span class="v-jp">${escapeHtml(v.jp)}</span>
          <span class="v-stage" title="${escapeHtml(stageTitle)}" aria-label="${escapeHtml(stageTitle)}">${srsStageIcon(v.srs_stage)}</span>
          <span class="v-rate ${cls}">${rate===null ? t('vocab-untested') : rate+'%'}</span>
        </div>
        ${v.note ? `<div class="v-note">${escapeHtml(v.note)}</div>` : ''}
      </div>
      <div class="v-meta">
        <button class="icon-btn" onclick="startEditVocab(${v.id})" title="${escapeHtml(t('btn-edit'))}" aria-label="${escapeHtml(t('btn-edit'))} ${escapeHtml(v.en)}">✏️</button>
        <button class="icon-btn red" onclick="deleteVocab(${v.id})" title="${escapeHtml(t('btn-delete'))}" aria-label="${escapeHtml(t('btn-delete'))} ${escapeHtml(v.en)}">✕</button>
      </div>
    </div>`;
  }).join('');
}

// サムネイル。.vocab-row はモバイルで既に7要素あって余裕が無いので、
// ボタンを足すのではなく、元からあるサムネイル自体をタップ先にする。
// 写真が無い行は頭文字のタイルを出す（第三者へのリクエストは発生しない）。
function vocabThumb(v, imgSrc) {
  if (!vocabImagesEnabled()) return '';
  const label = `${t('aria-vocab-photo')} ${v.en}`;
  const initial = String(v.en || '?').trim().slice(0, 1).toUpperCase();
  // アイコンは透過SVGなので、頭文字と重ねると下の文字が透けて読めなくなる。
  // 写真のときのように重ねず、どちらか一方だけを描く。
  // 読み込みに失敗したらアイコンを消して、下の頭文字が出るようにする。
  const inner = imgSrc
    ? `<span class="v-thumb-fallback v-thumb-under" aria-hidden="true">${escapeHtml(initial)}</span>`
      + `<img class="v-thumb" src="${escapeHtml(imgSrc)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />`
    : `<span class="v-thumb-fallback" aria-hidden="true">${escapeHtml(initial)}</span>`;
  return `<button class="v-thumb-btn" onclick="openVocabPhoto(${v.id})" `
    + `title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${inner}</button>`;
}

// ── 写真の選び直し ────────────────────────────────────────────────────────
// アイコンセットのライセンス表示のため、一覧の52pxサムネイルではなく
// このモーダルでセット名・ライセンス・リンクを出す。
let _photoPick = null;   // { id, en, candidates, index }

async function openVocabPhoto(id) {
  const v = allVocab.find(x => x.id === id);
  if (!v) return;
  _photoPick = { id, en: v.en, candidates: [], index: -1 };
  renderVocabPhotoModal({ loading: true, row: v });
  openModal('vocab-photo-modal');

  if (!vocabImagesEnabled()) { renderVocabPhotoModal({ message: t('photo-off'), row: v }); return; }

  const photos = await fetchVocabPhotos([v.en]);
  // 待っている間に閉じられた／別の語を開いたら、古い結果を描かない
  if (!_photoPick || _photoPick.id !== id) return;
  const candidates = photos.get(photoQuery(v.en)) || [];
  _photoPick.candidates = candidates;
  // いま表示している写真が候補の何番目かを覚える。
  // そうしないと「別の写真にする」が同じ写真を出してしまう。
  _photoPick.index = candidates.findIndex(c => c.small === (v.image_url || ''));
  renderVocabPhotoModal({ row: v, message: candidates.length ? '' : t('photo-none') });
}

async function cycleVocabPhoto() {
  const p = _photoPick;
  if (!p || !p.candidates.length) return;
  p.index = (p.index + 1) % p.candidates.length;
  const patch = photoPatch(p.candidates[p.index]);
  if (!await savePhotoPatch(p.id, patch)) return;
  renderVocabPhotoModal({ row: { en: p.en, ...patch } });
  await renderVocab();
}

async function clearVocabPhoto() {
  const p = _photoPick;
  if (!p) return;
  // 空文字は「利用者が外した」の意味。nullに戻すと自動取得が拾い直してしまう。
  if (!await savePhotoPatch(p.id, { image_url: '', image_credit: null })) return;
  _photoPick = null;
  closeModal('vocab-photo-modal');
  showToast(t('toast-photo-cleared'));
  await renderVocab();
}

function renderVocabPhotoModal({ row = null, loading = false, message = '' } = {}) {
  const p = _photoPick;
  const en = (row && row.en) || (p && p.en) || '';
  document.getElementById('vocab-photo-word').textContent = en;

  const credit = (row && row.image_credit) || null;
  const large = (credit && credit.large) || (row && row.image_url) || '';
  document.getElementById('vocab-photo-frame').innerHTML = large
    ? `<img class="vocab-photo-img" src="${escapeHtml(large)}" alt="" referrerpolicy="no-referrer" />`
    : `<div class="vocab-photo-empty" aria-hidden="true">${escapeHtml(String(en || '?').slice(0, 1).toUpperCase())}</div>`;

  const creditEl = document.getElementById('vocab-photo-credit');
  if (loading) {
    creditEl.textContent = t('photo-loading');
  } else if (credit && credit.name) {
    // セット名とライセンスは提供元由来の外部文字列。属性にも本文にもエスケープして入れる。
    const src = PHOTO_SOURCES[credit.source] || PHOTO_SOURCES.iconify;
    const page = credit.page || src.home;
    const lic = credit.license ? `（${credit.license}）` : '';
    creditEl.innerHTML = `${escapeHtml(t('photo-credit'))} `
      + `<a href="${escapeHtml(page)}" target="_blank" rel="noopener noreferrer">${escapeHtml(credit.name)}</a>`
      + escapeHtml(lic)
      + ` / <a href="${escapeHtml(src.home)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label)}</a>`;
  } else {
    creditEl.textContent = message;
  }

  document.getElementById('vocab-photo-next').disabled = !(p && p.candidates.length);
}

// 単語帳ヘッダーの「🌸12 🌷8 🌿15 🌱20 ／ 苦手5語」チップ。
// #vocab-count は textContent 前提なので、兄弟の専用コンテナに描く。
function renderVocabGarden() {
  const el = document.getElementById('vocab-garden');
  if (!el) return;
  if (!allVocab.length) { el.innerHTML = ''; el.style.display = 'none'; return; }

  const g = computeGardenCounts(allVocab);
  const chips = [
    { icon: '🌸', n: g.bloom,  key: 'bloom'  },
    { icon: '🌷', n: g.bud,    key: 'bud'    },
    { icon: '🌿', n: g.sprout, key: 'sprout' },
    { icon: '🌱', n: g.seed,   key: 'seed'   },
  ].filter(c => c.n > 0);

  const weak = weakVocab(allVocab).length;
  el.style.display = 'flex';
  el.innerHTML = chips.map(c =>
    `<span class="stat-chip" title="${escapeHtml(t('stage-' + c.key))}">${c.icon} <strong>${c.n}</strong></span>`
  ).join('') + (weak
    ? `<span class="stat-chip chip-weak">${escapeHtml(t('vocab-weak-chip').replace('{n}', weak))}</span>`
    : '');
}

// 1打鍵ごとにリスト全体のHTMLを組み直すと（1行につき画像1枚）重いのでデバウンスする
let vocabSearchTimer = null;
function onVocabSearchInput(value) {
  vocabSearch = value;
  clearTimeout(vocabSearchTimer);
  vocabSearchTimer = setTimeout(filterAndRenderVocab, 180);
}

// ── SRS（間隔反復・エビングハウスの忘却曲線を参考にした固定ステージ方式） ──
const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 14, 30, 90];

async function fetchDueVocab(limit = 20, preloaded = null) {
  const vocab = preloaded || (await sb.from('vocab').select('*').limit(VOCAB_LIMIT)).data || [];
  const now = Date.now();
  const due = vocab
    .filter(v => new Date(v.next_review_at || 0).getTime() <= now)
    .sort((a, b) => new Date(a.next_review_at || 0) - new Date(b.next_review_at || 0));
  if (due.length >= limit) return due.slice(0, limit).sort(() => Math.random() - 0.5);
  const dueIds = new Set(due.map(v => v.id));
  const notDue = vocab.filter(v => !dueIds.has(v.id));
  // まだ期限が来ていない単語は、理解度（srs_stage）が低いほど出やすいよう重み付けして補充
  const weighted = notDue
    .map(v => ({ v, w: Math.random() / (1 + (v.srs_stage || 0)) }))
    .sort((a, b) => b.w - a.w)
    .map(x => x.v);
  return due.concat(weighted.slice(0, limit - due.length)).sort(() => Math.random() - 0.5);
}

function computeSrsUpdate(v, isOk) {
  const stage = isOk
    ? Math.min((v.srs_stage || 0) + 1, SRS_INTERVALS_DAYS.length - 1)
    : Math.max((v.srs_stage || 0) - 2, 0);
  return {
    srs_stage: stage,
    next_review_at: new Date(Date.now() + SRS_INTERVALS_DAYS[stage] * 86400000).toISOString(),
    last_reviewed_at: new Date().toISOString(),
  };
}

// ── 記憶の育ち具合（Word Garden） ──────────────────────────────────────────
// srs_stage 0〜6 を 芽→双葉→つぼみ→花 の4段階に畳んで見せる。
// SRSは以前から動いていたが画面に一切出ておらず、「賢く出題されている」ことが
// ユーザーから見えていなかった。
const SRS_STAGE_ICONS = ['🌱', '🌱', '🌿', '🌿', '🌷', '🌷', '🌸'];
const SRS_STAGE_KEYS  = ['seed', 'seed', 'sprout', 'sprout', 'bud', 'bud', 'bloom'];

function srsStageIndex(stage) {
  const s = Math.max(0, Math.min(SRS_INTERVALS_DAYS.length - 1, stage || 0));
  return s;
}
function srsStageIcon(stage) { return SRS_STAGE_ICONS[srsStageIndex(stage)]; }
function srsStageKey(stage)  { return SRS_STAGE_KEYS[srsStageIndex(stage)]; }

// 「あと3日」「今日」のように残り日数を返す
function nextReviewLabel(v) {
  const at = v.next_review_at ? new Date(v.next_review_at) : null;
  if (!at || Number.isNaN(at.getTime())) return t('review-due-now');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = new Date(at); due.setHours(0, 0, 0, 0);
  const days = Math.round((due - today) / 86400000);
  if (days <= 0) return t('review-due-now');
  if (days === 1) return t('review-due-tomorrow');
  return t('review-due-days').replace('{n}', days);
}

// 苦手判定。win_streak列を足さずに既存のcorrect/wrongだけで決める。
// 正解を重ねて正答率が60%を超えた時点で自動的に苦手から外れる＝卒業。
function isWeakWord(v) {
  const wrong = v.wrong || 0;
  const total = (v.correct || 0) + wrong;
  return wrong >= 2 && total > 0 && (v.correct || 0) / total < 0.6;
}

function weakVocab(list) { return (list || []).filter(isWeakWord); }

// ── Quiz ──────────────────────────────────────────────────────────────────
let queue=[], currentCard=null, qStats={ok:0,ng:0,streak:0};
// 「苦手だけ」トグルの状態。出題プールの絞り込みにだけ使い、出題形式は変えない。
let weakOnlyMode = false;

function renderWeakToggle() {
  const wrap = document.getElementById('weak-toggle-wrap');
  const btn  = document.getElementById('weak-toggle-btn');
  if (!wrap || !btn) return;
  const weak = weakVocab(allVocab);
  // 該当0件なら押せても意味がないので出さない
  wrap.style.display = weak.length ? 'flex' : 'none';
  if (!weak.length) weakOnlyMode = false;
  btn.classList.toggle('active', weakOnlyMode);
  btn.setAttribute('aria-pressed', String(weakOnlyMode));
  btn.textContent = t('quiz-weak-only').replace('{n}', weak.length);
}

function toggleWeakOnly() {
  weakOnlyMode = !weakOnlyMode;
  renderWeakToggle();
  startQuiz();
}

async function startQuiz() {
  const { data: vocab } = await sb.from('vocab').select('*').limit(VOCAB_LIMIT);
  allVocab = vocab || [];
  const empty=document.getElementById('quiz-empty'), area=document.getElementById('quiz-area');
  if (!allVocab.length) { empty.style.display='block'; area.style.display='none'; renderWeakToggle(); return; }
  empty.style.display='none'; area.style.display='block';
  renderWeakToggle();
  const pool = weakOnlyMode ? weakVocab(allVocab) : allVocab;
  const due = await fetchDueVocab(30, pool);
  queue = due.map(v => {
    const type = pickQuestionType();
    const dir = type === 'listen' ? 'en2jp' : (Math.random()<0.5?'en2jp':'jp2en');
    return { v, dir, type };
  });
  qStats={ok:0,ng:0,streak:0};
  document.getElementById('quiz-input').style.display='block';
  document.querySelector('.quiz-actions').style.display='flex';
  nextQ();
}
// 出題形式：recall=タイピング想起、mc=4択、listen=リスニング（英語音声→和訳入力）
function pickQuestionType() {
  const types = ['recall', 'listen'];
  if (allVocab.length >= 4) types.push('mc', 'mc');
  return types[Math.floor(Math.random()*types.length)];
}
function pickDistractors(v, dir, count=3) {
  const field = dir === 'en2jp' ? 'jp' : 'en';
  const correctKey = String(v[field]||'').trim().toLowerCase();
  const seen = new Set([correctKey]);
  const picked = [];
  allVocab
    .filter(o => o.id !== v.id && o[field] && o[field].trim())
    .sort(() => Math.random() - 0.5)
    .forEach(o => {
      const key = o[field].trim().toLowerCase();
      if (seen.has(key) || picked.length >= count) return;
      seen.add(key);
      picked.push(o[field]);
    });
  return picked;
}
function nextQ() {
  const banner=document.getElementById('result-banner');
  banner.style.display='none'; banner.className='result-banner';
  document.getElementById('hint-text').style.display='none';
  document.getElementById('hint-btn').textContent=t('btn-hint');
  if (!queue.length) {
    const total=qStats.ok+qStats.ng;
    if (total > 0) LS.set('missionQuiz:' + todayISO(), '1');
    document.getElementById('quiz-word').textContent=t('quiz-complete');
    document.getElementById('quiz-dir').textContent=total ? t('quiz-rate')+Math.round(qStats.ok/total*100)+'%' : '';
    document.getElementById('quiz-input').style.display='none';
    document.getElementById('quiz-choices').style.display='none';
    document.getElementById('quiz-listen-btn').style.display='none';
    document.querySelector('.quiz-actions').style.display='none';
    document.getElementById('hint-btn').style.display='none';
    updateQStats(false); return;
  }
  currentCard=queue.shift();
  document.getElementById('hint-btn').style.display='block';
  renderQuizCard(currentCard);
  document.getElementById('quiz-input').focus();
  updateQStats(true);
}
function renderQuizCard(card) {
  if (typeof mascotResetQuizMood === 'function') mascotResetQuizMood();
  const cardEl = document.querySelector('#quiz-flashcard-area .quiz-card');
  if (cardEl) { cardEl.classList.remove('card-enter'); void cardEl.offsetWidth; cardEl.classList.add('card-enter'); }
  const {v,dir,type}=card;
  const input=document.getElementById('quiz-input');
  input.disabled=false;
  input.value='';
  document.getElementById('hint-text').textContent = v.note||'—';

  const isListen = type === 'listen';
  const isMc = type === 'mc';

  document.getElementById('quiz-dir').textContent = isListen
    ? t('quiz-dir-listen')
    : t(dir==='en2jp'?'quiz-dir-en2jp':'quiz-dir-jp2en');
  document.getElementById('quiz-word').textContent = isListen ? '🔊' : (dir==='en2jp'?v.en:v.jp);

  const listenBtn = document.getElementById('quiz-listen-btn');
  listenBtn.style.display = isListen ? 'inline-block' : 'none';
  if (isListen) setTimeout(() => speakText(v.en, null, { btnId: null }), 300);

  const choicesEl = document.getElementById('quiz-choices');
  choicesEl.innerHTML = '';
  if (isMc) {
    const correctText = dir==='en2jp'?v.jp:v.en;
    const options = pickDistractors(v, dir, 3).concat([correctText]).sort(() => Math.random()-0.5);
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-choice-btn';
      btn.textContent = opt;
      btn.onclick = () => checkChoice(btn, opt === correctText, correctText);
      choicesEl.appendChild(btn);
    });
  }
  choicesEl.style.display = isMc ? 'grid' : 'none';
  input.style.display = isMc ? 'none' : 'block';
  document.querySelector('.quiz-actions').style.display = isMc ? 'none' : 'flex';
}
function playQuizAudio() { if (currentCard) speakText(currentCard.v.en, null, { btnId: null }); }
// trim・小文字化・全角半角統一(NFKC)・カタカナ→ひらがな
function normalizeAnswer(s) {
  let x = String(s).trim().toLowerCase().normalize('NFKC');
  x = x.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  return x.replace(/\s+/g, ' ').trim();
}
function stripArticle(s) { return s.replace(/^(a|an|the)\s+/, ''); }

// 複数訳語（、 , / ・ ;区切り）のいずれか一致で正解。英語は冠詞無視+軽微なタイポ許容
function judgeAnswer(ans, correct) {
  const a = normalizeAnswer(ans);
  if (!a) return { ok: false, typo: false };
  for (const cand of String(correct).split(/[、,/・;；]/)) {
    const c = normalizeAnswer(cand);
    if (!c) continue;
    if (a === c) return { ok: true, typo: false };
    const as = stripArticle(a), cs = stripArticle(c);
    if (as === cs) return { ok: true, typo: false };
    if (cs.length >= 5 && /^[\x20-\x7e]+$/.test(cs) && levenshtein(as, cs) === 1) {
      return { ok: true, typo: true };
    }
  }
  return { ok: false, typo: false };
}

async function checkAnswer() {
  const input=document.getElementById('quiz-input');
  const ans=input.value.trim();
  if (!ans||!currentCard) return;
  const {v,dir}=currentCard;
  const correct=dir==='en2jp'?v.jp:v.en;
  const { ok: isOk, typo } = judgeAnswer(ans, correct);
  input.disabled=true;
  await recordQuizResult(isOk, correct, currentCard, typo);
}
function checkChoice(btn, isOk, correctText) {
  Array.from(document.getElementById('quiz-choices').children).forEach(b => b.disabled = true);
  btn.classList.add(isOk ? 'choice-correct' : 'choice-wrong');
  recordQuizResult(isOk, correctText, currentCard, false);
}
// 単語1語の正誤をSRSと単語帳に反映する。出題形式に依存しないので、
// 単語テストからも日記クイズからも呼べる。
// 戻り値の graduated は「苦手単語から卒業した」フラグ（回答前後で判定が変わったか）。
async function applySrsResult(v, isOk) {
  const wasWeak = isWeakWord(v);
  const srs = computeSrsUpdate(v, isOk);
  const delta = isOk ? { correct: (v.correct || 0) + 1 } : { wrong: (v.wrong || 0) + 1 };

  const { error } = await sb.from('vocab').update({ ...delta, ...srs }).eq('id', v.id);
  if (error) { showToast(t('error-srs') + error.message, 'error'); return { ok: false, graduated: false }; }

  // allVocabはホームの「復習する単語」件数と単語帳表示の元データ。ここを更新しないと、
  // 復習し終えた単語がいつまでも期限切れとして数えられる。
  Object.assign(v, delta, srs);
  const inList = allVocab.find(x => x.id === v.id);
  if (inList && inList !== v) Object.assign(inList, delta, srs);
  LS.set('missionReview:' + todayISO(), '1');

  return { ok: true, graduated: wasWeak && !isWeakWord(v) };
}

// 苦手を卒業したらコトラが祝う（単語テスト・日記クイズ共通）
function celebrateGraduation(slotId, word) {
  showToast(t('toast-weak-graduated').replace('{word}', word), 'success');
  if (typeof kotoraSay === 'function') kotoraSay(slotId, 'weak-graduate', { vars: { word } });
}

async function recordQuizResult(isOk, correctText, card, typo=false) {
  const {v} = card;
  const banner=document.getElementById('result-banner');
  banner.style.display='block';
  if (isOk) {
    qStats.ok++; qStats.streak++;
    banner.className='result-banner result-ok';
    banner.textContent=t('quiz-correct')+correctText+'」'+(typo?t('quiz-typo-note'):'');
    if (qStats.streak > 0 && qStats.streak % 5 === 0) showToast(`🔥 ${qStats.streak} ${t('quiz-streak-toast')}`);
  } else {
    qStats.ng++; qStats.streak=0;
    banner.className='result-banner result-ng';
    banner.textContent=t('quiz-wrong')+correctText+'」';
  }
  const { graduated } = await applySrsResult(v, isOk);
  pulseQuizCard(isOk, document.querySelector('#quiz-flashcard-area .quiz-card'));
  if (typeof mascotReactQuiz === 'function') mascotReactQuiz(isOk);
  updateQStats(true);
  if (graduated) celebrateGraduation('quiz-mascot', v.en);
  setTimeout(nextQ,1600);
}
// card は対象の .quiz-card 要素。省略時に document.querySelector('.quiz-card') へ
// 落とすと、モードが増えたときに常に先頭のカードが光ってしまう。
function pulseQuizCard(isOk, card) {
  if (!card) return;
  const cls = isOk ? 'card-correct-pulse' : 'card-wrong-pulse';
  card.classList.add(cls);
  setTimeout(() => card.classList.remove(cls), 400);
}
function skipQ() { if(currentCard){queue.push(currentCard);nextQ();} }
function toggleHint() {
  const el=document.getElementById('hint-text'),btn=document.getElementById('hint-btn');
  const vis=el.style.display!=='none';
  el.style.display=vis?'none':'block';
  btn.textContent=vis?t('btn-hint'):t('btn-hint-hide');
}
function updateQStats(hasCard) {
  document.getElementById('q-ok').textContent  =qStats.ok;
  document.getElementById('q-ng').textContent  =qStats.ng;
  document.getElementById('q-left').textContent=queue.length+(hasCard&&currentCard?1:0);
  document.getElementById('q-streak').textContent = qStats.streak > 0 ? `${qStats.streak}🔥` : '0';
  const total=qStats.ok+qStats.ng+queue.length+(hasCard&&currentCard?1:0);
  const done=qStats.ok+qStats.ng;
  document.getElementById('q-bar').style.width=total?Math.round(done/total*100)+'%':'0%';
}

// ── 日記から復習（Diary Quiz） ────────────────────────────────────────────
// 自分が書いて添削してもらった英文から、穴埋めと並べ替えをローカル生成する。
// 自分の言葉・自分の出来事なので記憶に定着しやすく、書きっぱなしの日記が資産になる。
// AIは使わない（運用費ゼロの制約を守る）。

// 穴埋めの空所にしない語。冠詞・前置詞・代名詞・be動詞・助動詞など、
// 文脈が無くても当てられてしまう機能語を外す。
const DQ_STOPWORDS = new Set([
  'a','an','the','and','or','but','so','if','then','than','that','this','these','those',
  'i','you','he','she','it','we','they','me','him','her','us','them','my','your','his',
  'its','our','their','mine','yours','ours','theirs','myself','yourself',
  'am','is','are','was','were','be','been','being','do','does','did','done',
  'have','has','had','will','would','can','could','shall','should','may','might','must',
  'of','in','on','at','to','for','with','from','by','as','about','into','over','after',
  'before','when','while','because','very','just','also','too','not','no','yes',
  'there','here','what','which','who','how','why','all','some','any','more','most',
]);

const DQ_MIN_WORDS = 5;
const DQ_MAX_WORDS = 12;
const DQ_POOL_ENTRIES = 20;
const DQ_QUESTIONS = 10;

// 「Mr.」のような略語の直後で文を切らないための除外リスト
const DQ_ABBREVIATIONS = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|No|Fig|Ave|Rd)\.$/i;

// 添削済み英文を文に割る。終止符のあとに空白＋大文字が続く箇所を境界とみなしつつ、
// 直前が略語なら結合し直す。誤って切ると意味の通らない断片が出題されてしまう。
function splitSentences(text) {
  const parts = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z"'])/);

  const out = [];
  parts.forEach(part => {
    const piece = part.trim();
    if (!piece) return;
    if (out.length && DQ_ABBREVIATIONS.test(out[out.length - 1])) {
      out[out.length - 1] += ' ' + piece;
    } else {
      out.push(piece);
    }
  });
  return out;
}

// 判定・表示用に語を切り出す（末尾の句読点は落とす）
function dqWords(sentence) {
  return sentence.split(' ').filter(Boolean);
}
function dqBareWord(w) {
  return w.replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
}

// 空所にする語を選ぶ。優先度: ①単語帳にありSRS期限切れ ②単語帳にある
// ③4文字以上の内容語。どれも無ければ null（その文は穴埋めに使わない）。
function pickClozeIndex(words, vocabByWord) {
  const now = Date.now();
  const candidates = words.map((w, i) => {
    const bare = dqBareWord(w).toLowerCase();
    if (!bare || bare.length < 3 || DQ_STOPWORDS.has(bare)) return null;
    const v = vocabByWord.get(bare);
    if (v) {
      const due = new Date(v.next_review_at || 0).getTime() <= now;
      return { i, priority: due ? 0 : 1, v };
    }
    if (bare.length >= 4) return { i, priority: 2, v: null };
    return null;
  }).filter(Boolean);

  if (!candidates.length) return null;
  const best = Math.min(...candidates.map(c => c.priority));
  const tier = candidates.filter(c => c.priority === best);
  return tier[Math.floor(Math.random() * tier.length)];
}

let dqQueue = [], dqCard = null, dqStats = { ok: 0, ng: 0 };
let dqPicked = [];   // 並べ替えで回答欄に積んだ語 [{word, bankIndex}]

async function startDiaryQuiz() {
  const empty = document.getElementById('diary-quiz-empty');
  const area  = document.getElementById('diary-quiz-area');

  const { data, error } = await sb.from('entries')
    .select('id,date,jp,corrected')
    .not('corrected', 'is', null)
    .order('date', { ascending: false })
    .limit(DQ_POOL_ENTRIES);
  if (error) { showToast(t('error-load-entries'), 'error'); return; }

  dqQueue = buildDiaryQuizPool(data || [], allVocab);
  if (!dqQueue.length) { empty.style.display = 'block'; area.style.display = 'none'; return; }
  empty.style.display = 'none'; area.style.display = 'block';

  dqStats = { ok: 0, ng: 0 };
  nextDiaryQ();
}

// 出題リストを組み立てる。DBに触らない純粋な関数なのでテストから直接呼べる。
function buildDiaryQuizPool(entries, vocab) {
  const vocabByWord = new Map();
  (vocab || []).forEach(v => {
    const key = String(v.en || '').trim().toLowerCase();
    if (key && !vocabByWord.has(key)) vocabByWord.set(key, v);
  });

  const questions = [];
  (entries || []).forEach(e => {
    splitSentences(e.corrected).forEach(sentence => {
      const words = dqWords(sentence);
      if (words.length < DQ_MIN_WORDS || words.length > DQ_MAX_WORDS) return;

      const cloze = pickClozeIndex(words, vocabByWord);
      if (cloze) {
        questions.push({
          kind: 'cloze', entry: e, sentence, words,
          blankIndex: cloze.i, answer: dqBareWord(words[cloze.i]), vocab: cloze.v,
        });
      }
      // 短めの文は並べ替えにも向く
      if (words.length <= 9) {
        questions.push({ kind: 'order', entry: e, sentence, words });
      }
    });
  });

  // 同じ文が穴埋めと並べ替えで連続しないようシャッフルしてから頭を取る
  return questions.sort(() => Math.random() - 0.5).slice(0, DQ_QUESTIONS);
}

function nextDiaryQ() {
  const banner = document.getElementById('dq-banner');
  banner.style.display = 'none';
  document.getElementById('dq-recall').style.display = 'none';
  document.getElementById('dq-actions').style.display = 'flex';

  dqCard = dqQueue.shift() || null;
  updateDqStats();
  if (!dqCard) { finishDiaryQuiz(); return; }

  if (typeof mascotSetMood === 'function') mascotSetMood('diary-quiz-mascot', 'idle');
  document.getElementById('dq-source').textContent =
    t('dq-source').replace('{date}', fmtShortDate(dqCard.entry.date));
  document.getElementById('dq-kind').textContent = t('dq-kind-' + dqCard.kind);

  const clozeBox = document.getElementById('dq-cloze');
  const orderBox = document.getElementById('dq-order');
  clozeBox.style.display = dqCard.kind === 'cloze' ? 'block' : 'none';
  orderBox.style.display = dqCard.kind === 'order' ? 'block' : 'none';

  if (dqCard.kind === 'cloze') renderClozeQuestion(dqCard);
  else renderOrderQuestion(dqCard);
}

function renderClozeQuestion(card) {
  const el = document.getElementById('dq-sentence');
  el.innerHTML = card.words.map((w, i) =>
    i === card.blankIndex
      ? `<span class="dq-blank">${'_'.repeat(Math.max(4, card.answer.length))}</span>`
      : escapeHtml(w)
  ).join(' ');
  const input = document.getElementById('dq-input');
  input.value = '';
  input.disabled = false;
  input.focus({ preventScroll: true });
}

function renderOrderQuestion(card) {
  dqPicked = [];
  document.getElementById('dq-jp-hint').textContent = card.entry.jp
    ? t('dq-jp-hint') + ' ' + card.entry.jp
    : '';
  const bank = document.getElementById('dq-bank');
  // シャッフルした語を「バンク」に並べ、タップで回答欄へ積む
  const shuffled = card.words.map((w, i) => ({ w, i })).sort(() => Math.random() - 0.5);
  bank.innerHTML = shuffled.map(({ w }, idx) =>
    `<button type="button" class="quiz-choice-btn dq-chip" data-bank="${idx}" onclick="dqPickWord(${idx})">${escapeHtml(w)}</button>`
  ).join('');
  bank._words = shuffled.map(x => x.w);
  renderDqAnswer();
}

function renderDqAnswer() {
  const el = document.getElementById('dq-answer');
  el.innerHTML = dqPicked.length
    ? dqPicked.map((p, i) =>
        `<button type="button" class="dq-chip dq-chip-picked" onclick="dqUnpickWord(${i})">${escapeHtml(p.word)}</button>`
      ).join('')
    : `<span class="dq-answer-placeholder">${escapeHtml(t('dq-tap-words'))}</span>`;
}

function dqPickWord(bankIndex) {
  const bank = document.getElementById('dq-bank');
  const btn = bank.querySelector(`[data-bank="${bankIndex}"]`);
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  dqPicked.push({ word: bank._words[bankIndex], bankIndex });
  renderDqAnswer();
}

function dqUnpickWord(pos) {
  const [removed] = dqPicked.splice(pos, 1);
  if (!removed) return;
  const btn = document.getElementById('dq-bank').querySelector(`[data-bank="${removed.bankIndex}"]`);
  if (btn) btn.disabled = false;
  renderDqAnswer();
}

async function checkDiaryAnswer() {
  if (!dqCard) return;
  let isOk, typo = false;
  if (dqCard.kind === 'cloze') {
    const input = document.getElementById('dq-input');
    const res = judgeAnswer(input.value, dqCard.answer);
    isOk = res.ok; typo = res.typo;
    input.disabled = true;
  } else {
    if (!dqPicked.length) { showToast(t('dq-pick-first'), 'warn'); return; }
    // 語の並びだけを見る（元の文の句読点・大文字小文字は問わない）
    const got  = dqPicked.map(p => dqBareWord(p.word).toLowerCase()).join(' ');
    const want = dqCard.words.map(w => dqBareWord(w).toLowerCase()).join(' ');
    isOk = got === want;
  }
  await recordDiaryResult(isOk, typo);
}

async function recordDiaryResult(isOk, typo) {
  const banner = document.getElementById('dq-banner');
  banner.style.display = 'block';
  banner.className = 'result-banner ' + (isOk ? 'result-ok' : 'result-ng');
  const answerText = dqCard.kind === 'cloze' ? dqCard.answer : dqCard.sentence;
  banner.textContent = (isOk ? t('quiz-correct') : t('quiz-wrong')) + answerText + '」'
    + (isOk && typo ? t('quiz-typo-note') : '');

  if (isOk) dqStats.ok++; else dqStats.ng++;
  updateDqStats();
  pulseQuizCard(isOk, document.getElementById('diary-quiz-card'));
  if (typeof mascotSetMood === 'function') mascotSetMood('diary-quiz-mascot', isOk ? 'delighted' : 'sad');
  if (typeof kotoraSay === 'function') {
    kotoraSay('diary-quiz-mascot', isOk ? 'quiz-ok' : 'quiz-ng', { typewriter: false, duration: 1600 });
  }
  LS.set('missionQuiz:' + todayISO(), '1');

  // 正解したら元の日記を思い出しカードとして見せる（記憶のフック）
  if (isOk) showRecallCard(dqCard.entry);

  // 出題した語が単語帳にあれば、単語テストと同じようにSRSへ反映する
  if (dqCard.vocab) {
    const { graduated } = await applySrsResult(dqCard.vocab, isOk);
    if (graduated) celebrateGraduation('diary-quiz-mascot', dqCard.vocab.en);
  }

  document.getElementById('dq-actions').style.display = 'none';
  setTimeout(nextDiaryQ, isOk ? 2600 : 2200);
}

function showRecallCard(entry) {
  document.getElementById('dq-recall-date').textContent = fmtShortDate(entry.date);
  document.getElementById('dq-recall-jp').textContent = entry.jp || '';
  document.getElementById('dq-recall-en').textContent = entry.corrected || '';
  document.getElementById('dq-recall').style.display = 'block';
}

function skipDiaryQ() {
  if (!dqCard) return;
  dqQueue.push(dqCard);
  nextDiaryQ();
}

function updateDqStats() {
  document.getElementById('dq-ok').textContent = dqStats.ok;
  document.getElementById('dq-ng').textContent = dqStats.ng;
  document.getElementById('dq-left').textContent = dqQueue.length + (dqCard ? 1 : 0);
  const total = dqStats.ok + dqStats.ng + dqQueue.length + (dqCard ? 1 : 0);
  const done  = dqStats.ok + dqStats.ng;
  document.getElementById('dq-bar').style.width = total ? Math.round(done / total * 100) + '%' : '0%';
}

function finishDiaryQuiz() {
  document.getElementById('dq-cloze').style.display = 'none';
  document.getElementById('dq-order').style.display = 'none';
  document.getElementById('dq-actions').style.display = 'none';
  document.getElementById('dq-kind').textContent = '';
  document.getElementById('dq-source').textContent = '';
  const banner = document.getElementById('dq-banner');
  banner.style.display = 'block';
  banner.className = 'result-banner result-ok';
  banner.textContent = t('dq-finished').replace('{ok}', dqStats.ok).replace('{total}', dqStats.ok + dqStats.ng);
  if (dqStats.ok > 0 && typeof burstConfetti === 'function') burstConfetti();
  if (typeof mascotSetMood === 'function') mascotSetMood('diary-quiz-mascot', 'happy');
}

// 「8/1」のような短い日付表記
function fmtShortDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return getLang() === 'ja'
    ? `${d.getMonth() + 1}/${d.getDate()}`
    : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// ── Quiz mode toggle（単語テスト / 日記から復習 / 状況文で練習） ──────────────
// モードを足すたびに複数箇所を直すとズレるので、ここ1つに集約する。
// area: 表示を切り替えるコンテナのid / start: 初回に出題を組み立てる関数
const QUIZ_MODES = {
  flashcard:   { area: 'quiz-flashcard-area',   start: () => startQuiz() },
  diary:       { area: 'quiz-diary-area',       start: () => startDiaryQuiz() },
  situational: { area: 'quiz-situational-area', start: () => startSituationalPractice() },
};
const DEFAULT_QUIZ_MODE = 'flashcard';

// 出題を開始済みのモード。テストタブを開くたびに作り直すと、進行中のクイズが巻き戻り、
// シチュエーション練習では毎回Gemini（＝無料枠）を消費してしまう。
let _quizStarted = {};

function currentQuizMode() {
  const saved = LS.get('quizMode');
  return QUIZ_MODES[saved] ? saved : DEFAULT_QUIZ_MODE;
}

// 表示の切り替えだけを行う。出題開始もAI呼び出しもしない。
function applyQuizMode(mode) {
  document.querySelectorAll('.quiz-mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  Object.entries(QUIZ_MODES).forEach(([name, def]) => {
    const el = document.getElementById(def.area);
    if (el) el.style.display = name === mode ? 'block' : 'none';
  });
}

function startQuizMode(mode) {
  if (_quizStarted[mode]) return;
  _quizStarted[mode] = true;
  QUIZ_MODES[mode].start();
}

// 単語帳や日記が変わったら次にテストタブを開いたときに作り直す
function invalidateQuiz() { _quizStarted = {}; }

// 起動時に呼ばれる。表示を整えるだけで、出題はテストタブを開くまで遅延させる。
function initQuizTab() { applyQuizMode(currentQuizMode()); }

// テストタブを開いたとき
function openQuizTab() {
  const mode = currentQuizMode();
  applyQuizMode(mode);
  startQuizMode(mode);
}

// モード切替ボタンから
function switchQuizMode(mode, skipSave) {
  applyQuizMode(mode);
  if (!skipSave) LS.set('quizMode', mode);
  startQuizMode(mode);
}

// ── シチュエーション文練習（発話・タイピング両対応、SRSで出す単語を決定） ──
const SITUATIONAL_CTX = {
  micBtn: 'situational-mic-btn', result: 'situational-speech-result', text: 'situational-speech-text',
  onFinal: (transcript) => gradeSituationalAnswer(transcript),
};

const SITUATIONAL_SENTENCE_SCHEMA = {
  type: 'object',
  properties: {
    scenario_jp: { type: 'string' },
    target_words: { type: 'array', items: { type: 'string' } },
  },
  required: ['scenario_jp', 'target_words'],
};
const SITUATIONAL_GRADE_SCHEMA = {
  type: 'object',
  properties: {
    correct: { type: 'boolean' },
    used_target_words: { type: 'array', items: { type: 'string' } },
    corrected: { type: 'string' },
    feedback: { type: 'string' },
  },
  required: ['correct', 'used_target_words', 'corrected', 'feedback'],
};

function buildSituationalPrompt(words) {
  return `Create a short, natural Japanese sentence (1-2 sentences) describing an everyday situation, such that a natural English response would require using ${words.length > 1 ? 'these words' : 'this word'}: ${words.join(', ')}.
Return the scenario in "scenario_jp", and in "target_words" list which of the given words are actually required to answer naturally (normally all of them, but omit any that don't fit).`;
}
function buildSituationalGradePrompt(scenarioJp, targetWords, studentAnswer) {
  return `A Japanese English-learner was given this scenario and must respond in English using the target word(s):
Scenario (Japanese): "${scenarioJp}"
Target word(s) to use: ${targetWords.join(', ')}
Student's English answer: "${studentAnswer}"

Judge whether the answer is a natural, grammatically correct English response AND correctly uses the target word(s) (a natural inflection/synonym counts). Set "correct" true only if both hold reasonably well. List in "used_target_words" which target words were actually used correctly. Provide an improved version in "corrected" (repeat the student's answer if already good). Give one short, encouraging sentence of feedback in "feedback", written in ${t('feedback-lang')}.`;
}

let currentSituational = null;

async function startSituationalPractice() {
  const empty = document.getElementById('situational-empty'), area = document.getElementById('situational-area');
  const { data: vocab } = await sb.from('vocab').select('*').limit(VOCAB_LIMIT);
  allVocab = vocab || [];
  if (!allVocab.length) { empty.style.display='block'; area.style.display='none'; return; }
  empty.style.display='none'; area.style.display='block';

  document.getElementById('situational-result').style.display = 'none';
  document.getElementById('situational-speech-result').style.display = 'none';
  document.getElementById('situational-answer').value = '';
  document.getElementById('situational-scenario').textContent = t('loading-situational');
  document.getElementById('situational-target-words').innerHTML = '';

  const words = await fetchDueVocab(2, allVocab);
  if (!words.length) { empty.style.display='block'; area.style.display='none'; return; }

  try {
    const res = await callAI(buildSituationalPrompt(words.map(w => w.en)), SITUATIONAL_SENTENCE_SCHEMA);
    const data = JSON.parse(res);
    currentSituational = {
      scenarioJp: data.scenario_jp,
      targetWords: (data.target_words && data.target_words.length) ? data.target_words : words.map(w => w.en),
      vocabRows: words,
    };
    document.getElementById('situational-scenario').textContent = currentSituational.scenarioJp;
    document.getElementById('situational-target-words').innerHTML = currentSituational.targetWords
      .map(w => `<span class="word-hint-item">${escapeHtml(w)}</span>`).join('');
  } catch (e) {
    document.getElementById('situational-scenario').textContent = t('error-ai') + e.message;
  }
}

async function submitSituationalTyped() {
  const answer = document.getElementById('situational-answer').value.trim();
  if (answer) await gradeSituationalAnswer(answer);
}

async function gradeSituationalAnswer(answer) {
  if (!currentSituational || !answer) return;
  const resultBox = document.getElementById('situational-result');
  const banner = document.getElementById('situational-result-banner');
  resultBox.style.display = 'block';
  banner.className = 'result-banner';
  banner.textContent = t('loading-situational-grading');
  document.getElementById('situational-corrected').textContent = '';
  document.getElementById('situational-feedback').textContent = '';
  try {
    const res = await callAI(
      buildSituationalGradePrompt(currentSituational.scenarioJp, currentSituational.targetWords, answer),
      SITUATIONAL_GRADE_SCHEMA
    );
    const data = JSON.parse(res);
    banner.className = 'result-banner ' + (data.correct ? 'result-ok' : 'result-ng');
    banner.textContent = data.correct ? t('situational-correct') : t('situational-incorrect');
    if (data.correct) LS.set('missionQuiz:' + todayISO(), '1');
    document.getElementById('situational-corrected').textContent = data.corrected || '';
    document.getElementById('situational-feedback').textContent  = data.feedback || '';
    await applySituationalSrsUpdate(data);
  } catch (e) {
    banner.className = 'result-banner result-ng';
    banner.textContent = t('error-ai') + e.message;
  }
}

async function applySituationalSrsUpdate(data) {
  const usedLower = (data.used_target_words || []).map(w => w.toLowerCase());
  for (const v of currentSituational.vocabRows) {
    const enLower = v.en.toLowerCase();
    const wasUsed = usedLower.some(w => w.includes(enLower) || enLower.includes(w));
    const srs = computeSrsUpdate(v, wasUsed);
    await sb.from('vocab').update({
      ...srs,
      correct: wasUsed ? (v.correct||0)+1 : (v.correct||0),
      wrong:   wasUsed ? (v.wrong||0)     : (v.wrong||0)+1,
    }).eq('id', v.id);
  }
}

// ── Claude (Cloudflare Worker 経由) ─────────────────────────────────────────
// opts.maxOutputTokens: 長いJSONを返させる呼び出しで指定する（Worker側で4096までクランプ）
// opts.system / opts.contents: マルチターン会話用（Workerが両形式を受ける）
// opts.tier: 'fast'（既定。英文の書き直しなど）/ 'deep'（日本語の解説など）。
//   モデル名そのものは選べない。Worker側で tier → モデルに対応づけている。
function callAI(prompt, schema, timeoutMs = 20000, opts = {}) {
  // _postWorker は応答のJSONをそのまま返す（写真検索はこの形で返らないため）。
  // テキストを取り出すのはこちらの役目。
  return _postWorker({ prompt, schema, ...opts }, timeoutMs)
    .then(data => data?.text || '');
}

// リトライを含めた全体の持ち時間。1回目で使い切ったのに投げ直して
// 開始直後に中断される、という無駄を避けるため締切で管理する。
const RETRY_WAIT_MS = 2500;
const RETRY_MIN_BUDGET_MS = 8000;

async function _postWorker(payload, timeoutMs) {
  const body = JSON.stringify(payload);
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 0; ; attempt++) {
    const { data: { session } } = await sb.auth.getSession();
    const token = session?.access_token || '';
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(t('error-ai-timeout'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    let res;
    try {
      res = await fetch(WORKER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body,
        signal: controller.signal,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw new Error(t('error-ai-timeout'));
      throw e;
    } finally {
      clearTimeout(timer);
    }
    // 残り時間が短すぎるときは投げ直さない（待つだけ無駄になるため）
    if ((res.status === 429 || res.status >= 500) && attempt === 0
        && deadline - Date.now() > RETRY_WAIT_MS + RETRY_MIN_BUDGET_MS) {
      await new Promise(r => setTimeout(r, RETRY_WAIT_MS));
      continue;
    }
    if (res.status === 401) throw new Error(t('alert-auth-error'));
    // 403 は利用回数の上限。再試行しても無駄なので専用のメッセージを出す。
    if (res.status === 403) throw new Error(t('error-ai-quota'));
    const data = await res.json();
    if (data.error) throw new Error(aiErrorMessage(data.error));
    return data;
  }
}

// Workerが返す code を、利用者に見せる文面にする。生の message は出さない
// （request_id や英語のJSONが日記を書きに来た人の画面に出てしまうため）。
// t() を直接書く。キーを表引きにすると check-wiring.mjs が参照を追えず、
// 使っているキーを「未使用」と誤って警告するため。
function aiErrorMessage(err) {
  switch (err && err.code) {
    case 'no_credit': return t('error-ai-no-credit');
    case 'bad_key':   return t('error-ai-bad-key');
    case 'busy':      return t('error-ai-busy');
    case 'timeout':   return t('error-ai-timeout');
    case 'declined':  return t('error-ai-declined');
    default:          return t('error-ai-failed');
  }
}

// ── Toast ─────────────────────────────────────────────────────────────────
const TOAST_ICONS = { success: '✅', error: '⚠️', warn: '✋', info: 'ℹ️' };

function showToast(msg, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    // スクリーンリーダーに結果とエラーを伝える。これが無いと成否が一切届かない。
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${TOAST_ICONS[type] || TOAST_ICONS.info}</span><span class="toast-msg"></span>`;
  el.querySelector('.toast-msg').textContent = msg;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('toast-in'));
  const remove = () => {
    el.classList.remove('toast-in');
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 200);
  };
  setTimeout(remove, 3200);
}

// ── Confirm modal ────────────────────────────────────────────────────────
function showConfirm({ message, okLabel, danger = false }) {
  return new Promise(resolve => {
    const modal   = document.getElementById('confirm-modal');
    const textEl  = document.getElementById('confirm-modal-text');
    const okBtn   = document.getElementById('confirm-modal-ok');
    const cancelBtn = document.getElementById('confirm-modal-cancel');

    textEl.textContent = message;
    okBtn.textContent = okLabel || t('btn-delete');
    okBtn.className = 'btn btn-sm' + (danger ? ' btn-danger' : ' btn-primary');
    // 確認ダイアログはEscapeで閉じない（どちらを選んだか曖昧にしないため）。
    // 代わりに「キャンセル」へ最初のフォーカスを置く。
    openModal('confirm-modal', { dismissible: false });
    cancelBtn.focus({ preventScroll: true });

    const cleanup = (result) => {
      closeModal('confirm-modal');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cleanup(false); } };
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('keydown', onKey);
  });
}
