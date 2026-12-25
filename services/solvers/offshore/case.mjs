import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const endTime = 0.55, gap = 0.52;
export function settings(options={}) {
  function value(key,min,max,fallback) {
    if(options[key]===undefined) return fallback;
    const v = Number(options[key]);
    if (!String(options[key]).trim() || !Number.isFinite(v) || v<min || v>max)
      throw Error(key+' must be between '+min+' and '+max);
    return v;
  }
  const maxCo=value('max-co',0.2,0.65,0.65);
  return {speedMps:value('speed',1.2,2.4,1.8),maxCo,maxAlphaCo:Math.min(maxCo,0.4),
    maxDeltaT:value('max-dt',0.001,0.008,0.008),
    wave:{amplitudeM:value('amplitude',0,0.58,0.58),wavelengthM:36}};
}
const resolution = { coarse:[8,5,9,5,4], medium:[12,7,14,8,6], fine:[16,9,19,11,8] };
const corners = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const faces = [[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2],[0,3,2,1],[4,5,6,7]];
const tuple = xs => `(${xs.join(' ')})`;
export function grid(recipe,level,config=settings()) {
  const {wave}=config;
  const {mudmat:b,matThickness:h} = recipe;
  if (recipe.fictional !== true || recipe.id !== 'sample-jacket-lift' ||
      !Number.isFinite(b) || b<4 || b>7 || !Number.isFinite(h) || h<0.04 || h>0.10 ||
      !Object.hasOwn(resolution,level)) throw Error('Unsupported sample, mesh or plate dimensions');
  const [n,deep,lower,upper,sky] = resolution[level];
  const x = [-9,-b/2,b/2,9], z = [-3.5,-1,0,h,h+0.6,h+2.5];
  const dzCounts = [deep,lower,1,upper,sky];
  const vertices = z.flatMap(c=>x.flatMap(v=>x.map(u=>tuple([u,v,c]))));
  const patches = {sides:[],bottom:[],sky:[],under:[],over:[],rim:[]};
  const blocks = [], alpha = [], slice = [];
  let fluidVolume = 0, water = 0;
  const solid = (i,j,k)=>i===1 && j===1 && k===2;
  for (let k=0;k<5;k++) for(let j=0;j<3;j++) for(let i=0;i<3;i++) {
    if (solid(i,j,k)) continue;
    const nz = dzCounts[k], dx=(x[i+1]-x[i])/n, dy=(x[j+1]-x[j])/n, dz=(z[k+1]-z[k])/nz;
    const ids = corners.map(([u,v,w])=>i+u+4*(j+v)+16*(k+w));
    blocks.push(`hex ${tuple(ids)} (${n} ${n} ${nz}) simpleGrading (1 1 1)`);
    for (const [f,indices] of faces.entries()) {
      const neighbor = [i,j,k], axis = Math.floor(f/2);
      neighbor[axis] += f%2 ? 1 : -1;
      let patch;
      if (solid(...neighbor)) patch = f===5?'under':f===4?'over':'rim';
      else if (neighbor[axis]<0 || neighbor[axis]>[2,2,4][axis])
        patch = axis!==2 ? 'sides' : f===4 ? 'bottom' : 'sky';
      if (patch) patches[patch].push(tuple(indices.map(p=>ids[p])));
    }
    // blockMesh orders block-local cells x-fastest. Integrate initial VOF with 16 x strips.
    for(let l=0;l<nz;l++) for(let r=0;r<n;r++) for(let q=0;q<n;q++) {
      const x0=x[i]+q*dx, z0=z[k]+l*dz;
      let a=0;
      for(let s=0;s<16;s++) {
        const eta = -gap+wave.amplitudeM*Math.sin(2*Math.PI*(x0+(s+0.5)*dx/16)/wave.wavelengthM);
        a+=Math.min(1,Math.max(0,(eta-z0)/dz))/16;
      }
      if (j===1 && (r===n/2 || r===n/2-1)) slice.push({x0,z0,dx,dz,id:alpha.length});
      alpha.push(a); fluidVolume+=dx*dy*dz; water+=a*dx*dy*dz;
    }
  }
  const boundary = Object.entries(patches).map(([name,fs])=>{
    const type = name==='sides'?'symmetry':['bottom','sky'].includes(name)?'patch':'wall';
    return `${name} { type ${type}; faces (${fs.join(' ')}); }`;
  });
  const mesh=`scale 1; vertices (${vertices.join('\n')}); edges ();
blocks (${blocks.join('\n')}); boundary (${boundary.join('\n')});`;
  return {config,mesh,blocks,alpha,cells:alpha.length,fluidVolume,water,slice,n};
}

