// ローカル確認とスモークテスト用の静的サーバ。Node内蔵だけで動かす。
//
// 以前は http-server パッケージを使っていたが、listen しないまま黙って黙り込む
// 状態に陥り、スモークテストが「ローカルサーバを起動できませんでした」で
// 走らなくなっていた（ブラウザ経路の回帰検査が全部止まっていた）。
// 検査の土台が外部パッケージの機嫌で止まるのは割に合わないので、自前に置き換えた。
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico':  'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3':  'audio/mpeg',
  '.sql':  'text/plain; charset=utf-8',
  '.md':   'text/plain; charset=utf-8',
};

// 配信するのはこのフォルダの中だけ。.. を含むパスでリポジトリの外を読ませない。
function resolveInRoot(root, urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]); } catch { return null; }
  if (decoded.endsWith('/')) decoded += 'index.html';
  const full = normalize(join(root, decoded));
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

export function startStaticServer({ root, port = 8931 } = {}) {
  // 末尾の区切りを落としておく。付いたままだと `root + sep` が二重になり、
  // 配信先の判定が全部 403 になる（ディレクトリのURLから作ると必ず付く）。
  const base = normalize(root).replace(new RegExp(`\\${sep}+$`), '') || sep;
  const server = createServer(async (req, res) => {
    const file = resolveInRoot(base, req.url || '/');
    if (!file) { res.writeHead(403).end('forbidden'); return; }
    try {
      const info = await stat(file);
      if (info.isDirectory()) { res.writeHead(404).end('not found'); return; }
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
        'Content-Length': info.size,
        // 検査のたびに古いファイルを掴まないよう、キャッシュは一切させない。
        'Cache-Control': 'no-store',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({
      server,
      url: `http://127.0.0.1:${server.address().port}`,
      close: () => new Promise(done => server.close(done)),
    }));
  });
}

// `npm run serve` から直接起動されたとき
if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
  const { url } = await startStaticServer({ root, port: Number(process.env.PORT) || 8931 });
  console.log(`${url} で配信中（Ctrl+C で停止）`);
}
