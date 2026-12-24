"""A compact unlit atlas painted on the curved forms of the figure.

Coordinates are normalized within each tile. Duplicate the borders into the
gutter so mip levels remain clean at the desktop companion's small scale.
"""
import numpy as np
import bpy
from PIL import Image

SIZE, GUTTER, COLS, ROWS = 128, 8, 8, 5
TILES = {}


def blend(a, b, w):
    return a + (b-a)*np.clip(w, 0, 1)[..., None]


def color(c):
    return np.asarray(list(bytes.fromhex(c)), dtype=float)


def smooth(a, b, x):
    u = np.clip((x-a)/(b-a), 0., 1.)
    return u*u*(3 - 2*u)


def uv(tile, u, v):
    x, y = TILES[tile]
    n = SIZE-2*GUTTER-1
    return ((x + GUTTER+.5 + n*max(0, min(u, 1))) / (SIZE*COLS),
            (y + GUTTER+.5 + n*max(0, min(v, 1))) / (SIZE*ROWS))


def paint():
    TILES.clear()
    atlas = np.zeros((ROWS*SIZE, COLS*SIZE, 3), dtype=np.uint8)
    v, u = np.mgrid[0:SIZE, 0:SIZE]
    v = np.clip((v-GUTTER)/(SIZE-2*GUTTER-1), 0, 1)
    u = np.clip((u-GUTTER)/(SIZE-2*GUTTER-1), 0, 1)
    a = (u-.5)*np.pi*2
    ca, sa = np.cos(a), np.sin(a)

    def stamp(key, data):
        x, y = (len(TILES)%COLS)*SIZE, (len(TILES)//COLS)*SIZE
        TILES[key] = (x, y)
        atlas[y:y+SIZE, x:x+SIZE] = np.clip(data+.5, 0, 255).astype(np.uint8)

    def wash(dark, bright, *, shadow=.04, slant=.15):
        light = np.cos(2*a+slant*2)
        rim = np.abs(ca)
        # A broad brush of flat light with one softened step at the turn.
        value = .30 + .70*smooth(-.68, -.12, light)
        data = blend(color(dark), color(bright), value*(.945+.055*np.sin(np.pi*v)))
        return blend(data, color('13183d'), (1-smooth(.015, .11, rim))*shadow)

    def spot(x, y, rx, ry):
        return np.hypot((u-x)/rx, (v-y)/ry)

    for key, dark, bright in (
        ('ink', '0d1130', '15183d'), ('lash', '0c1134', '131a40'),
        ('eyebrow', '17193f', '27234e'), ('skin', 'f4c5c3', 'ffe5dd'),
        ('cheek', 'ef7487', 'ff989a'), ('white', 'c6caef', 'fffefe'),
        ('linen', 'bbbef1', 'fafaff'), ('dress', '202552', '343e7c'),
        ('bow', '111a42', '2b3468'), ('light', 'f5faff', 'ffffff'),
        ('sole', '0c1031', '202648'),
        ('azure', '588fea', '8dc9ff'), ('sheen', '68acfc', '89c9ff'),
        ('hairLine', '101b5a', '19276f'), ('earLine', '8798d6', 'b0bde9'),
        ('sea', '1842ab', '4674ff'), ('sash', '9fa7d7', 'e2e6ff'),
        ('gold', 'b5673b', 'f6c362'),
    ):
        stamp(key, wash(dark, bright))

    # Mary Jane shoes have a piped toe cap, white inset and ruffled sock.
    cap = v-.704+.024*ca
    shoe = wash('121d49', '384783')
    shoe = blend(shoe, color('141a42'), .28*smooth(.03, .23, cap))
    shoe = blend(shoe, color('090e2b'), smooth(.032, .008, np.abs(cap)))
    stamp('shoe', shoe)
    inset = blend(color('fcfbff'), color('e2e7ff'), smooth(.42, .92, spot(.5, .5, .5, .5)))
    inset = blend(inset, color('101636'), smooth(.77, .92, spot(.5, .5, .5, .5)))
    stamp('inset', inset)
    sock = wash('d9ddf9', 'fffefe')
    sock = blend(sock, color('3b4667'), smooth(.43, .11, v)*smooth(-.37, -.99, np.cos(6*a)))
    sock = blend(sock, color('151a42'), smooth(.069, .024, v))
    stamp('sock', sock)

    # Fold lines run across the shoulder frills, starting at the outer
    # scallops and tapering away behind the folded-back cloth.
    frill = wash('b5c2ea', 'fcfbff', shadow=.11)
    t = v-.043*sa**2+.067*sa
    fade = smooth(-.82, -.08, sa)*smooth(.06, .52, ca)
    for center in (.16, .315, .47, .625, .78):
        crease = t-center
        frill = blend(frill, color('99aad7'), .44*fade*smooth(.06, .015, np.abs(crease+.012)))
        frill = blend(frill, color('0f1539'), fade*smooth(.019, .002, np.abs(crease)))
    stamp('frill', frill)

    # A stitched edge curls up where the puffed sleeve meets the cuff.
    cuff = wash('c7ccef', 'fffefe', shadow=.10)
    seam = v-.29-.048*np.sin(a*6)
    tuck = np.sin(a*3+.91*(v-.56))
    cuff = blend(cuff, color('8494c9'), .42*smooth(.15, .03, np.abs(seam+.05)))
    cuff = blend(cuff, color('1a2451'), .77*smooth(.064, .02, np.abs(seam)))
    cuff = blend(cuff, color('242b5b'), smooth(.27, .04, np.abs(tuck))*smooth(.48, .79, v))
    stamp('cuff', cuff)

    # Two layers of petticoat share the same tile. Lavender and indigo
    # turn under each knee while the upper ruffle catches the light.
    hem = wash('ccd2f7', 'fffefe', shadow=.04)
    folds = np.cos(16*a+.21+1.37*(v-.5))
    hem = blend(hem, color('a0abdf'), smooth(.33, .96, folds)*.78)
    hem = blend(hem, color('26305f'), .93*smooth(.27, .22, v))
    hem = blend(hem, color('b2bbe9'), smooth(.16, .11, v))
    hem = blend(hem, color('121a41'), smooth(.032, .007, np.abs(v-.13)))
    edge = .27+.17*smooth(.96, .88, ca)*smooth(.52, .67, ca)
    hem = blend(hem, color('151937'), .93*smooth(.058, .014, np.abs(v-edge)))
    hem = blend(hem, color('2b3673'), smooth(.73, .80, v))
    hem = blend(hem, color('151937'), .95*smooth(.058, .014, np.abs(v-.75)))
    hem = blend(hem, color('52608d'), smooth(.70, .99, -folds)*smooth(.47, .67, v)*smooth(.79, .61, v))
    stamp('hem', hem)

    # Project the whale-tail fold across the gathered front, with a
    # second, tapered stroke curling down from the low point of the V.
    x = (u-.5)*208
    cloth = blend(color('dce1fa'), color('fffeff'), smooth(105, 57, np.abs(x)))
    xs = [-53, -45, -34, -23, -13, -3, 11, 26, 44]
    high = np.interp(x, xs, [.22, .30, .354, .382, .395, .381, .331, .262, .182])
    low = np.interp(x, xs, [.22, .349, .436, .486, .495, .447, .364, .289, .182])
    shape = smooth(-.008, .012, np.minimum(low-v, v-high))
    shape *= smooth(-53, -46, x)*smooth(44, 39, x)
    hook = smooth(-.005, .012, .043+.0013*x-np.abs(v-(.421-.0057*x)))
    hook *= smooth(-30, -24, x)*smooth(2, -8, x)
    cloth = blend(cloth, color('aeb8e2'), np.maximum(shape, hook))
    seam = np.abs(v-.678)
    for offset, flare in ((0, 0), (26, 59), (46, 66)):
        crease = np.abs(np.abs(x)-offset-flare*v)
        line = smooth(2.8, .2, crease)*smooth(.159, .02, v)
        cloth = blend(cloth, color('111936'), line)
    cloth = blend(cloth, color('10183e'), smooth(.031, .006, seam))
    stamp('apron', cloth)

    # Short ink creases start at the gathered edge of each apron flounce.
    frill = wash('d3dafa', 'fffefe')
    beat = np.cos(2*np.pi*(6*v-.08*sa))
    folds = smooth(.80, .998, beat)*smooth(-.47, .1, sa)
    stamp('flounce', blend(frill, color('17224e'), folds))

    # The front is centred at u=.5. Concentrate the rouge low on the cheeks.
    face = blend(color('f5c4c4'), color('ffe6de'), smooth(-.47, .6, ca)*smooth(-.07, .08, v))
    cheek = np.hypot((np.abs(u-.5)-.098)/.058, (v-.128)/.061)
    face = blend(face, color('ffadb4'), np.exp(-cheek**2)*.72)
    stamp('face', face)
    sclera = blend(color('ffffff'), color('b3bee4'), smooth(.54, 1, v)*.97)
    stamp('sclera', sclera)

    # Front-projected on the convex iris. Highlights share the eye's deformation.
    d = np.hypot((u-.5)*2, (v-.5)*2)
    iris = blend(color('386bff'), color('152062'), smooth(.22, .73, v))
    iris = blend(iris, color('3056ee'), smooth(.65, .48, spot(.51, .22, .85, .52))*.79)
    iris = blend(iris, color('87c8ff'), smooth(1.04, .92, spot(.54, .155, .278, .189)))
    iris = blend(iris, color('101749'), smooth(1.04, .89, spot(.51, .539, .131, .195)))
    iris = blend(iris, color('0f1544'), smooth(.86, .98, d))
    # Twin wet glints rotate and blink with the iris, including custom tints.
    shine = spot(.507, .764, .122, .120)
    iris = blend(iris, color('749aff'), .42*np.exp(-shine**2*.5))
    iris = blend(iris, color('ffffff'), smooth(1.09, .88, shine))
    iris = blend(iris, color('ecfcff'), smooth(1.08, .79, spot(.773, .335, .043, .042)))
    stamp('iris', iris)

    lip = blend(color('46203b'), color('a63953'), smooth(1, .14, v))
    lip = blend(lip, color('ff9a9c'), smooth(1.04, .91, spot(.5, .05, .41, .43)))
    lip = blend(lip, color('171637'), smooth(.34, .74, d))
    stamp('mouth', lip)
    for key, lo, hi in (('hair', '15329d', '3157ea'), ('back', '142877', '284ed5'),
                        ('curl', '152c8a', '3259f0'), ('fluke', '1a39aa', '2e54e9'),
                        ('wave', '172f85', '3058e9'), ('flick', '192f96', '345beb'),
                        ('fall', '142d89', '365cfa'), ('spill', '162e95', '315ded'),
                        ('fringe', '1b399f', '2e54e7'), ('mantle', '1f38b8', '3157ec')):
        hair = wash(lo, hi, shadow=.14)
        if key in {'hair', 'curl', 'fringe'}:
            # Discrete sweeps imply the changing brush pressure at the tips.
            streak = smooth(.75, .87, np.abs(ca)) * smooth(.68, .44, v)
            hair = blend(hair, color('5e91ff'), .10*streak)
            hair = blend(hair, color('739eff'), .49*smooth(.04, .0, np.abs(np.abs(sa)-.71))
                         * smooth(.08, .25, v)*smooth(.69, .37, v))
        if key in {'fall', 'spill'}:
            # The crown is seen end-on from the back. Paint in transverse
            # coordinates so strokes cross the UV seam continuously.
            main = key == 'fall'
            x = sa if main else -sa
            s = smooth(.1, -.27, ca)
            line = np.abs(x-.052*np.sin(10*v)) - (.70 if main else .79)
            shape = smooth(.074, .01, abs(line))*smooth(.03, .3, v)*smooth(.90, .41, v)
            hair = blend(hair, color('122984'), s*shape*.53)
            stripe = v-(.237 if main else .226)+.038*x
            glint = np.hypot((x+.13)/.54, stripe/.024)
            dots = np.hypot((x-.54)/.106, (stripe+.03)/.014)
            hair = blend(hair, color('83c8ff'), s*smooth(1.17, .60, np.minimum(glint, dots))*.80)
            stroke = x+.55-.12*np.cos(v*8)
            hair = blend(hair, color('80adff'), s*smooth(.095, .04, abs(stroke))*.36
                         *smooth(.51, .68, v)*smooth(.89, .67, v))
        if key in {'curl', 'spill', 'wave', 'flick'}:
            line = {'curl':.62, 'spill':.69, 'wave':.51, 'flick':.63}[key]
            line = line - .118*sa + .035*np.sin(a+1.3)
            hair = blend(hair, wash('3a75df', '88c7ff'), smooth(line-.014, line+.013, v))
        if key == 'fluke':
            edge = -.415 + .52*smooth(.14, .82, v)
            hair = blend(hair, wash('367ada', '90c9ff'), smooth(edge+.043, edge-.045, sa))
        stamp(key, hair)
    return Image.fromarray(atlas[::-1].copy())


def material(directory):
    path = directory/'Whalegirl.png'
    paint().save(path, optimize=True)
    tex = bpy.data.images.load(str(path))
    tex.name = 'Blue • illustration atlas'
    tex.pack()
    mat = bpy.data.materials.new('Blue • painted porcelain')
    if not mat.node_tree:
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    image = nodes.new('ShaderNodeTexImage')
    image.image = tex
    image.location = (-420, 20)
    output = nodes.new('ShaderNodeOutputMaterial')
    mat.node_tree.links.new(image.outputs['Color'], output.inputs['Surface'])
    return mat
