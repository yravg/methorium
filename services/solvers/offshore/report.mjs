import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { endTime, gap } from './case.mjs';

function check(test,message) { if (!test) throw Error(message); }
export function readTable(text,width) {
  const rows=text.split('\n').map(s=>s.trim()).filter(s=>s && !s.startsWith('#'))
    .map(s=>s.replace(/[()]/g,' ').trim().split(/\s+/).map(Number));
  check(rows.length && rows.every((row,i)=>row.length===width && row.every(Number.isFinite) &&
    row[0]>(i?rows[i-1][0]:0)),'Missing, malformed or unordered monitor record');
  return rows;
}
export const integral=(previous,a,b,dt)=>previous+(a+b)*0.5*dt;

// Planar cut through the middle of the plate. Average the two cells straddling
// y=0; sample containing cells in x,z. Align z=0 and z=h to raster grid lines.
export function frameMap(g,recipe) {
  const h=recipe.matThickness, b=recipe.mudmat;
  const nx=g.n*3, low=Math.ceil(1.25/h), ny=low+Math.ceil(1.8/h);
  const indices=[];
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) {
    // Bias exact facet ties to the positive side, beyond roundoff only.
    const x=-9+(i+0.5)*18/nx+1e-10, z=(j-low+0.5)*h+1e-10;
    const ids=g.slice.filter(c=>x>=c.x0 && x<c.x0+c.dx && z>=c.z0 && z<c.z0+c.dz).map(c=>c.id);
    const solid=Math.abs(x)<b/2 && z>0 && z<h;
    check(ids.length===(solid?0:2),'Unexpected cell coverage in section');
    indices.push(solid?null:ids);
  }
  return {nx,ny,xMin:-9,xMax:9,yMin:-low*h,yMax:(ny-low)*h,indices};
}
function frames(root,g,recipe) {
  const {indices,...shape}=frameMap(g,recipe);
  function sample(dir,field) {
    const text=readFileSync(join(root,dir,field),'utf8');
    const m=text.match(/internalField\s+nonuniform\s+List<scalar>\s+(\d+)\s*\(([^)]*)\)/);
    check(m && +m[1]===g.cells,'Missing scalar field '+field);
    const values=m[2].trim().split(/\s+/).map(Number);
    check(values.length===g.cells && values.every(Number.isFinite),'Bad cell data');
    return indices.map(pair=>pair===null?null:(values[pair[0]]+values[pair[1]])/2);
  }
  const dirs=readdirSync(root).filter(d=>Number(d)>0).sort((a,b)=>Number(a)-Number(b));
  check(dirs.length===11 && dirs.every((d,i)=>Math.abs(Number(d)-(i+1)*0.05)<1e-8),'Incomplete write times');
  return dirs.map(d=>({t:Number(d),...shape,alpha:sample(d,'alpha.water'),p:sample(d,'p')}));
}

