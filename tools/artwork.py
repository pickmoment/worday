"""Original paper landscape and grain. Optional regeneration with Pillow and NumPy."""
from pathlib import Path
from math import sin, cos, pi
from random import Random
import numpy as np
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
assets = root / 'src' / 'assets'
assets.mkdir(exist_ok=True)
rng = Random(49)
rand = rng.uniform
pick = rng.choice
W, H = 1600, 550
im = Image.new('RGBA', (W,H))
draw = ImageDraw.Draw(im)

def poly(col, *pts):
    draw.polygon(pts, fill=col)

def oval(x,y,w,h,col):
    draw.ellipse((x-w,y-h,x+w,y+h), fill=col)

def line(col,width,*pts):
    draw.line(pts, fill=col, width=width, joint='curve')

def landscape(col, height):
    ridge = [(x,height(x)+rand(-2,2)) for x in range(0,W+3,3)]
    draw.polygon([(0,H), *ridge,(W,H)],fill=col)

def tree(x,y,h,c,sh):
    line('#63543e',max(2,int(h/30)),(x,y),(x-2,y-h*.8))
    breadth = h*rand(.12,.2)
    base = y-h*.2
    outline = []
    for i in range(120):
        a = pi*i/60
        xx = x+cos(a)*breadth*(.9+sin(a)*.3)*rand(.89,1.10)
        yy = base-h*.4+sin(a)*h*.40+rand(-3,3)
        outline.append((xx,yy))
    draw.polygon(outline,fill=c)
    for _ in range(int(h*1.8)):
        a = rand(0,pi*2)
        w = rand(.1,1)
        xx = x+cos(a)*breadth*(.9+sin(a)*.3)*w
        yy = base-h*.4+sin(a)*h*.4*w
        if xx>x+rand(-breadth*.8,breadth):
            line(sh,2,(xx,yy),(xx-1,yy+rand(2,h*.05)))
    line(sh,2,(x+1,y-h*.72),(x+1,y-h*.22))
    for i in range(5):
        a = h*(.3+.065*i)
        line(sh,2,(x,y-a),(x+(-1)**i*breadth*.58,y-a-h*.1))

# Distant ochre sun, birds and successive layers of open fields.
oval(388,188,87,87,'#f6be68')
for x,y,s in [(694,81,1.2),(763,42,.92),(826,94,.74)]:
    line('#626856',4,(x-22*s,y-11*s),(x-9*s,y-8*s),(x,y),(x+8*s,y-12*s),(x+21*s,y-17*s))
landscape('#ccdad0',lambda x: 231+32*sin(x/110)+14*sin(x/71))
landscape('#a0bcae',lambda x: 270-42*sin(x/149)+21*cos(x/107))
landscape('#9fae72',lambda x: 332-68*cos(x/196)+14*sin(x/107))
for x in [106,149,202,245,258,678,703,732,777,824,898,935,1328,1385,1408,1538,1570]:
    tree(x,320+22*sin(x/227),rand(42,117),'#718c69','#527759')
landscape('#d6cd82',lambda x: 358-43*sin(x/244))
for x in range(0,740,32):
    line('#b5ae61',3,(x,431),(x+164,365),(x+213,351))
landscape('#a6b365',lambda x:407+48*sin(x/266))
for x,h in [(957,174),(1015,204),(1331,234),(1410,281),(1491,170)]:
    tree(x,369,h,'#456b55','#2e5146')

# Plastered farmhouse, red tiled roof, open shutters.
poly('#f7ddac',(1068,246),(1213,243),(1211,368),(1065,375))
poly('#fff1cf',(1210,267),(1260,205),(1315,274),(1314,376),(1210,370))
poly('#b85434',(1082,236),(1083,180),(1109,180),(1109,221))
poly('#ce5733',(1033,272),(1098,193),(1262,193),(1209,274))
poly('#914532',(1209,274),(1262,193),(1327,276),(1313,276),(1261,210),(1220,274))
for x in range(1104,1260,8):
    line(pick(['#e68042','#b84928','#da7044']),2,(x,200),(x-54,266))
for x in [1098,1160,1282]:
    poly('#49605a',(x,299),(x+21,299),(x+21,330),(x,330))
    line('#edc78f',3,(x+11,299),(x+11,330))
    line('#edc78f',3,(x,313),(x+21,313))
poly('#80553a',(1230,308),(1263,308),(1264,368),(1230,370))
oval(1258,253,11,11,'#6f5944')
for x in [947,971,1015,1072,1126,1347,1380]:
    oval(x,358,rand(20,48),rand(17,36),pick(['#628150','#839451','#57754b']))
landscape('#809a54',lambda x: 387-30*cos((x-1300)/240))
path=[]
for y in range(362,H+5):
    p=(y-362)/(H-362)
    center=1245-504*p+118*sin(p*7)
    path.append((center,y,7+94*p*p))
draw.polygon([(x-w+rand(-4,4),y) for x,y,w in path]+[(x+w+rand(-4,4),y) for x,y,w in path[::-1]],fill='#ebcf95')
for x,h in [(28,228),(94,180),(168,118),(404,91),(445,122)]:
    tree(x,410,h,'#4b724e','#355441')
def foreground(x):
    return 424+221*sin(x/500)+26*sin(x/147)

landscape('#597e4f',foreground)
for _ in range(3600):
    x=rand(0,W)
    y=rand(366,H)
    if y < foreground(x)-16: continue
    line(pick(['#3f6b43','#637a3c','#8ea759','#b3b456']),rng.randint(1,4),(x,y),(x+rand(-6,6),y-rand(3,18)))
for _ in range(480):
    x=pick([rand(-20,540),rand(1060,1620)])
    y=rand(421,600)
    if y < foreground(x)-12: continue
    s=rand(.16,1.1)
    col=pick(['#fbdb79','#fff1c6','#f8e9c6','#e76739'])
    h=rand(17,82)*s
    line('#426646',2,(x,y),(x-6*s,y-h))
    for i in range(5):
        oval(x-6*s+cos(i*1.26)*6*s,y-h+sin(i*1.26)*6*s,5*s,5*s,col)
    oval(x-6*s,y-h,4*s,4*s,'#e69c39')

noise=np.random.default_rng(8)
arr=np.array(im)
arr[:,:,:3]=np.clip(arr[:,:,:3]+noise.normal(0,12,(H,W,1)),0,255)
Image.fromarray(arr).save(assets/'meadow.webp',quality=84)
Image.fromarray(noise.integers(0,256,(128,128),dtype=np.uint8)).save(assets/'grain.webp',quality=83)
