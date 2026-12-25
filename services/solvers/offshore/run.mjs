import { closeSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { generate, grid, settings } from './case.mjs';
import { report } from './report.mjs';

const {values} = parseArgs({options:{level:{type:'string',default:'medium'},
  speed:{type:'string'},amplitude:{type:'string'},'max-dt':{type:'string'},'max-co':{type:'string'}}});
const {level} = values;
if (readdirSync('.').length!==1 || !lstatSync('recipe.json').isFile())
  throw Error('Mount an empty job directory with only a regular recipe.json');
const recipe = JSON.parse(readFileSync('recipe.json','utf8'));
const g = grid(recipe,level,settings(values));
mkdirSync('case');
generate('case',g);
for (const command of ['blockMesh','checkMesh','interFoam']) {
  const log = `case/log.${command}`;
  const fd = openSync(log,'wx');
  const run = spawnSync(command,[],{cwd:'case',env:{...process.env,PWD:process.cwd()+'/case'},stdio:['ignore',fd,fd],timeout:600000});
  closeSync(fd);
  if (run.error) throw run.error;
  if (run.status!==0 || (command==='checkMesh' && !readFileSync(log,'utf8').includes('Mesh OK.')))
    throw Error(`${command} failed; inspect ${log}`);
  console.log(command,'finished');
}
const result = report('case',recipe,level,g);
writeFileSync('result.tmp',JSON.stringify(result)+'\n',{flag:'wx'});
renameSync('result.tmp','result.json');
console.log(level,g.cells,'cells, peak vertical force (N)',result.peakForceN);
