"""Character Lab garment cuts and swept crop for the pinned hm08 CC0 mesh.

Run in Blender via the master build. All indices refer to the pinned OBJ.
Distances in centimeters. No external garment or hair data is required.
"""
import bpy
import numpy as np
from collections import defaultdict
from math import cos, sin, pi
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from sizing import BODY_KEYS, PROPORTIONS, body_fields
from surface import stabilize


# Linear base color, roughness, metallic.
PALETTE = {
    'Base': [('BaseKnit', (.021, .042, .082), .74, 0),
             ('BaseBinding', (.089, .27, .35), .57, 0)],
    'OutfitA': [('DayShirt', (.023, .165, .154), .72, 0),
                ('DayTrousers', (.049, .068, .105), .83, 0),
                ('DayTrim', (.78, .70, .50), .67, 0),
                ('DayShoes', (.125, .055, .031), .51, 0)],
    'OutfitB': [('TrailLeather', (.215, .045, .023), .48, 0),
                ('TrailTwill', (.064, .053, .051), .83, 0),
                ('TrailBrass', (.70, .40, .114), .34, .78),
                ('TrailBoots', (.065, .024, .013), .50, 0)],
    'Hair': [('HairRoot', (.037, .014, .009), .61, 0),
             ('HairTip', (.070, .026, .014), .56, 0)]
}


def material(name, rgb, rough, metal):
    mat = bpy.data.materials.get(name)
    if not mat:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.diffuse_color, mat.roughness, mat.metallic = (*rgb, 1), rough, metal
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = (*rgb, 1)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
    return mat


class Surface:
    """Collect explicit points, polygon corners and per-corner UVs."""

    def __init__(self):
        self.xyz, self.faces, self.uv, self.slots = [], [], [], []

    def point(self, co):
        self.xyz.append(tuple(co))
        return len(self.xyz) - 1

    def face(self, ids, slot, uv):
        self.faces.append(ids)
        self.slots.append(slot)
        self.uv.extend(uv)

    def object(self, name, subdivide=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.xyz, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        for spec in PALETTE[name]:
            mesh.materials.append(material(*spec))
        mesh.polygons.foreach_set('material_index', np.asarray(self.slots, dtype=np.int32))
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(self.uv, dtype='f').ravel())
        if subdivide:
            m = obj.modifiers.new('Tailoring', 'SUBSURF')
            m.levels = 1
            m.uv_smooth = 'PRESERVE_BOUNDARIES'
            dg = bpy.context.evaluated_depsgraph_get()
            obj.data = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), depsgraph=dg)
            obj.modifiers.clear()
            bpy.data.meshes.remove(mesh)
            obj.data.name = name
        for p in obj.data.polygons:
            p.use_smooth = True
        return obj


