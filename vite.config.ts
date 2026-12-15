import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const TELEMETRY_LOG =
  process.env.DROPBRIDGE_TELEMETRY_LOG || path.resolve(process.cwd(), 'telemetry.local.jsonl');
const CAMPAIGN_QA_LOG = path.resolve(process.cwd(), 'campaign-qa.local.jsonl');

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173
  },
  plugins: [
    {
      name: 'dropbridge-dev-telemetry',
      configureServer(server) {
        server.middlewares.use('/__telemetry', (req, res, next) => {
          if (req.method !== 'POST') {
            next();
            return;
          }
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            try {
              const raw = Buffer.concat(chunks).toString('utf8').trim();
              if (raw) {
                fs.mkdirSync(path.dirname(TELEMETRY_LOG), { recursive: true });
                fs.appendFileSync(TELEMETRY_LOG, raw + '\n', 'utf8');
              }
            } catch {
              // Ignore telemetry write failure
            }
            res.statusCode = 204;
            res.end();
          });
        });

        server.middlewares.use('/__campaign_qa', (req, res, next) => {
          if (req.method === 'DELETE') {
            try {
              if (fs.existsSync(CAMPAIGN_QA_LOG)) fs.unlinkSync(CAMPAIGN_QA_LOG);
            } catch {
              // Ignore delete failure
            }
            res.statusCode = 204;
            res.end();
            return;
          }
          if (req.method !== 'POST') {
            next();
            return;
          }
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            try {
              const raw = Buffer.concat(chunks).toString('utf8').trim();
              if (raw) {
                fs.mkdirSync(path.dirname(CAMPAIGN_QA_LOG), { recursive: true });
                fs.appendFileSync(CAMPAIGN_QA_LOG, raw + '\n', 'utf8');
              }
            } catch {
              // Ignore campaign QA write failure
            }
            res.statusCode = 204;
            res.end();
          });
        });
      }
    }
  ]
});
