import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderComment } from '../src/comment';
import { checkNodeRuntime, findingsFor, parsePins } from '../src/runtime-check';

test('parsePins — .nvmrc full version is a pin, bare major is not', () => {
  assert.deepEqual(parsePins('.nvmrc', 'v26.14.0\n').map((p) => p.version), ['26.14.0']);
  assert.deepEqual(parsePins('.nvmrc', '26\n'), []);
  assert.deepEqual(parsePins('.nvmrc', 'lts/*\n'), []);
  assert.deepEqual(parsePins('.node-version', '# comment\n26.15.0'), [
    { file: '.node-version', version: '26.15.0', where: '.node-version' },
  ]);
});

test('parsePins — .tool-versions (asdf and mise)', () => {
  const pins = parsePins('.tool-versions', 'python 3.12.1\nnodejs 26.10.2\n');
  assert.deepEqual(pins.map((p) => p.version), ['26.10.2']);
  assert.deepEqual(parsePins('.tool-versions', 'node 24.22.1').map((p) => p.version), ['24.22.1']);
});

test('parsePins — package.json engines and volta; ranges ignored', () => {
  const pkg = JSON.stringify({ engines: { node: '>=20' }, volta: { node: '26.12.1' } });
  assert.deepEqual(parsePins('package.json', pkg).map((p) => p.where), ['volta.node']);
  assert.deepEqual(parsePins('package.json', JSON.stringify({ engines: { node: '26.15.0' } })).map((p) => p.version), ['26.15.0']);
  assert.deepEqual(parsePins('package.json', 'not json'), []);
});

test('parsePins — Dockerfile FROM lines, multi-stage and platform flag', () => {
  const df = [
    'FROM --platform=$BUILDPLATFORM node:26.14.0-alpine AS build',
    'RUN npm ci',
    'FROM docker.io/library/node:26.15.1-slim',
    'FROM node:26 AS other',
  ].join('\n');
  assert.deepEqual(parsePins('Dockerfile', df).map((p) => p.version), ['26.14.0', '26.15.1']);
});

test('findingsFor — 26.x below 26.15.1 is affected; 26.15.1, 24.x and 22.x are not', () => {
  const pin = (version: string) => ({ file: '.nvmrc', version, where: '.nvmrc' });
  assert.equal(findingsFor([pin('26.15.0')]).length, 1);
  assert.equal(findingsFor([pin('26.0.0')]).length, 1);
  assert.equal(findingsFor([pin('26.15.1')]).length, 0);
  assert.equal(findingsFor([pin('26.16.0')]).length, 0);
  assert.equal(findingsFor([pin('24.22.1')]).length, 0);
  assert.equal(findingsFor([pin('22.23.4')]).length, 0);
  assert.equal(findingsFor([pin('27.0.0-alpha.0.3.0')]).length, 1);
  assert.equal(findingsFor([pin('27.0.0-alpha.0.4.0')]).length, 0);
  assert.equal(findingsFor([pin('26.15.0')])[0]?.fixed, '26.15.1');
});

test('checkNodeRuntime — reads each pin file once and reports findings', async () => {
  const files: Record<string, string> = {
    '.nvmrc': '26.14.0',
    Dockerfile: 'FROM node:26.15.1\n',
  };
  const seen: string[] = [];
  const findings = await checkNodeRuntime(async (p) => {
    seen.push(p);
    return files[p] ?? '';
  });
  assert.deepEqual(seen, ['.nvmrc', '.node-version', '.tool-versions', 'package.json', 'Dockerfile']);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]?.pin.file, '.nvmrc');
});

test('renderComment — runtime section appears with and without bumps', () => {
  const runtime = findingsFor([{ file: 'Dockerfile', version: '26.14.0', where: 'FROM node:26.14.0' }]);
  const empty = renderComment([], { runtime });
  assert.match(empty, /No dependency bumps detected/);
  assert.match(empty, /### Node\.js runtime/);
  assert.match(empty, /CVE-2026-143945/);
  assert.match(empty, /`26\.15\.1` or later/);
  const withBump = renderComment(
    [{ bump: { name: 'x', from: '1.0.0', to: '1.0.1', ecosystem: 'npm' }, cves: [], breakingChanges: [] }],
    { runtime },
  );
  assert.match(withBump, /### Node\.js runtime/);
  assert.ok(!renderComment([]).includes('Node.js runtime'));
});
