// スモークテストの実行係。ローカルサーバを起動し、終わったら必ず落とす。
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalize } from 'node:path';
import { startStaticServer } from '../scripts/static-server.mjs';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));

// サーバは別プロセスに出さず、この場で立てる。外部パッケージが listen しない
// まま黙り込み、スモークが丸ごと走らなくなったことがあるため。
let site;
try {
  site = await startStaticServer({ root, port: Number(process.env.PORT) || 8931 });
} catch (e) {
  console.error('ローカルサーバを起動できませんでした: ' + e.message);
  process.exit(1);
}

const stop = () => { try { site.server.close(); } catch {} };
process.on('exit', stop);
process.on('SIGINT', () => { stop(); process.exit(130); });

const smoke = spawn(process.execPath, [fileURLToPath(new URL('./smoke.mjs', import.meta.url))], {
  stdio: 'inherit',
  env: { ...process.env, BASE_URL: site.url },
});
smoke.on('exit', code => { stop(); process.exit(code ?? 1); });