function controls({maxCo,maxAlphaCo,maxDeltaT}) {
  const monitor = (id,patch,operation,fields)=>`${id} {
    type surfaceFieldValue; libs ("libfieldFunctionObjects.so"); regionType patch;
    name ${patch}; operation ${operation}; fields (${fields}); writeFields false;
    writeControl timeStep; writeInterval 1;
  }`;
  return `application interFoam;
startFrom startTime; startTime 0; stopAt endTime; endTime ${endTime}; deltaT ${Math.min(0.003,maxDeltaT)};
adjustTimeStep yes; maxCo ${maxCo}; maxAlphaCo ${maxAlphaCo}; maxDeltaT ${maxDeltaT};
writeControl adjustableRunTime; writeInterval 0.05; writePrecision 10; timePrecision 12;
writeFormat ascii; runTimeModifiable no;
functions {
  load { type forces; libs ("libforces.so"); patches (under over rim);
    p p; rho rho; CofR (0 0 0); writeControl timeStep; writeInterval 1; }
  ${monitor('underMean','under','areaAverage','alpha.water p')}
  ${monitor('overMean','over','areaAverage','alpha.water p')}
  ${monitor('underMax','under','max','p alpha.water')}
  ${monitor('skyMax','sky','max','alpha.water')}
  water { type volFieldValue; libs ("libfieldFunctionObjects.so"); regionType all;
    operation volIntegrate; fields (alpha.water); writeFields false;
    writeControl timeStep; writeInterval 1; }
}`;
}

export function generate(root,g) {
  for(const dir of ['0','constant','system']) mkdirSync(join(root,dir),{recursive:true});
  function file(path,body,type='dictionary') {
    writeFileSync(join(root,path),`FoamFile {
  version 2.0; format ascii; class ${type}; object ${basename(path)};
}\n${body}\n`);
  }
  file('system/blockMeshDict',g.mesh);
  file('system/controlDict',controls(g.config));
  file('constant/g','dimensions [0 1 -2 0 0 0 0]; value (0 0 -9.81);','uniformDimensionedVectorField');
  file('constant/transportProperties',`phases (water air);
water { transportModel Newtonian; nu 1.05e-6; rho 1025; }
air { transportModel Newtonian; nu 1.5e-5; rho 1.225; }
sigma 0.072;`);
  file('constant/turbulenceProperties','simulationType laminar;');
  file('system/fvSchemes',`ddtSchemes { default Euler; }
gradSchemes { default Gauss linear; }
divSchemes {
  default none; div(rhoPhi,U) Gauss upwind; div(phi,alpha) Gauss vanLeer;
  div(phirb,alpha) Gauss interfaceCompression;
  div(((rho*nuEff)*dev2(T(grad(U))))) Gauss linear;
}
laplacianSchemes { default Gauss linear orthogonal; }
interpolationSchemes { default linear; }
snGradSchemes { default orthogonal; }`);
  file('system/fvSolution',`solvers {
  "alpha.water.*" { nAlphaCorr 1; nAlphaSubCycles 2; cAlpha 1; }
  "pcorr.*" { solver PCG; preconditioner DIC; tolerance 1e-7; relTol 0; }
  p_rgh { solver PCG; preconditioner DIC; tolerance 1e-8; relTol 0.02; }
  p_rghFinal { $p_rgh; relTol 0; }
  U { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-7; relTol 0; }
  UFinal { $U; }
}
PIMPLE { momentumPredictor yes; nOuterCorrectors 1; nCorrectors 2; nNonOrthogonalCorrectors 0; }`);
  function field(name,units,internal,wall,bottom,sky) {
    file(`0/${name}`,`dimensions [${units} 0 0 0 0]; internalField ${internal};
boundaryField {
  bottom { ${bottom} } sky { ${sky} } sides { type symmetry; }
  "(under|over|rim)" { ${wall} }
}`,name==='U'?'volVectorField':'volScalarField');
  }
  const velocity = `uniform (0 0 ${g.config.speedMps})`;
  field('U','0 1 -1',velocity,'type noSlip;',`type fixedValue; value ${velocity};`,
    `type pressureInletOutletVelocity; value ${velocity};`);
  const flux='type fixedFluxPressure; value uniform 0;';
  field('p_rgh','1 -1 -2','uniform 0',flux,flux,'type totalPressure; p0 uniform 0; value uniform 0;');
  field('alpha.water','0 0 0',`nonuniform List<scalar> ${g.cells}\n(${g.alpha.join('\n')})`,
    'type zeroGradient;','type fixedValue; value uniform 1;',
    'type inletOutlet; inletValue uniform 0; value uniform 0;');
}
