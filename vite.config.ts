import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const TELEMETRY_LOG =
  process.env.DROPBRIDGE_TELEMETRY_LOG || path.resolve(process.cwd(), 'telemetry.local.jsonl');
const CAMPAIGN_QA_LOG = path.resolve(process.cwd(), 'campaign-qa.local.jsonl');
const MAX_DEV_BODY_BYTES = 64 * 1024;

function isLoopback(remoteAddress?: string): boolean {
  return (
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1'
  );
}

function appendDevLog(
  filePath: string,
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse
): void {
  if (!isLoopback(req.socket.remoteAddress)) {
    res.statusCode = 403;
    res.end();
    return;
  }
  const chunks: Buffer[] = [];
  let bytes = 0;
  let aborted = false;
  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    bytes += chunk.length;
    if (bytes > MAX_DEV_BODY_BYTES) {
      aborted = true;
      res.statusCode = 413;
      res.end();
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (aborted) return;
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    if (!raw) {
      res.statusCode = 204;
      res.end();
      return;
    }
    fs.promises
      .mkdir(path.dirname(filePath), { recursive: true })
      .then(() => fs.promises.appendFile(filePath, raw + '\n', 'utf8'))
      .catch(() => {})
      .finally(() => {
        res.statusCode = 204;
        res.end();
      });
  });
}

export default defineConfig({
  base: './',
  server: {
    host: process.env.DROPBRIDGE_HOST || '127.0.0.1',
    port: 5173,
    watch: {
      ignored: ['**/public/voice/**', '**/public/sfx/**']
    }
  },
  plugins: [
    {
      name: 'dropbridge-prod-csp',
      apply: 'build',
      transformIndexHtml(html) {
        const csp =
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
        return html.replace(
          '<meta name="referrer" content="no-referrer" />',
          `<meta name="referrer" content="no-referrer" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
        );
      }
    },
    {
      name: 'dropbridge-dev-telemetry',
      configureServer(server) {
        server.middlewares.use('/__telemetry', (req, res, next) => {
          if (req.method !== 'POST') {
            next();
            return;
          }
          appendDevLog(TELEMETRY_LOG, req, res);
        });

        server.middlewares.use('/__campaign_qa', (req, res, next) => {
          if (req.method === 'DELETE') {
            if (!isLoopback(req.socket.remoteAddress)) {
              res.statusCode = 403;
              res.end();
              return;
            }
            fs.promises
              .unlink(CAMPAIGN_QA_LOG)
              .catch(() => {})
              .finally(() => {
                res.statusCode = 204;
                res.end();
              });
            return;
          }
          if (req.method !== 'POST') {
            next();
            return;
          }
          appendDevLog(CAMPAIGN_QA_LOG, req, res);
        });
      }
    }
  ]
});