class Pattern:
    """Cut through continuous quad strips, then flood-fill between them."""

    def __init__(self, path, vertices):
        self.f, self.uv, tex = [], [], []
        self.edges = defaultdict(set)
        active = False
        for line in Path(path).read_text().splitlines():
            if line.startswith('g '):
                active = line.split()[1] == 'helper-tights'
            if line.startswith('vt '):
                tex.append(tuple(map(float, line.split()[1:3])))
            if active and line.startswith('f '):
                pairs = [[int(i) - 1 for i in pair.split('/')[:2]] for pair in line.split()[1:]]
                face = [i for i, _ in pairs]
                for e in self.sides(face):
                    self.edges[e].add(len(self.f))
                self.f.append(face)
                self.uv.append([tex[t] for _, t in pairs])
        if len(self.f) != 2650 or min(min(f) for f in self.f) != 15328:
            raise ValueError("Expected pinned hm08 helper-tights group")
        # Occupy most of UV0 without distorting the layout. Leave room for trims.
        self.uv = (np.array(self.uv) - (.809991, .883623)) * 9.1 + .024
        self.v = np.array(vertices, dtype=float)
        g = self.v[np.array(self.f)]
        self.normals = np.zeros_like(self.v)
        n = np.cross(g[:, 2] - g[:, 0], g[:, 3] - g[:, 1])
        n /= np.linalg.norm(n, axis=1)[:, None]
        for j in range(4):
            np.add.at(self.normals, np.array(self.f)[:, j], n)
        self.normals /= np.maximum(1e-8, np.linalg.norm(self.normals, axis=1))[:, None]

    @staticmethod
    def sides(f):
        return [tuple(sorted((u, f[j-1]))) for j, u in enumerate(f)]

    def band(self, seed):
        strips = []
        for edge in self.sides(self.f[seed])[:2]:
            stack, found = [edge], set()
            for e in stack:
                for i in sorted(self.edges[e] - found):
                    found.add(i)
                    stack.append(tuple(sorted(set(self.f[i]) - set(e))))
            strips.append(found)
        return min(strips, key=len)

    def fill(self, seed, stops):
        stack, found = [seed], {seed}
        for i in stack:
            for e in self.sides(self.f[i]):
                for j in sorted(self.edges[e] - found - stops):
                    found.add(j)
                    stack.append(j)
        return found

    def make(self, name, profile, hem=(404,1696)):
        base, day = name == 'Base', name == 'OutfitA'
        neck, arm, waist, boot, expansion = {
            'Base': (293, 251, 407, None, .64),
            'OutfitA': (1159, 278, 489, 0, .87),
            'OutfitB': (1169, 310, 508, 335, 1.08)
        }[name]
        stops = self.band(neck) | self.band(arm) | self.band(arm+1292)
        if base:
            stops |= self.band(hem[0]) | self.band(hem[1])
        active = self.fill(474, stops)
        scoop = day and profile == 'Female'
        if scoop:
            # Cut only the front panel. Both halves follow the same quad rows.
            # Leave cloth across the lower chest and a continuous return at the edge.
            xyz = self.v[np.array(self.f)].mean(axis=1)/(self.v[:13380,2].max()*.01)
            def opening(i):
                x,y,z = xyz[i]
                return (y < -3. and abs(x)<5.5 and
                        z > (73.6 if abs(x)<1.7 else 75.45 if abs(x)<3.85 else 78.45))
            active = {i for i in active if not opening(i)}
        belt = self.band(waist)
        bottom = self.fill(482, belt | stops)
        cuffs = {i for i in active if any(len(self.edges[e] & active) == 1
                                        for e in self.sides(self.f[i]))}
        shoe, welt = set(), set()
        if not base:
            welt = self.band(boot) | self.band(boot+1292)
            shoe = self.fill(144, welt) | self.fill(1436, welt)
        shoulder = self.band(221) | self.band(224)
        sleeve_stop = self.band(251) | self.band(1543)
        sleeves = self.fill(255, sleeve_stop) | self.fill(1547, sleeve_stop)
        belt_pts = {u for i in belt for u in self.f[i]}
        cuff_pts = {u for i in cuffs | welt for u in self.f[i]}
        shoe_pts = {u for i in shoe for u in self.f[i]}
        s, ids = Surface(), {}
        for u in sorted({u for i in active for u in self.f[i]}):
            p, n = self.v[u], self.normals[u]
            x, y, z = p
            extra = expansion
            if u in belt_pts:
                extra += .1 if base else .35
            if u in cuff_pts:
                extra += .15 if base else .42
            if u in shoe_pts:
                extra = max(extra, 1.08)
            if abs(x) < 5 and 49 < z < 84 and x*n[0] < 0:
                extra = min(extra, .30)
            q = p + extra * n
            if z < 5:
                q[2] = max(-.86, q[2])
            ids[u] = s.point(q)
        if scoop:
            # Relax the stepped quad boundary into a continuous neckline.
            adj = defaultdict(set)
            for i in cuffs:
                for e in self.sides(self.f[i]):
                    if len(self.edges[e] & active) == 1:
                        a,b = e
                        adj[a].add(b)
                        adj[b].add(a)
            for _ in range(5):
                replacements = {}
                for u, neighbors in adj.items():
                    x,y,z = self.v[u]
                    if z > 110 and y < -4 and abs(x) < 11:
                        point = np.array(s.xyz[ids[u]])
                        mean = np.mean([s.xyz[ids[v]] for v in neighbors],axis=0)
                        replacements[ids[u]] = point+.46*(mean-point)
                for idx,pt in replacements.items():
                    s.xyz[idx] = tuple(pt)
        for i in sorted(active):
            f = self.f[i]
            x, y, z = self.v[f].mean(axis=0)
            if base:
                slot = int(i in cuffs | belt)
            elif i in shoe:
                slot = 3
            elif i in welt:
                slot = 2 if day else 0
            elif i in belt:
                slot = 3
            elif i in cuffs:
                slot = 0 if scoop and z>110 and abs(x)<12 else (2 if day else 3)
            elif i in bottom:
                slot = 1
            elif day:
                slot = 2 if not scoop and i in shoulder else 0
            else:
                slot = 3 if i in sleeves else 0
            s.face([ids[u] for u in f], slot, self.uv[i])
        # Turn every opening under so the hem has a physical edge.
        inside = {}
        k = 0
        for i in sorted(cuffs):
            f = self.f[i]
            for j, e in enumerate(self.sides(f)):
                if len(self.edges[e] & active) != 1:
                    continue
                a, b = f[j-1], f[j]
                for u in [a, b]:
                    if u not in inside:
                        inside[u] = s.point(np.array(s.xyz[ids[u]]) -
                                            (.45 if base else 1.12) * self.normals[u])
                t = .01 + .011*k
                s.face([ids[b], ids[a], inside[a], inside[b]], 1 if base else (2 if day else 3),
                       [(.68,t),(.68,t+.01),(.69,t+.01),(.69,t)])
                k += 1
        if not base:
            self.details(s, ids, belt, day)
        return s.object(name, subdivide=True)

    def details(self, s, ids, belt, day):
        """Beveled belt clasp and harness resting on the profiled tunic."""
        tree = BVHTree.FromPolygons(s.xyz, s.faces)
        front = [np.mean([s.xyz[ids[u]] for u in self.f[i]], axis=0) for i in belt]
        front = sorted(front, key=lambda p: abs(p[0]) + .2*p[1])
        height = front[0][2]

        def project(x, z, lift):
            co, _, _, _ = tree.ray_cast((x, -55, z), (0, 1, 0))
            if co is None:
                raise ValueError('Harness point fell outside the coat')
            return (x, co.y-lift, z)

        def strap(row, width, lift, slot, offset):
            # Inset ends and rolled edges survive the smoothing pass.
            grid = []
            for j, (x,z) in enumerate(row):
                fade = .15 if j in (0, len(row)-1) else 1.
                grid.append([s.point(project(x+width*w, z, lift*fade*h))
                             for w,h in [(-1,-.2),(-1,.9),(-.81,1),(.81,1),(1,.9),(1,-.2)]])
                if j:
                    for k in range(5):
                        uv = [(offset + .011*u, .05 + .88*v/(len(row)-1))
                              for u,v in [(k,j-1),(k+1,j-1),(k+1,j),(k,j)]]
                        s.face([grid[j-1][k],grid[j-1][k+1],grid[j][k+1],grid[j][k]],slot,uv)

        if not day:
            h = np.mean([self.v[self.f[i],2].mean() for i in self.band(221)]) - height + 3.7
            strap([(-9+20*t, height+h*t+1.5) for t in np.linspace(0,1,28)], 2.16, .75, 3, .72)
            strap([(10.7, height+h+1.45+z) for z in [-1.54,-1.38,-1.03,.98,1.2,1.4]],
                  2.72, 1.13, 2, .795)
            # Reinforced placket at the shoulder end of the diagonal strap.
            strap([(6+20*t,height+h*(.75+t)+1.5) for t in np.linspace(0,.07,6)], 2.34, 1.07, 2, .881)
        strap([(0,height+z) for z in [-1.55,-1.4,-1.12,1.12,1.4,1.55]], 2.32, .74, 2, .940)


