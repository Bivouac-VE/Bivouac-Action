import semver from 'semver';

/**
 * Node.js runtime advisories. These never show up in a lockfile, so the bump
 * analysis can't see them: the fix is upgrading Node itself, not a package.
 * Add an entry when the Node.js project announces a runtime vulnerability.
 */
export interface RuntimeAdvisory {
  id: string;
  ghsa?: string;
  severity: string;
  summary: string;
  url: string;
  /** Per release line: versions below `fixed` (and at or above `introduced`) are affected. */
  lines: Array<{ introduced: string; fixed: string }>;
}

export const NODE_RUNTIME_ADVISORIES: RuntimeAdvisory[] = [
  {
    id: 'CVE-2026-143945',
    ghsa: 'GHSA-x786-6gw9-p85p',
    severity: 'critical',
    summary: 'Memory corruption in JSON.parse() on malformed input: remote crash, and code execution in a demonstrated exploit.',
    url: 'https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability',
    lines: [
      { introduced: '26.0.0', fixed: '26.15.1' },
      { introduced: '27.0.0-alpha.0', fixed: '27.0.0-alpha.0.4.0' },
    ],
  },
];

/** Files at the repository root that commonly pin a Node.js version. */
export const RUNTIME_PIN_FILES = [
  '.nvmrc',
  '.node-version',
  '.tool-versions',
  'package.json',
  'Dockerfile',
] as const;

export interface RuntimePin {
  file: string;
  version: string;
  /** Where in the file the pin was found, for the comment. */
  where: string;
}

export interface RuntimeFinding {
  pin: RuntimePin;
  advisory: RuntimeAdvisory;
  fixed: string;
}

/** A full version like `26.14.0` or `v26.14.0`. Ranges and bare majors are not pins. */
function exactVersion(raw: string): string | null {
  const s = raw.trim().replace(/^=/, '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(s)) return null;
  return semver.valid(s);
}

export function parsePins(file: string, content: string): RuntimePin[] {
  if (!content) return [];
  const pins: RuntimePin[] = [];
  const base = file.split('/').pop() ?? file;

  if (base === '.nvmrc' || base === '.node-version') {
    const first = content
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, '').trim())
      .find((l) => l.length > 0);
    const v = first ? exactVersion(first) : null;
    if (v) pins.push({ file, version: v, where: base });
    return pins;
  }

  if (base === '.tool-versions') {
    for (const line of content.split(/\r?\n/)) {
      const m = line.replace(/#.*/, '').trim().match(/^(nodejs|node)\s+(\S+)/);
      if (!m) continue;
      const [, tool = '', raw = ''] = m;
      const v = exactVersion(raw);
      if (v) pins.push({ file, version: v, where: `${tool} ${raw}` });
    }
    return pins;
  }

  if (base === 'package.json') {
    let pkg: Record<string, unknown>;
    try {
      pkg = JSON.parse(content) as Record<string, unknown>;
    } catch {
      return pins;
    }
    const engines = pkg.engines as Record<string, unknown> | undefined;
    if (engines && typeof engines.node === 'string') {
      const v = exactVersion(engines.node);
      if (v) pins.push({ file, version: v, where: 'engines.node' });
    }
    const volta = pkg.volta as Record<string, unknown> | undefined;
    if (volta && typeof volta.node === 'string') {
      const v = exactVersion(volta.node);
      if (v) pins.push({ file, version: v, where: 'volta.node' });
    }
    return pins;
  }

  if (base === 'Dockerfile' || base.endsWith('.Dockerfile')) {
    const re = /^\s*FROM\s+(?:--\S+\s+)*(?:docker\.io\/)?(?:library\/)?node:v?(\d+\.\d+\.\d+)/gim;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null) {
      const raw = m[1] ?? '';
      const v = exactVersion(raw);
      if (v) pins.push({ file, version: v, where: `FROM node:${raw}` });
    }
    return pins;
  }

  return pins;
}

export function findingsFor(
  pins: RuntimePin[],
  advisories: RuntimeAdvisory[] = NODE_RUNTIME_ADVISORIES,
): RuntimeFinding[] {
  const out: RuntimeFinding[] = [];
  for (const pin of pins) {
    for (const advisory of advisories) {
      for (const line of advisory.lines) {
        if (!semver.lt(pin.version, line.introduced) && semver.lt(pin.version, line.fixed)) {
          out.push({ pin, advisory, fixed: line.fixed });
          break;
        }
      }
    }
  }
  return out;
}

/**
 * Reads the pin files at `ref` with `fetch` (returns '' when a file is absent)
 * and reports pinned Node.js versions affected by a known runtime advisory.
 */
export async function checkNodeRuntime(
  fetch: (path: string) => Promise<string>,
): Promise<RuntimeFinding[]> {
  const pins: RuntimePin[] = [];
  for (const file of RUNTIME_PIN_FILES) {
    const content = await fetch(file);
    pins.push(...parsePins(file, content));
  }
  return findingsFor(pins);
}

export function renderRuntimeSection(findings: RuntimeFinding[]): string {
  if (findings.length === 0) return '';
  const lines: string[] = [];
  lines.push('### Node.js runtime');
  lines.push('');
  lines.push(
    '_This repository pins a Node.js version with a known vulnerability. Lockfile bumps cannot fix it: upgrade Node itself, then restart running processes._',
  );
  lines.push('');
  lines.push('| File | Pinned | Advisory | Severity | Upgrade to |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const f of findings) {
    const id = f.advisory.ghsa ? `${f.advisory.id} (${f.advisory.ghsa})` : f.advisory.id;
    lines.push(
      `| \`${f.pin.file}\` (\`${f.pin.where}\`) | \`${f.pin.version}\` | [${id}](${f.advisory.url}) | ${f.advisory.severity} | \`${f.fixed}\` or later |`,
    );
  }
  lines.push('');
  lines.push('<sub>Checks .nvmrc, .node-version, .tool-versions, package.json (engines, volta) and the root Dockerfile. setup-node versions in workflows are not checked yet.</sub>');
  return lines.join('\n');
}
