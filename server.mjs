import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const compress=promisify(gzip);
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import {config} from './channels.mjs';
import { createBackend } from './backend.mjs';

import {careerPage} from './job-pages.mjs';
const legacy = new Map([["about", "about"], ["services", "services"], ["contact", "contact"], ["product", "products"], ["products", "products"], ["portfolio", "works"], ["caseStudies", "works"], ["customSolutions", "custom-software"]]);
const root = fileURLToPath(new URL('./dist/', import.meta.url));
const types = { '.pdf':'application/pdf', '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.ico':'image/x-icon', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp' };
export async function createApplication(options={}) {
  const backend = await createBackend({careerPage,directory:options.dataDirectory ?? process.env.KAR_DATA_DIR,...options});
  return async (req, res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  const tracking=config();
  const publicPage=/^\/(?:index|website-development|digital-marketing|custom-software|mobile-apps|offers|demos|guides|plan|policies)\.html$|^\/$/.test(req.url.split('?')[0]);
  const google=publicPage&&(tracking.ga||tracking.gtm||tracking.ads),meta=publicPage&&tracking.pixel;
  const scripts=(google?' https://www.googletagmanager.com':'')+(meta?' https://connect.facebook.net':'');
  const destinations=(google?' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.googleadservices.com https://*.doubleclick.net https://www.google.com':'')+(meta?' https://www.facebook.com https://connect.facebook.net':'');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'"+scripts+"; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'"+destinations+"; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const url = new URL(req.url,`http://${req.headers.host}`);
    const allowed = ['127.0.0.1','localhost'];
    if (process.env.PUBLIC_ORIGIN) allowed.push(new URL(process.env.PUBLIC_ORIGIN).hostname);
    if (!allowed.includes(url.hostname)) { res.writeHead(403); res.end('Invalid host'); return; }
    if (await backend(req,res,url)) return;
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); res.end('Method not allowed'); return; }
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/careers" || pathname === "/careers/") pathname = "/careers.html";
    const section = legacy.get(pathname.slice(1).replace(/\/$/, ''));
    if (section) {
      res.writeHead(307, {Location: '/' + url.search + '#' + section});
      res.end();
      return;
    }
    if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin/index.html';
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    const body = await readFile(path);
    const tag='W/"'+createHash('sha256').update(body).digest('hex')+'"';
    res.setHeader('ETag',tag);
    res.setHeader('Vary','Accept-Encoding');
    res.setHeader('Cache-Control','no-cache');
    if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return}
    const zipped=body.length>1024 && /\.(html|css|js|svg|xml|json)$/.test(path) &&
      (req.headers['accept-encoding']||'').split(',').some(v=>/^\s*gzip\s*(?:;\s*q=(?:1(?:\.0+)?|0?\.\d*[1-9]\d*))?\s*$/i.test(v));
    const payload=zipped?await compress(body,{level:5}):body;
    if(zipped)res.setHeader('Content-Encoding','gzip');
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : payload);
  } catch { res.writeHead(404); res.end('Not found'); }
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const app = await createApplication();
  createServer(app).listen(port,'127.0.0.1',() => console.log(`Local: http://127.0.0.1:${port}\nAdmin: http://127.0.0.1:${port}/admin`));
}