def crop(tree, coords):
    """Opaque short crop with a fitted hairline and curved, tapered locks."""
    s = Surface()
    top = coords[:,2].max()
    head = coords[coords[:,2] > top - 7.5]
    cy = (head[:,1].max() + head[:,1].min()) * .5
    center = Vector((0, cy, top - 9.2))
    # From forehead to temple, above the ear and round to the nape.
    bounds = [0, 23, 42, 52, 63, 69, 76, 84, 100, 115, 130, 154, 180]
    angles = [62, 60, 63, 72, 78, 92, 85, 85, 87, 102, 115, 120, 122]

    def point(a, t, lift):
        phi = a + .55*max(0.,1-t)**1.35
        yaw = abs((phi*180/pi+180)%360-180)
        theta = (np.interp(yaw, bounds, angles) + sin(8*phi)*.85) * pi/180 * t
        ray = Vector((.8*sin(theta)*sin(phi), -sin(theta)*cos(phi), cos(theta))).normalized()
        co, _, _, _ = tree.ray_cast(center + ray*21, -ray)
        if co is None:
            raise ValueError('Scalp ray missed')
        vol = (.18 + (1 - t**4)*(.55 + .66*max(0, cos(phi)))) + lift
        return s.point(co + ray*vol)

    cols, rows = 80, 20
    pole = point(0, 0, 0)
    last = [pole] * cols
    for j in range(1, rows + 2):
        t = min(1., j/rows)
        cur = [point(2*pi*i/cols, t, -.31 if j > rows else 0.) for i in range(cols)]
        for i in range(cols):
            a, b, u, v = .48*i/cols, .48*(i+1)/cols, (j-1)/(rows+1), j/(rows+1)
            nxt = (i+1) % cols
            ids = [last[i], cur[i], cur[nxt], last[nxt]]
            uv = [(a,u),(a,v),(b,v),(b,u)]
            s.face(ids[:3] if j == 1 else ids, 0, uv[:3] if j == 1 else uv)
        last = cur
    rng = np.random.default_rng(4309)
    count = 0
    for level, num in enumerate([19, 30, 39, 44]):
        for k in range(num):
            angle = 2*pi*(k+.44*level+rng.uniform(-.16,.16))/num
            skip = rng.uniform(-.024,.024)
            start = [.030,.21,.42,.66][level]+skip
            end = [.41,.65,.86,1.01][level]+rng.uniform(-.035,.025)
            w = pi/num*rng.uniform(.94,1.25)
            lift = rng.uniform(.30,.56)*(1-.155*level)
            tint = 1 if rng.random()<.24 else 0
            for j in range(9):
                t = j/8
                part = w*(.12+.88*sin((.06+.94*t)*pi)**.72)
                arch = lift*sin(t*pi)
                strip = [point(angle + x*part, start+(end-start)*t,
                               -.07 + arch*(1.28-1.22*x*x))
                         for x in (-1,-.42,.42,1)]
                if j:
                    for i in range(3):
                        uv = [(.51+(count%12 + u/3*.9)*.04, .006 + (count//12 + v/8*.94)*.089)
                              for u,v in [(i,j-1),(i,j),(i+1,j),(i+1,j-1)]]
                        s.face([last[i],strip[i],strip[i+1],last[i+1]], tint, uv)
                last = strip
            count += 1
    return s.object('Hair')


def positions(data):
    pts = np.empty(3*len(data), dtype=np.float32)
    data.foreach_get('co', pts)
    return pts.reshape(-1,3)


def relax(mesh, base, offsets):
    """Soften local discontinuities where closest triangles change across a fold."""
    mesh.calc_loop_triangles()
    tris = np.array([tuple(t.vertices) for t in mesh.loop_triangles])
    i, j, k = tris.T
    p,q = base[j]-base[i], base[k]-base[i]
    normal = np.cross(p,q)
    norm2 = (normal*normal).sum(1)
    displacements = np.stack(offsets, axis=1)
    # Project independent channels, pairs and combined extremes toward rest.
    singles = np.eye(len(offsets))
    pairs = [singles[a]+singles[b] for a in range(len(offsets)) for b in range(a)]
    masks = np.vstack((singles, np.asarray(pairs).reshape(-1,len(offsets)), np.ones(len(offsets)), 1-singles[:2]))
    rows = np.arange(len(tris))
    for attempt in range(80):
        i,j,k = tris[rows].T
        x = p[rows,None]+masks @ (displacements[j]-displacements[i])
        y = q[rows,None]+masks @ (displacements[k]-displacements[i])
        area = np.einsum('ijk,ik->ij',np.cross(x,y),normal[rows])/norm2[rows,None]
        bad = np.flatnonzero(area.min(axis=1) < .28)
        if not len(bad):
            return displacements.transpose((1,0,2))
        for r in bad:
            c = np.argmin(area[r])
            f = rows[r]
            tri = tris[f]
            g1 = np.cross(y[r,c],normal[f])
            g2 = np.cross(normal[f],x[r,c])
            g = np.stack((-g1-g2,g1,g2))
            step = (.50-area[r,c])*norm2[f]/np.sum(g*g) * .68
            variance = np.std(displacements[tri], axis=0).sum(1)*masks[c]
            weights = variance / variance.sum()
            displacements[tri] += step*g[:,None,:]*weights[None,:,None]
        # Only faces sharing a moved vertex can have changed since the last pass.
        rows = np.flatnonzero(np.isin(tris, tris[rows[bad]]).any(axis=1))
    raise ValueError(f'{mesh.name} still has {len(bad)} unstable triangles')


def bind(obj, body, rig, tree, tris, coords, profile):
    """Interpolate bone weights and each nonzero delta on the same triangles."""
    mesh = obj.data
    pts = positions(mesh.vertices)
    hits = [tree.find_nearest(v) for v in pts]
    corners = tris[[hit[2] for hit in hits]]
    rel = np.asarray([hit[0] for hit in hits]) - coords[corners[:,0]]
    a, b = (coords[corners[:,j]] - coords[corners[:,0]] for j in (1, 2))
    n = np.cross(a, b)
    d = np.maximum(np.sum(n*n, axis=1), 1e-16)
    u, v = (np.sum(np.cross(x, y)*n, axis=1) / d for x, y in [(rel,b),(a,rel)])
    wt = np.clip(np.column_stack([1-u-v,u,v]),0,1)
    wt /= wt.sum(axis=1)[:,None]
    vg = [obj.vertex_groups.new(name=g.name) for g in body.vertex_groups]
    source = [[(g.group,g.weight) for g in vertex.groups] for vertex in body.data.vertices]
    for k, tri in enumerate(corners):
        weights = defaultdict(float)
        for i, t in zip(tri, wt[k]):
            for group, w in source[i]:
                if w*t > .0001:
                    weights[group] += w*t
        best = sorted(weights.items(), key=lambda item: -item[1])[:4]
        total = sum(w for _,w in best)
        if total <= 0:
            raise ValueError(f'Unweighted point on {obj.name} at {k}')
        for group, w in best:
            vg[group].add([k], w/total, 'REPLACE')
    if body.data.shape_keys:
        # Evaluate the same warp directly at clothing vertices. Interpolate
        # only the facial shapes that touch adjacent collars and hair.
        body_delta = body_fields(pts, coords[:,2].max(), profile, layer=obj.name)
        mesh.calc_loop_triangles()
        triangles = np.asarray([tuple(t.vertices) for t in mesh.loop_triangles])
        fields, names = [], []
        for key in list(body.data.shape_keys.key_blocks)[1:]:
            if key.name in body_delta:
                offsets = body_delta[key.name]
                # Give the close-knit layer extra front clearance at high
                # projection. Loose day and trail layers already have ease.
                if obj.name == 'Base' and key.name == 'BellySize':
                    offsets[:,1] *= 1.04
                if np.abs(offsets).max() < 1e-4:
                    continue
                if not mesh.shape_keys:
                    obj.shape_key_add(name='Basis', from_mix=False)
                try:
                    offsets = stabilize(pts, triangles, offsets)
                except ValueError as e:
                    raise ValueError(f'{obj.name} {key.name}: {e}') from e
                target = obj.shape_key_add(name=key.name, from_mix=False)
                target.data.foreach_set('co', np.array(pts+offsets, dtype='f').ravel())
                continue
            delta = positions(key.data) - coords
            offsets = np.sum(delta[corners]*wt[:,:,None], axis=1)
            if np.abs(offsets).max() < 1e-5:
                continue
            fields.append(offsets)
            names.append(key)
        for key, offsets in zip(names, relax(mesh, pts, fields) if fields else []):
            if not mesh.shape_keys:
                obj.shape_key_add(name='Basis', from_mix=False)
            target = obj.shape_key_add(name=key.name, from_mix=False)
            target.data.foreach_set('co', np.array(pts+offsets, dtype='f').ravel())
            target.slider_min, target.slider_max = key.slider_min, key.slider_max
    obj.parent = rig
    obj.modifiers.new('Skinning', 'ARMATURE').object = rig


def build(profile, body, rig, all_vertices, path_to_base_obj):
    coords = positions(body.data.vertices)
    if len(coords) != 13380 or not np.allclose(coords, np.array(all_vertices)[:13380], atol=.01):
        raise ValueError('Expected body vertices in hm08 order and centimeter space')
    body.data.calc_loop_triangles()
    tris = np.asarray([tuple(t.vertices) for t in body.data.loop_triangles])
    tree = BVHTree.FromPolygons(coords, tris, all_triangles=True)
    pattern = Pattern(path_to_base_obj, all_vertices)
    out = {}
    for group in PALETTE:
        obj = crop(tree, coords) if group == 'Hair' else pattern.make(group, profile)
        bind(obj, body, rig, tree, tris, coords, profile)
        out[group] = [obj]

    # Use a conservative common interior that stays clear of every open seam.
    skin = body.data.materials[0]
    covered = skin.copy()
    covered.name = 'SkinCovered'
    body.data.materials.append(covered)
    slot = len(body.data.materials)-1
    tall = coords[:,2].max()
    selected = []
    for p in body.data.polygons:
        x,y,z = p.center
        width = .080 if z > .68*tall else .122
        if profile == 'Female' and z > .702*tall and y < -.036*tall and abs(x) < .072*tall:
            continue
        if p.material_index == 0 and .442*tall <= z <= .758*tall and abs(x) < width*tall:
            p.material_index = slot
            selected.append(p.index)
    # Include underarm faces only when the original normal from the face center
    # and four inset corners hits every garment. A short sleeve can expose the
    # crevice, so never hide the whole region using a broad AABB.
    trees = []
    for name in ('Base','OutfitA','OutfitB'):
        mesh = out[name][0].data
        mesh.calc_loop_triangles()
        trees.append(BVHTree.FromPolygons(positions(mesh.vertices),
                     [tuple(t.vertices) for t in mesh.loop_triangles], all_triangles=True))
    for poly in body.data.polygons:
        x,y,z = poly.center
        if poly.material_index or not (.71*tall < z < .762*tall and abs(x)<.129*tall and abs(y)<.036*tall):
            continue
        starts = [poly.center] + [poly.center.lerp(body.data.vertices[i].co,.72) for i in poly.vertices]
        if all(surface.ray_cast(origin, poly.normal, 5.)[0] is not None
               for surface in trees for origin in starts):
            poly.material_index = slot
            selected.append(poly.index)
    print(f'Wardrobe {profile}: {len(selected)} covered skin faces')
    return out


def screen(profile):
    """Offline source check. Run wardrobe.py directly in Blender after build.py."""
    from itertools import combinations
    source = Path(__file__).resolve().parents[2] / 'SourceArt' / profile
    bpy.ops.wm.open_mainfile(filepath=str(source / f'SK_{profile}.blend'))
    pairs = [('BuildLean','BuildHeavy')]+[(k+'Small',k) for k in PROPORTIONS]
    keys = list(BODY_KEYS)
    cases = [[]] + [[k] for k in keys]
    # Only one endpoint in a pair is active at once. Screen all four
    # directions of every pair of different logical sliders.
    for left, right in combinations(pairs,2):
        cases.extend([[a,b] for a in left for b in right])
    cases += [[pair[idx] for pair in pairs] for idx in (0,1)]
    cases += [['BuildLean']+PROPORTIONS,['BuildHeavy']+[k+'Small' for k in PROPORTIONS]]
    # A subset can be run in a separate process on larger catalogs.
    import os, json
    offset=int(os.environ.get('LAB_SHARD','0'))
    step=int(os.environ.get('LAB_SHARDS','1'))
    if not 0 <= offset < step:
        raise ValueError('Invalid LAB_SHARD index')
    cases=cases[offset::step]
    surfaces = {}
    for name in ('Body', 'Base', 'OutfitA', 'OutfitB'):
        mesh = bpy.data.objects[name].data
        mesh.calc_loop_triangles()
        tris = np.array([tuple(t.vertices) for t in mesh.loop_triangles])
        basis = positions(mesh.vertices)
        deltas = {k.name: positions(k.data)-basis for k in mesh.shape_keys.key_blocks if k.name in keys}
        surfaces[name] = (basis, deltas, tris)
    failures = []
    for state in cases:
        trees = {}
        for name, (basis, deltas, tris) in surfaces.items():
            coords = basis + sum(deltas[key] for key in state if key in deltas)
            trees[name] = BVHTree.FromPolygons(coords, tris, all_triangles=True)
            if name != 'Body':
                count = len(trees['Body'].overlap(trees[name]))
                if count:
                    failures.append((state, name, count))
    report={'profile':profile,'shard':offset,'shards':step,
            'checked':len(cases)*3,'overlaps':failures}
    if os.environ.get('LAB_REPORT'):
        dest=Path(os.environ['LAB_REPORT'])/f'{profile}-{offset}.json'
        dest.write_text(json.dumps(report),encoding='utf-8')
    print(f'{profile}: {len(cases)*3} source garment screens. Overlaps {len(failures)}. '
          f'First cases {failures[:3]}', flush=True)
    return failures


if __name__ == '__main__':
    requested = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['Male','Female']
    results = [screen(profile) for profile in requested]
    if any(results):
        raise ValueError('Body intersects one or more garment triangles')
