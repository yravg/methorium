import { openSync, closeSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { generate, parameters } from './case.mjs';
import { extract } from './results.mjs';

function run(cmd, ...args) {
  const log = `log.${cmd}`;
  const fd = openSync(log, 'wx');
  const task = spawnSync(cmd, args, { stdio: ['ignore', fd, fd], timeout: 600000 });
  closeSync(fd);
  if (task.error) throw task.error;
  if (task.status !== 0 || (cmd === 'checkMesh' && !readFileSync(log, 'utf8').includes('Mesh OK.'))) {
    throw Error(`${cmd} failed: ${readFileSync(log, 'utf8').slice(-1500)}`);
  }
}

const { values } = parseArgs({ options: {
  level: { type: 'string' },
  'max-co': { type: 'string', default: '0.2' },
  'max-dt': { type: 'string', default: '0.0015' },
} });
const entries = readdirSync('.', { withFileTypes: true });
if (entries.length !== 1 || entries[0].name !== 'recipe.json' || !entries[0].isFile()) {
  throw Error('Use a fresh work directory containing recipe.json only');
}
const recipe = JSON.parse(readFileSync('recipe.json', 'utf8'));
const c = parameters(recipe, values.level, Number(values['max-co']), Number(values['max-dt']));
generate(c);
run('blockMesh');
run('checkMesh');
run('setFields');
run('postProcess', '-func', 'writeCellCentres', '-time', '0');
run('interFoam');
const result = extract(c, recipe);
writeFileSync('result.tmp', JSON.stringify(result), { flag: 'wx' });
renameSync('result.tmp', 'result.json');
console.log({ level: c.level, cells: result.cells, peakForce: result.peakForce });
