"""Fictional linear static local tubular joint. Run in a fresh job directory."""
import argparse
import json
import math
from pathlib import Path
import subprocess
from collections import defaultdict
from mesh import Mesh,LEVELS,check,cross,dot


def resultants(mesh, forces):
    def total(vectors):
        return [math.fsum(row) for row in zip(*vectors)]
    return total(forces.values()), total(cross(mesh.nodes[i],f) for i,f in forces.items())


def loads(mesh, case):
    # Integrate constant or linear longitudinal traction using 2x2 Gauss quadrature.
    # Normalize by the actual faceted area or second moment, not a point couple.
    s,_,c = mesh.axis
    bending = case == 'bending'
    weights = defaultdict(float)
    gauss = [-1/math.sqrt(3),1/math.sqrt(3)]
    for face in mesh.cut:
        p = [mesh.nodes[i] for i in face]
        for u in gauss:
            for v in gauss:
                signs = [(-1,-1),(1,-1),(1,1),(-1,1)]
                shape = [(1+a*u)*(1+b*v)/4 for a,b in signs]
                du = [a*(1+b*v)/4 for a,b in signs]
                dv = [b*(1+a*u)/4 for a,b in signs]
                jac = math.hypot(*cross([dot(du,k) for k in zip(*p)], [dot(dv,k) for k in zip(*p)]))
                arm = dot(shape, [s*z-c*x for x,y,z in p])
                for i,f in zip(face,shape):
                    weights[i] += f*jac*(arm if bending else 1)
    raw = {i:[w*x for x in mesh.axis] for i,w in weights.items()}
    force,moment = resultants(mesh,raw)
    scale = 1e5/moment[1] if bending else 1e6/math.hypot(*force)
    return {i:[x*scale for x in f] for i,f in raw.items()}


def run(mesh,case,forces):
    lines = ['*NODE,NSET=ALLN']
    lines.extend(f'{i},{x:.12g},{y:.12g},{z:.12g}' for i,(x,y,z) in enumerate(mesh.nodes,1))
    for region,n,kind in [('chord',8,'C3D8I'),('brace',8,'C3D8I'),('weld',8,'C3D8I'),('weld',6,'C3D6')]:
        group = [str(i)+','+','.join(str(k+1) for k in cell)
                 for i,(name,cell) in enumerate(mesh.cells,1) if region==name and len(cell)==n]
        if group:
            lines.extend([f'*ELEMENT,TYPE={kind},ELSET={region}{n}',*group])
    lines += ['*ELSET,ELSET=JOINT,GENERATE',f'1,{len(mesh.cells)},1',
              '*MATERIAL,NAME=STEEL','*ELASTIC','210000000000.,0.3',
              '*SOLID SECTION,ELSET=JOINT,MATERIAL=STEEL','*NSET,NSET=ENDS']
    lines.extend(str(i+1) for i in mesh.ends)
    lines += ['*BOUNDARY','ENDS,1,3','*STEP','*STATIC','*CLOAD']
    lines.extend(f'{i+1},{k},{x:.12E}' for i,f in forces.items() for k,x in enumerate(f,1) if x)
    lines += ['*NODE PRINT,NSET=ALLN','U','*NODE PRINT,NSET=ENDS','RF','*EL PRINT,ELSET=JOINT','S',
              '*EL PRINT,ELSET=JOINT,TOTALS=ONLY','ELSE','*END STEP']
    Path(case+'.inp').write_text('\n'.join(lines)+'\n')
    with Path(case+'.log').open('w') as out:
        subprocess.run(['ccx',case],stdout=out,stderr=subprocess.STDOUT,check=True)
    log = Path(case+'.log').read_text().lower()
    check('job finished' in log and 'singular' not in log and '*error' not in log, 'CCX failed: see '+case+'.log')


def mises(xx,yy,zz,xy,xz,yz):
    return math.sqrt(.5*((xx-yy)**2+(yy-zz)**2+(zz-xx)**2)+3*(xy*xy+xz*xz+yz*yz))/1e6


