import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { generate } from './case.mjs';
import { selectSection, extract } from './section.mjs';

function run() {
  const { values } = parseArgs({ options: {
    cad: { type: 'string' }, out: { type: 'string' }, member: { type: 'string' },
    current: { type: 'string', default: '1.2' }, 'generate-only': { type: 'boolean' },
  } });
  const { cad, out, current, member } = values;
  if (!cad || !out) throw Error('Usage: --cad cad.json --out DIR [--current M/S] [--member ID] [--generate-only]');
  const section = selectSection(JSON.parse(readFileSync(cad, 'utf8')), Number(current), member);
  const root = join(out, 'case');
  const resultFile = join(out, 'result.json');
  if (existsSync(root) || existsSync(resultFile)) throw Error('Output already exists; choose a fresh --out directory');
  mkdirSync(out, { recursive: true });
  mkdirSync(root);
  generate(root, section);
  if (values['generate-only']) return;

  for (const command of ['blockMesh', 'checkMesh', 'simpleFoam']) {
    const log = join(root, `log.${command}`);
    const fd = openSync(log, 'w');
    const run = spawnSync(command, [], { cwd: root, stdio: ['ignore', fd, fd], timeout: 180000 });
    closeSync(fd);
    if (run.error) throw run.error;
    if (run.status !== 0 || (command === 'checkMesh' && !readFileSync(log, 'utf8').includes('Mesh OK.'))) {
      throw Error(`${command} failed; see ${log}`);
    }
  }
  const json = JSON.stringify(extract(root, section), null, 2);
  writeFileSync(resultFile, `${json}\n`, { flag: 'wx' });
  console.log(json);
}

try {
  run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
