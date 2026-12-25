import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export const density = 1025; // kg/m³
export const nu = 1.05e-6; // m²/s
export const iterations = 500;

// Local x is crossflow, local z spans one metre along the member. Each
// quadrant connects a circular arc to one side of the outer box (±8D).
function mesh(diameter) {
  const radius = diameter / 2;
  const box = 8 * diameter;
  const corners = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
  const vertices = [0, 1].flatMap(z => [radius / Math.SQRT2, box].flatMap(r =>
    corners.map(([x, y]) => `(${x*r} ${y*r} ${z})`)));
  const edges = [], blocks = [], wall = [], ends = [], outer = [];
  for (const [i, [x, y]] of [[1, 0], [0, 1], [-1, 0], [0, -1]].entries()) {
    const j = (i + 1) % 4;
    for (const z of [0, 1]) edges.push(`arc ${i+8*z} ${j+8*z} (${x*radius} ${y*radius} ${z})`);
    const face = [i, i+4, j+4, j];
    const back = face.map(v => v+8);
    blocks.push(`hex (${[...face, ...back].join(' ')}) (56 24 1) simpleGrading (100 1 1)`);
    wall.push(`(${j} ${i} ${i+8} ${j+8})`);
    ends.push(`(${face.reverse().join(' ')}) (${back.join(' ')})`);
    outer.push(`(${i+4} ${j+4} ${j+12} ${i+12})`);
  }
  return `scale 1;
vertices (${vertices.join('\n')});
edges (${edges.join('\n')});
blocks (${blocks.join('\n')});
boundary (
  member { type wall; faces (${wall.join(' ')}); }
  inlet { type patch; faces (${outer[2]}); }
  outlet { type patch; faces (${outer[0]}); }
  sides { type symmetry; faces (${outer[1]} ${outer[3]}); }
  ends { type empty; faces (${ends.join(' ')}); }
);`;
}

function controls() {
  const pressure = operation => `wall_${operation} {
    type surfaceFieldValue; libs ("libfieldFunctionObjects.so");
    regionType patch; name member; operation ${operation}; fields (p);
    writeFields false; writeControl timeStep; writeInterval 1;
  }`;
  return `application simpleFoam;
startFrom startTime; startTime 0; stopAt endTime; endTime ${iterations}; deltaT 1;
writeControl timeStep; writeInterval ${iterations}; writePrecision 10; writeFormat ascii;
functions {
  load {
    type forces; libs ("libforces.so"); patches (member);
    rho rhoInf; rhoInf ${density}; CofR (0 0 0);
    writeControl timeStep; writeInterval 1;
  }
  ${pressure('min')}
  ${pressure('max')}
}`;
}

export function generate(root, { diameterM, currentMps }) {
  for (const dir of ['0', 'constant', 'system']) mkdirSync(join(root, dir), { recursive: true });
  function file(path, body, type = 'dictionary') {
    writeFileSync(join(root, path), `FoamFile {
  version 2.0; format ascii; class ${type}; object ${basename(path)};
}
${body}\n`);
  }
  file('system/blockMeshDict', mesh(diameterM));
  file('system/controlDict', controls());
  file('constant/transportProperties', `transportModel Newtonian; nu [0 2 -1 0 0 0 0] ${nu};`);
  file('constant/turbulenceProperties', `simulationType RAS;
RAS { RASModel kEpsilon; turbulence on; printCoeffs on; }`);
  file('system/fvSchemes', `ddtSchemes { default steadyState; }
gradSchemes { default Gauss linear; }
divSchemes {
  default none;
  div(phi,U) bounded Gauss upwind;
  div(phi,k) bounded Gauss upwind;
  div(phi,epsilon) bounded Gauss upwind;
  div((nuEff*dev2(T(grad(U))))) Gauss linear;
}
laplacianSchemes { default Gauss linear corrected; }
interpolationSchemes { default linear; }
snGradSchemes { default corrected; }
wallDist { method meshWave; }`);
  file('system/fvSolution', `solvers {
  p { solver GAMG; tolerance 1e-8; relTol 0.05; smoother GaussSeidel; }
  "(U|k|epsilon)" { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-8; relTol 0.1; }
}
SIMPLE { nNonOrthogonalCorrectors 1; }
relaxationFactors { fields { p 0.3; } equations { U 0.7; k 0.6; epsilon 0.6; } }`);

  const k = 1.5 * (0.05 * currentMps) ** 2;
  const epsilon = 0.09 ** 0.75 * k ** 1.5 / (0.07 * diameterM);
  const zero = 'type zeroGradient;';
  const fixed = value => `type fixedValue; value uniform ${value};`;
  function field(name, units, value, wall, inlet = fixed(value), outlet = zero) {
    file(`0/${name}`, `dimensions [0 ${units} 0 0 0 0];
internalField uniform ${value};
boundaryField {
  inlet { ${inlet} } outlet { ${outlet} }
  member { ${wall} } sides { type symmetry; } ends { type empty; }
}`, name === 'U' ? 'volVectorField' : 'volScalarField');
  }
  field('U', '1 -1', `(${currentMps} 0 0)`, 'type noSlip;');
  field('p', '2 -2', 0, zero, zero, fixed(0));
  field('k', '2 -2', k, `type kqRWallFunction; value uniform ${k};`);
  field('epsilon', '2 -3', epsilon, `type epsilonWallFunction; value uniform ${epsilon};`);
  const calculated = 'type calculated; value uniform 0;';
  field('nut', '2 -1', 0, 'type nutkWallFunction; value uniform 0;', calculated, calculated);
}
