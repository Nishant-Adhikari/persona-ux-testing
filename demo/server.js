import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
createServer(async (_req, res) => { res.writeHead(200, { 'content-type':'text/html; charset=utf-8' }); res.end(await readFile(new URL('./index.html', import.meta.url))); }).listen(4173, '127.0.0.1', () => console.log('Demo: http://127.0.0.1:4173'));
