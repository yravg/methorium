import { readFileSync, readdirSync } from 'node:fs';
const read=path=>readFileSync(path,'utf8');
function requireData(ok,description) {
  if (!ok) throw Error(`CFD check failed: ${description}`);
}
function numbers(line,count) {
  const data=line.replace(/[()]/g,' ').trim().split(/\s+/).map(Number);
  requireData(data.length===count && data.every(Number.isFinite),'unexpected numeric data');
  return data;
}
function table(file,count) {
  return read(`postProcessing/${file}.dat`).trim().split('\n').filter(line=>!line.startsWith('#')).map(line=>numbers(line,count));
}
export function historyFrom(load,wall,datum) {
  requireData(load.length===wall.length && load.length>1,'force and wall trace length');
  return load.map(([t,fx,fy,,px,py,,vx,vy],i)=>{
    requireData(t===wall[i][0] && t>(load[i-1]?.[0]??0),'time alignment');
    requireData(Math.hypot(fx-px-vx,fy-py-vy)<1e-4,'force decomposition');
    return {t,fx,fy,pMax:wall[i][1]+datum};
  });
}
export function integrate(history) {
  let x=0,y=0;
  for(let i=1;i<history.length;i++) {
    const a=history[i-1], b=history[i];
    x+=(a.fx+b.fx)*(b.t-a.t)/2;
    y+=(a.fy+b.fy)*(b.t-a.t)/2;
  }
  return {x,y};
}

// Use actual CFD cell centres, not regular block indices: near the tube the grid curves.
export function gridMap({width,height,tube},centres,nx,ny) {
  return Array.from({length:nx*ny},(_,k)=>{
    const x=(k%nx+0.5)*width/nx, y=(Math.floor(k/nx)+0.5)*height/ny;
    if(Math.hypot(x-tube.x,y-tube.y)<tube.diameter/2) return null;
    let best=Infinity,index=-1;
    for(let i=0;i<centres.length;i+=3) {
      const dist=(centres[i]-x)**2+(centres[i+1]-y)**2;
      if(dist<best) { best=dist; index=i/3; }
    }
    return index;
  });
}
function field(file,cells,components=1) {
  const text=read(file);
  if(file.endsWith('/p')) requireData(/dimensions\s+\[1 -1 -2 0 0 0 0\]/.test(text),'physical pressure in Pa');
  const m=text.match(/internalField\s+nonuniform List<\w+>\s+(\d+)\s*\(([\s\S]*?)\n\)\s*;/);
  requireData(Number(m?.[1])===cells,`field size: ${file}`);
  return numbers(m[2],cells*components);
}
function snapshots(c,cells,datum) {
  const nx=128,ny=64;
  const map=gridMap(c,field('0/C',cells,3),nx,ny);
  const times=readdirSync('.').filter(name=>Number(name)>0).sort((a,b)=>a-b);
  requireData(times.length===24 && Math.abs(Number(times.at(-1))-c.endTime)<1e-8,'snapshot times');
  return times.map(dir=>{
    const water=field(`${dir}/alpha.water`,cells), pressure=field(`${dir}/p`,cells);
    return {t:Number(dir),nx,ny,xMin:0,xMax:c.width,yMin:0,yMax:c.height,
      alpha:map.map(i=>i===null?null:Math.round(Math.max(0,Math.min(1,water[i]))*1e5)/1e5),
      p:map.map(i=>i===null?null:Math.round((pressure[i]+datum)*10)/10)};
  });
}

export function extract(c,recipe) {
  const log=read('log.interFoam');
  requireData(log.trim().endsWith('End') && read('log.checkMesh').includes('Mesh OK.'),'mesh and solver completion');
  const cells=Number(read('log.checkMesh').match(/cells:\s+(\d+)/)?.[1]);
  const wall=table('contact/0/surfaceFieldValue',3);
  const volumes=table('volume/0/volFieldValue',2);
  // interFoam p = p_rgh + rho*g.h. Reference gauge to still air at vent, not at bed.
  const datum=1.2*9.81*c.height;
  const history=historyFrom(table('load/0/force',10),wall,datum);
  requireData(Math.abs(history.at(-1).t-c.endTime)<1e-8,'full time range');
  requireData(volumes.length===history.length && volumes.every(([t],i)=>t===history[i].t),'water trace');
  const initial=c.gate*c.head+(c.width-c.gate)*c.depth;
  const final=volumes.at(-1)[1];
  const maxRelativeError=Math.max(...volumes.map(([,v])=>Math.abs(v-initial)/initial));
  requireData(maxRelativeError<0.001,'water volume drift');
  const conservation={initial,final,relativeError:Math.abs(final-initial)/initial,maxRelativeError};
  const series=re=>{
    const values=Array.from(log.matchAll(re),m=>Number(m[1]));
    requireData(values.length>=history.length && values.every(Number.isFinite),'solver diagnostics');
    return values;
  };
  const maxCourant=Math.max(...series(/^Courant Number .*max: (\S+)/gm));
  const maxAlphaCourant=Math.max(...series(/^Interface Courant Number .*max: (\S+)/gm));
  const minAlpha=Math.min(...series(/Min\(alpha.water\) = (\S+)/g));
  const maxAlpha=Math.max(...series(/Max\(alpha.water\) = (\S+)/g));
  requireData(maxCourant<1 && maxAlphaCourant<1 && minAlpha>=-1e-4 && maxAlpha<=1.0001,'Courant and alpha bounds');
  const firstContactTime=wall.find(([, ,a])=>a>=0.5)?.[0]??null;
  const magnitude=h=>Math.hypot(h.fx,h.fy);
  const peak=history.reduce((a,b)=>magnitude(b)>magnitude(a)?b:a);
  const pressure=history.reduce((a,b)=>b.pMax>a.pMax?b:a);
  return {fictional:true,id:recipe.id,recipe,method:'OpenFOAM interFoam | 2D dam-break bore on a horizontal tube',
    limitations:['Fictional, laminar two-phase VOF section with rigid walls and unit span; no 3D, FSI, turbulent closure or air compressibility.',
      'Total loads include hydrostatic and air contributions. Peaks are mesh- and step-sensitive, not certified slam loads.'],
    level:c.level,tube:c.tube,cells,controls:{...c,gravity:9.81,rhoWater:1025,rhoAir:1.2,span:1,contactThreshold:0.5},
    maxCourant,maxAlphaCourant,minAlpha,maxAlpha,conservation,firstContactTime,
    peakTime:peak.t,peakForce:magnitude(peak),peakPressure:pressure.pMax,peakPressureTime:pressure.t,
    impulse:integrate(history),history,frames:snapshots(c,cells,datum)};
}
