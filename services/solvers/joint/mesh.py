"""Multi-block solid O-grid. Geometry in metres, node IDs zero-based internally."""
from math import acos, asin, cos, degrees, hypot, isfinite, pi, sin, sqrt

LEVELS = {  # divisions per quadrant, chord layers, brace & fillet layers
    'coarse': (6, 2, 1), 'medium': (8, 2, 2), 'fine': (12, 3, 3)
}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def mix(a, b, fraction):
    return tuple(x + (y-x)*fraction for x,y in zip(a,b))


def cross(a, b):
    x,y,z = a
    u,v,w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def dot(a,b):
    return sum(x*y for x,y in zip(a,b))


def dimension(x):
    check(type(x) in (float,int) and isfinite(x) and 0 < x < 1000, 'invalid dimension')
    return x


class Mesh:
    def __init__(self, r, level):
        check(r['fictional'] is True and r['id']=='sample-jacket-lift', 'fictional recipe only')
        R,T,B,t = [dimension(r[k])/scale for k,scale in (
            ('legDiameter',2),('legWall',1),('braceDiameter',2),('braceWall',1))]
        check(.02*R < T < .2*R and .02*B < t < .2*B and .2*R < B < .52*R, 'unsupported tube ratios')
        # From lower (-X,-Z) corner to level 1 on the same face, CAD Y up.
        n = r['levels']
        check(type(n) is int and 2 <= n <= 10, 'invalid level count')
        x,y = map(dimension, r['baseBay'])
        a,b = map(dimension, r['topBay'])
        leg = ((x-a)/2, (y-b)/2, dimension(r['height']))
        diag = (x-leg[0]/(n-1), leg[1]/(n-1), leg[2]/(n-1))
        c = dot(leg,diag)/(hypot(*leg)*hypot(*diag))
        check(0 <= c < .85, 'unsupported brace angle')
        s = sqrt(1-c*c)
        self.axis = (s,0,c)
        self.nodes, self.cells, self.ends, self.cut, self.path = [], [], [], [], []
        self.lookup = {}
        self.B,self.t = B,t
        q,layers,w = LEVELS[level]
        z0 = R*c/s
        self.geometry = dict(angleDeg=degrees(acos(c)), braceAxis=self.axis,
                             chordLengthM=8*R, braceLengthM=6*B, weldLegM=t,
                             patchCenterM=[R,0,z0])
        self.resolution = dict(sectors=4*q,chordLayers=layers,braceLayers=w,weldLegDivisions=w)

        # Foot of a brace generator at radius r and polar direction (u,v).
        # Work in developed chord coordinates (arc length, axial offset).
        def foot(r,d):
            u,v = d
            y = r*u
            return R*asin(y/R), (c*(sqrt(R*R-y*y)-R)+r*v)/s

        def cyl(p,k=layers):
            arc,z = p
            radius = R-T*(1-k/layers)
            return self.node((radius*cos(arc/R),radius*sin(arc/R),z0+z))

        def tile(points):
            bottom = [cyl(p,0) for p in points]
            for k in range(1,layers+1):
                top = [cyl(p,k) for p in points]
                self.cells.append(('chord',bottom+top))
                bottom = top

        def grid(xs,zs):
            for x1,x2 in zip(xs,xs[1:]):
                for z1,z2 in zip(zs,zs[1:]):
                    tile([(x1,z1),(x2,z1),(x2,z2),(x1,z2)])

        def line(lo,hi,count):
            return [lo+(hi-lo)*i/count for i in range(count+1)]

        side = line(-1,1,q)
        square = [(x,-1) for x in side[:-1]]+[(1,z) for z in side[:-1]]+[
            (-x,1) for x in side[:-1]]+[(-1,-z) for z in side[:-1]]
        directions = [(x/hypot(x,z),z/hypot(x,z)) for x,z in square]
        core = .43*(B-t)
        outer = .95*R
        grid([x*core for x in side],[z*core/s for z in side])
        middle = [x*outer for x in side]
        around = line(outer,pi*R,2*q)
        full = [-x for x in around[:0:-1]] + middle + around[1:]
        grid(around,middle)
        grid([-x for x in around[:0:-1]]+[-outer],middle)
        grid(full,line(-4*R,-outer,2*q))
        grid(full,line(outer,4*R,2*q))

        # Chord under the hollow, under brace wall, under fillet and beyond toe.
        radii = line(B-t,B,w) + line(B,B+t,w)[1:]
        offsets = [.4*T,T,2*T]
        far = B+t+offsets[-1]*s
        check(far < .84*R, 'footprint too large')
        for lo,hi in zip([0]+offsets,offsets):
            radii.extend(line(B+t+lo*s,B+t+hi*s,w)[1:])
        rings = []
        for p,d in zip(square,directions):
            start = (p[0]*core,p[1]*core/s)
            end = (p[0]*outer,p[1]*outer)
            ring = [mix(start,foot(B-t,d),i) for i in line(0,1,q//2)[:-1]]
            ring += [foot(r,d) for r in radii]
            ring += [mix(foot(far,d),end,i) for i in line(0,1,q//2+1)[1:]]
            rings.append(ring)
        for left,right in zip(rings,rings[1:]+rings[:1]):
            for i in range(len(left)-1):
                tile([left[i],left[i+1],right[i+1],right[i]])
        self.ends = [i for i,p in enumerate(self.nodes) if abs(abs(p[2]-z0)-4*R)<1e-8]
        self.path = [(dx,self.lookup[self.key((R,0,z0+(B+t)/s+dx))]) for dx in offsets]

        # A common transverse cut plane after a graded transition from the saddle.
        def generator(d,i,j):
            r = B+t*i/w
            p = self.nodes[cyl(foot(r,d))]
            h = j*t/w if j <= w else t + (6*B-dot(p,self.axis)-t)*((j-w)/(2*q))**1.65
            return self.node(tuple(x+h*a for x,a in zip(p,self.axis)))

        for d,e in zip(directions,directions[1:]+directions[:1]):
            def section(i,j):
                return [generator(d,i,j),generator(d,i+1,j),generator(e,i+1,j),generator(e,i,j)]
            for i in range(-w,0):
                for j in range(w+2*q):
                    cell = section(i,j)+section(i,j+1)
                    self.cells.append(('brace',cell))
                    if j == w+2*q-1:
                        self.cut.append(cell[4:])
            for i in range(w):
                for j in range(w-i-1):
                    self.cells.append(('weld',section(i,j)+section(i,j+1)))
                j = w-i-1
                self.cells.append(('weld',[generator(v,a,b) for v in (d,e)
                                            for a,b in [(i,j),(i,j+1),(i+1,j)]]))

    @staticmethod
    def key(p):
        return tuple(round(x,10) for x in p)

    def node(self,p):
        idx = self.lookup.setdefault(self.key(p),len(self.nodes))
        if idx == len(self.nodes):
            self.nodes.append(p)
        return idx

    def skin(self):
        faces = {}
        for region,cell in self.cells:
            n = len(cell)//2
            local = [cell[:n][::-1],cell[n:]]
            for i in range(n):
                j = (i+1)%n
                local.append([cell[i],cell[j],cell[j+n],cell[i+n]])
            for face in local:
                key = tuple(sorted(face))
                if key in faces:
                    del faces[key]
                else:
                    faces[key] = (region,face)
        ids = sorted({i for _,face in faces.values() for i in face})
        remap = {i:k for k,i in enumerate(ids)}
        tris,regions = [],[]
        for name,face in faces.values():
            for j in range(1,len(face)-1):
                tris.append([remap[i] for i in (face[0],face[j],face[j+1])])
                regions.append(name)
        return ids,dict(vertices=[[round(x,7) for x in self.nodes[i]] for i in ids],
                        triangles=tris,regions=regions,fields={})

    def quality(self):
        # At each corner: two cyclic in-plane edges, then bottom-to-top edge.
        # This is the normalized signed corner triple product on bricks and wedges.
        def edge(i,j):
            return tuple(b-a for a,b in zip(self.nodes[i],self.nodes[j]))

        minimum = 1.
        for region,cell in self.cells:
            n = len(cell)//2
            for h in (0,n):
                for k in range(n):
                    a = edge(cell[h+k],cell[h+(k+1)%n])
                    b = edge(cell[h+k],cell[h+(k-1)%n])
                    c = edge(cell[k],cell[k+n])
                    jac = dot(cross(a,b),c)/(hypot(*a)*hypot(*b)*hypot(*c))
                    check(jac>0, 'non-positive corner in '+region)
                    minimum = min(minimum,jac)
        return minimum