def read(mesh,case):
    disp,rf = {},{}
    samples = [[] for _ in mesh.cells]
    section = energy = None
    with Path(case+'.dat').open() as dat:
        for line in dat:
            row = line.split()
            if not row:
                continue
            if section == 'total':
                energy = float(row[0])
                section = None
                continue
            if not row[0].isdigit():
                section = row[0]
                continue
            i = int(row[0])-1
            values = list(map(float,row[1:]))
            check(all(map(math.isfinite,values)), 'invalid solution')
            if section == 'stresses':
                check(values[0] == len(samples[i])+1, 'integration point sequence')
                samples[i].append(mises(*values[1:]))
            else:
                check(len(values)==3, 'missing vector')
                if section == 'displacements':
                    disp[i] = [v*1000 for v in values]
                elif section == 'forces':
                    rf[i] = values
    check(disp.keys()==set(range(len(mesh.nodes))) and rf.keys()==set(mesh.ends), 'incomplete CCX vectors')
    # Recover a smoothed field for display only. Preserve through-thickness bending
    # on the chord by averaging each radial half separately (Gauss planes 1:4,5:8).
    smooth = defaultdict(list)
    peaks = {}
    for i,((region,cell),v) in enumerate(zip(mesh.cells,samples),1):
        check(len(v)==(8 if len(cell)==8 else 2), 'missing integration points')
        peaks[region] = max(peaks.get(region,(0,0,0)),(max(v),i,v.index(max(v))+1))
        for k,node in enumerate(cell):
            ips = v[4*(k//4):4*(k//4)+4] if region=='chord' else v
            smooth[node].append(sum(ips)/len(ips))
    return energy,disp,rf,peaks,{i:sum(v)/len(v) for i,v in smooth.items()}


def evaluate(mesh,case,ids,surface):
    forces = loads(mesh,case)
    applied,ma = resultants(mesh,forces)
    run(mesh,case,forces)
    energy,disp,rf,peaks,stress = read(mesh,case)
    work = math.fsum(dot(f,disp[i]) for i,f in forces.items())/2000
    check(energy is not None and energy > 0 and math.isclose(energy,work,rel_tol=1e-5),
          f'energy imbalance: {energy} vs {work} J')
    reaction,mr = resultants(mesh,rf)
    force_error = math.dist(applied,[-x for x in reaction])
    moment_error = math.dist(ma,[-x for x in mr])
    check(force_error < 10 and moment_error < 10, 'force or moment imbalance')
    B,t = mesh.B,mesh.t
    area = math.pi*(B**2-(B-t)**2)
    modulus = math.pi*(B**4-(B-t)**4)/(4*B)
    nominal = (1e6/area if case=='axial' else 1e5/modulus)/1e6
    path = [dict(distanceMm=d*1000,misesMPa=stress[i],scf=stress[i]/nominal,
                 positionM=mesh.nodes[i]) for d,i in mesh.path]
    surface['fields'][case] = dict(misesMPa=[round(stress[i],4) for i in ids],
        displacementMm=[[round(v,6) for v in disp[i]] for i in ids])
    ends = []
    for sign in (-1,1):
        f,m = resultants(mesh,{i:r for i,r in rf.items() if (mesh.nodes[i][2]-mesh.geometry['patchCenterM'][2])*sign > 0})
        ends.append(dict(end='lower' if sign<0 else 'upper',reactionN=f,reactionNm=m))
    return dict(id=case,appliedN=applied,appliedNm=ma,reactionN=reaction,reactionNm=mr,
                strainEnergyJ=energy,externalWorkJ=work,
                endReactions=ends,forceResidualN=force_error,momentResidualNm=moment_error,
                maxMisesMPa=max(peaks.values())[0],maxDisplacementMm=max(math.hypot(*u) for u in disp.values()),
                regionalPeaks={r:dict(misesMPa=v,element=e,integrationPoint=p) for r,(v,e,p) in peaks.items()},
                nominalMPa=nominal,scf=path[0]['scf'],path=path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--level',choices=LEVELS,default='medium')
    level = parser.parse_args().level
    result = Path('result.json')
    result.unlink(missing_ok=True)
    recipe = json.loads(Path('recipe.json').read_text())
    mesh = Mesh(recipe,level)
    quality = mesh.quality()
    ids,surface = mesh.skin()
    cases = [evaluate(mesh,case,ids,surface) for case in ['axial','bending']]
    info = dict(fictional=True,id=recipe['id'],recipe=recipe,level=level,method='structured-solid-calculix',
                mesh=dict(type='C3D8I + C3D6',nodes=len(mesh.nodes),elements=len(mesh.cells),
                          minScaledCornerJacobian=quality,**mesh.resolution),
                geometry=mesh.geometry,cases=cases,surface='surface.json',elasticModulusPa=210e9,poissonRatio=.3,
                limitations=[
                    'Fictional linear elastic local joint only. Both chord ends clamped. No global load transfer or adjacent members.',
                    'Independent illustrative brace-end loads: 1 MN tension or 100 kNm in-plane bending about +Y. Moments about axes intersection.',
                    'Fully bonded saddle, idealized triangular weld, sharp toes and roots. No residual stress, yielding or defects. Peak integration-point stress is mesh sensitive.',
                    'SCF here is smoothed chord von Mises at +Z crown 0.4 chord walls from toe / nominal brace stress. Not a design hot spot, fatigue SCF or capacity assessment.'
                ])
    Path('surface.json').write_text(json.dumps(surface,separators=(',',':'),allow_nan=False))
    tmp = result.with_suffix('.tmp')
    tmp.write_text(json.dumps(info,indent=2,allow_nan=False)+'\n')
    tmp.replace(result)


if __name__ == '__main__':
    main()
