import { mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

export function parameters(recipe, level='medium', co=0.2, dt=0.0015) {
  const d = recipe.braceDiameter;
  if (recipe.id !== 'sample-jacket-lift' || recipe.fictional !== true || !Number.isFinite(d) || d < 0.3 || d > 1.2)
    throw Error('Expected fictional sample-jacket-lift with 0.3 to 1.2 m braceDiameter');
  const n = new Map([['coarse',16],['medium',24],['fine',32]]).get(level);
  if (!n || !(co >= 0.1 && co <= 0.2 && dt >= 0.0001 && dt <= 0.005)) throw Error('Invalid level or time controls');
  return {level,n,dx:2*d/n,co,dt,tube:{x:4*d,y:1.5*d,diameter:d},width:8*d,height:4*d,
    depth:0.5*d,head:2.5*d,gate:2*d,endTime:0.72*Math.sqrt(d/0.6)};
}

// Four annular quadrants meet eight rectangular blocks. One metre along z.
export function mesh({tube:{x,y,diameter:d},width,height,n}) {
  const vertices=[], edges=[], blocks=[], faces={tank:[],vent:[],tube:[],ends:[]};
  const point=(a,b)=>{vertices.push([a,b]);return vertices.length-1;};
  const grid=[0,y-d,y+d,height].map(b=>[0,x-d,x+d,width].map(a=>point(a,b)));
  const inner=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>point(x+a*d/Math.sqrt(8),y+b*d/Math.sqrt(8)));
  const back=i=>i+vertices.length;
  const list=a=>`(${a.join(' ')})`;
  const wall=(name,a,b)=>faces[name].push(list([a,b,back(b),back(a)]));
  function block(v,nx,ny) {
    blocks.push(`hex ${list([...v,...v.map(back)])} (${nx} ${ny} 1) simpleGrading (1 1 1)`);
    faces.ends.push(list(v.map(back)),list([...v].reverse()));
  }
  for (let j=0;j<3;j++) for (let i=0;i<3;i++) {
    const v=[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]];
    if(i===1 && j===1) {
      for (const [k,[a,b]] of [[0,-1],[1,0],[0,1],[-1,0]].entries()) {
        const l=(k+1)%4;
        block([inner[k],v[k],v[l],inner[l]],3*n/8,n);
        wall('tube',inner[l],inner[k]);
        for(const z of [0,1]) edges.push(`arc ${inner[k]+z*vertices.length} ${inner[l]+z*vertices.length} (${x+a*d/2} ${y+b*d/2} ${z})`);
      }
    } else {
      block(v,[1.5,1,1.5][i]*n,[0.25,1,0.75][j]*n);
      if (!j) wall('tank',v[0],v[1]);
      if (i===2) wall('tank',v[1],v[2]);
      if (j===2) wall('vent',v[2],v[3]);
      if (!i) wall('tank',v[3],v[0]);
    }
  }
  return `scale 1;
vertices (${[0,1].flatMap(z=>vertices.map(v=>list([...v,z]))).join('\n')});
edges (${edges.join('\n')});
blocks (${blocks.join('\n')});
boundary (${Object.entries(faces).map(([name,f])=>`${name} { type ${{ends:'empty',vent:'patch'}[name]??'wall'}; faces (${f.join(' ')}); }`).join('\n')});`;
}

export function generate(c) {
  for (const dir of ['0','system','constant']) mkdirSync(dir);
  function file(path,body,type='dictionary') {
    writeFileSync(path,`FoamFile { version 2.0; format ascii; class ${type}; object ${basename(path)}; }\n${body}\n`);
  }
  file('system/blockMeshDict',mesh(c));
  file('system/controlDict',`application interFoam;
startFrom startTime; startTime 0; stopAt endTime; endTime ${c.endTime};
deltaT 0.0001; adjustTimeStep yes; maxCo ${c.co}; maxAlphaCo ${c.co}; maxDeltaT ${c.dt};
writeControl adjustableRunTime; writeInterval ${c.endTime/24}; writePrecision 10; writeFormat ascii; timePrecision 10;
functions {
  load {
    type forces; libs ("libforces.so"); patches (tube); rho rho; CofR (${c.tube.x} ${c.tube.y} 0.5);
    writeControl timeStep; writeInterval 1;
  }
  contact {
    type surfaceFieldValue; libs ("libfieldFunctionObjects.so");
    regionType patch; name tube; operation max; fields (p alpha.water);
    writeFields false; writeControl timeStep; writeInterval 1;
  }
  volume {
    type volFieldValue; libs ("libfieldFunctionObjects.so");
    regionType all; operation volIntegrate; fields (alpha.water);
    writeFields false; writeControl timeStep; writeInterval 1;
  }
}`);
  file('constant/g','dimensions [0 1 -2 0 0 0 0]; value (0 -9.81 0);','uniformDimensionedVectorField');
  file('constant/transportProperties',`phases (water air);
water { transportModel Newtonian; nu 1.05e-6; rho 1025; }
air { transportModel Newtonian; nu 1.5e-5; rho 1.2; }
sigma 0.072;`);
  file('constant/turbulenceProperties','simulationType laminar;');
  file('system/setFieldsDict',`defaultFieldValues (volScalarFieldValue alpha.water 0);
regions (
  boxToCell { box (-1 -1 -1) (${c.gate} ${c.head} 2); fieldValues (volScalarFieldValue alpha.water 1); }
  boxToCell { box (-1 -1 -1) (${c.width+1} ${c.depth} 2); fieldValues (volScalarFieldValue alpha.water 1); }
);`);
  file('system/fvSchemes',`ddtSchemes { default Euler; }
gradSchemes { default Gauss linear; }
divSchemes {
  default none;
  div(rhoPhi,U) Gauss limitedLinearV 1;
  div(phi,alpha) Gauss vanLeer;
  div(phirb,alpha) Gauss interfaceCompression;
  div(((rho*nuEff)*dev2(T(grad(U))))) Gauss linear;
}
laplacianSchemes { default Gauss linear corrected; }
interpolationSchemes { default linear; }
snGradSchemes { default corrected; }`);
  file('system/fvSolution',`solvers {
  "alpha.water.*" { nAlphaCorr 2; nAlphaSubCycles 1; cAlpha 1; }
  "pcorr.*" { solver PCG; preconditioner DIC; tolerance 1e-6; relTol 0; }
  p_rgh { solver GAMG; smoother DICGaussSeidel; tolerance 1e-7; relTol 0.03; }
  p_rghFinal { $p_rgh; relTol 0; }
  "U.*" { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-7; relTol 0; }
}
PIMPLE { momentumPredictor yes; nOuterCorrectors 1; nCorrectors 2; nNonOrthogonalCorrectors 1; }`);
  function field(name,dim,value,wall,vent) {
    file(`0/${name}`,`dimensions [${dim} 0 0 0 0];
internalField uniform ${value};
boundaryField {
  tube { ${wall} } tank { ${wall} } vent { ${vent} } ends { type empty; }
}`,name==='U'?'volVectorField':'volScalarField');
  }
  field('alpha.water','0 0 0',0,'type zeroGradient;','type inletOutlet; inletValue uniform 0; value uniform 0;');
  field('U','0 1 -1','(0 0 0)','type noSlip;','type pressureInletOutletVelocity; value uniform (0 0 0);');
  field('p_rgh','1 -1 -2',0,'type fixedFluxPressure; value uniform 0;','type totalPressure; p0 uniform 0; value uniform 0;');
}
