// The sites of the internet for the tests: a server of this computer with the encryption that the app requires and with a
// certificate that only the programs of the tests trust. `stand_in_sites.espuki` leads the names to it.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import tls from 'node:tls';
import { newFolder } from './app.mjs';

const NAMES = ['example.com', '*.example.com', 'www.youtube.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'api.unsplash.com', 'images.unsplash.com'];

async function certificate(names) {
  const folder = await newFolder();
  const [key, file] = [join(folder, 'key.pem'), join(folder, 'certificate.pem')];
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-days', '2', '-subj', '/CN=Sites of the tests',
    '-addext', `subjectAltName=${names.map((name) => `DNS:${name}`).join(',')}`, '-keyout', key, '-out', file], { stdio: 'ignore' });
  return { key: readFileSync(key), cert: readFileSync(file), file };
}

// Starts the sites. `answer` gets each request, as its host, its target and its headers, and gives the bytes to send, or a function
// that gets the socket. `groups` are the keys that the server offers.
export async function startSites(answer, { groups = 'MLKEM1024:X25519MLKEM768', names = NAMES } = {}) {
  const { key, cert, file } = await certificate(names);
  const asked = [];
  const server = tls.createServer({ key, cert, minVersion: 'TLSv1.3', ecdhCurve: groups }, (socket) => {
    let text = '';
    socket.on('error', () => {});
    socket.on('data', (part) => {
      text += part.toString('latin1');
      if (!text.includes('\r\n\r\n')) return;
      const [first, ...lines] = text.split('\r\n\r\n')[0].split('\r\n');
      const headers = Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf(':')).toLowerCase(), line.slice(line.indexOf(':') + 2)]));
      const request = { host: headers.host, target: first.split(' ')[1], headers, group: socket.getEphemeralKeyInfo?.() };
      asked.push(request);
      const given = answer(request);
      if (typeof given === 'function') given(socket);
      else socket.end(given);
    });
  });
  server.on('tlsClientError', () => {});
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  server.unref();
  return {
    asked,
    // What a program of the tests needs to reach them.
    variables: { SITES_PORT: String(server.address().port), SITES_CERTIFICATE: file },
    close: () => server.close(),
  };
}

// The bytes of an answer with a length.
export function page(content, { type = 'text/html; charset=utf-8', status = '200 OK', headers = {} } = {}) {
  const bytes = Buffer.from(content);
  const lines = [`HTTP/1.1 ${status}`, `Content-Type: ${type}`, `Content-Length: ${bytes.length}`, ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`)];
  return Buffer.concat([Buffer.from(`${lines.join('\r\n')}\r\n\r\n`), bytes]);
}

export const sentTo = (location, status = '302 Found') => page('', { status, headers: { Location: location } });