export function report(root,recipe,level,g) {
  function table(name,n,file='surfaceFieldValue') {
    return readTable(readFileSync(join(root,'postProcessing',name,'0',file+'.dat'),'utf8'),n);
  }
  const loads=table('load',10,'force');
  const [under,over,local,sky,water]=[table('underMean',3),table('overMean',3),table('underMax',3),
    table('skyMax',2),table('water',2,'volFieldValue')];
  for(const rows of [under,over,local,sky,water]) check(rows.length===loads.length &&
    rows.every(([t],i)=>loads[i][0]===t),'Mismatched solver times');
  check(Math.abs(loads.at(-1)[0]-endTime)<1e-8,'Incomplete interFoam solve');
  const b=recipe.mudmat, {speedMps}=g.config;
  let impulseNs=0, horizontal=0, maxWaterErrorM3=0, maxPressureClosureN=0, maxSplitErrorN=0;
  const history=loads.map((row,i)=>{
    const t=row[0], forceN=row.slice(1,4), pressureForceN=row.slice(4,7), viscousForceN=row.slice(7);
    const fx=forceN[0], fy=forceN[2], pMax=local[i][1], wetFraction=under[i][1];
    const meanUnderPressurePa=under[i][2], meanOverPressurePa=over[i][2];
    maxPressureClosureN=Math.max(maxPressureClosureN,Math.abs(pressureForceN[2]-b*b*(meanUnderPressurePa-meanOverPressurePa)));
    maxSplitErrorN=Math.max(maxSplitErrorN,...forceN.map((f,k)=>Math.abs(f-pressureForceN[k]-viscousForceN[k])));
    const waterVolumeM3=water[i][1], waterErrorM3=waterVolumeM3-g.water-18**2*speedMps*t;
    maxWaterErrorM3=Math.max(maxWaterErrorM3,Math.abs(waterErrorM3));
    if (i) {
      const prev=loads[i-1];
      impulseNs=integral(impulseNs,prev[3],fy,t-prev[0]);
      horizontal=integral(horizontal,prev[1],fx,t-prev[0]);
    }
    return {t,timeS:t,fx,fy,forceN,pressureForceN,viscousForceN,pMax,meanUnderPressurePa,meanOverPressurePa,
      immersionM:speedMps*t-gap,wetFraction,maxUnderAlpha:local[i][2],topWetFraction:over[i][1],
      waterVolumeM3,waterErrorM3,impulseNs};
  });
  // Output files have ten significant decimal places. Check arithmetic closure, not a load limit.
  check(maxPressureClosureN<0.01 && maxSplitErrorN<0.01,'Pressure or force decomposition inconsistent');
  const peak=history.reduce((a,v)=>a.fy>=v.fy?a:v);
  const log=readFileSync(join(root,'log.interFoam'),'utf8');
  const matches=re=>Array.from(log.matchAll(re),m=>Number(m[1]));
  const minAlpha=Math.min(...matches(/Min\(alpha.water\) = (\S+)/g));
  const maxAlpha=Math.max(...matches(/Max\(alpha.water\) = (\S+)/g));
  const observedMaxCo=Math.max(...matches(/^Courant Number mean: \S+ max: (\S+)/gm));
  const cumulativeContinuity=matches(/cumulative = (\S+)/g).at(-1);
  check([minAlpha,maxAlpha,observedMaxCo,cumulativeContinuity].every(Number.isFinite),'Missing solver diagnostics');
  check(minAlpha>=-1e-6 && maxAlpha<=1.000001,'Phase fraction exceeds numerical tolerance');
  const maxSkyAlpha=Math.max(...sky.map(row=>row[1]));
  const admittedM3=18**2*speedMps*endTime;
  return {fictional:true,id:recipe.id,recipe,level,cells:g.cells,...g.config,
    method:'OpenFOAM interFoam 3D two-phase mudmat entry',
    limitations:[
      'Fictional isolated square plate. Prescribed constant descent, no jacket, rigging, flexibility or feedback.',
      'Finite slip tank with a released standing-wave displacement, not a sustained progressive sea.',
      'Incompressible laminar VOF, diffuse interface and unresolved air film, turbulence and spray. Peaks are grid and time sensitive.',
      'Impulse integrates net fluid load from first computed sample, including startup, air and buoyancy. No separated added mass.',
      'No-top-loss water budget includes unmeasured spray outflow in residual. Not validated against physical tests or for design.'
    ],
    plate:{xMin:-b/2,xMax:b/2,yMin:0,yMax:recipe.matThickness},
    history,frames:frames(root,g,recipe),
    firstContactTime:history.find(r=>r.wetFraction>=0.005)?.t??null,
    firstHalfCellTime:history.find(r=>r.maxUnderAlpha>=0.5)?.t??null,
    peakForceN:peak.fy,peakTimeS:peak.t,peakTime:peak.t,impulseNs,impulse:{x:horizontal,y:impulseNs},
    conservation:{initialWaterM3:g.water,admittedM3,maxWaterErrorM3,maxSkyAlpha,cumulativeContinuity},
    diagnostics:{maxPressureClosureN,maxSplitErrorN,minAlpha,maxAlpha,observedMaxCo},
  };
}
