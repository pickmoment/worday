"""Generate Worday's ink landscape."""
from pathlib import Path
import random as r
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
r.seed(13)
rng = np.random.default_rng(7)
W,H=1800,490
canvas = Image.new("RGB",(W,H),"white")
d=ImageDraw.Draw(canvas)
d.ellipse((1184,62,1316,194),fill="#c0684c")

def noise(n):
    return np.interp(np.linspace(0,n,W), np.arange(n+1), rng.normal(size=n+1))

def ridge(points, ink, trees=0):
    y = np.interp(np.linspace(0,1,W), np.linspace(0,1,len(points)),points)
    y += noise(40)*7 + noise(130)*4 + noise(600)*2
    d.polygon([(i,int(h)) for i,h in enumerate(y)]+[(W,420),(0,420)],fill=ink)
    if trees:
        for i in range(0,W,3):
            h=trees*r.uniform(.2,1)
            d.polygon([(i-4,y[i]+4),(i,y[i]-h),(i+4,y[i]+5)],fill=ink)
    a=np.asarray(canvas).astype(float)
    mist=np.clip((np.arange(H)[:,None]-y[None,:]-10)/115,0,.84)
    canvas.paste(Image.fromarray((a+(255-a)*mist[:,:,None]).astype('uint8')))

ridge([294,245,259,182,235,198,247,168,205,108,163,140,210],"#d0d5ce")
ridge([182,157,201,192,246,310,284,248,302,262,250,211,212],"#a9b8b4",10)
ridge([192,205,265,270,305,330,354,309,316,271,222,188,156],"#879f9d",20)
ridge([204,237,285,288,339,376,412,401,370,350,293,274,230],"#647e7b",23)
d.rectangle((0,394,W,H),fill="white")
for i in range(320):
    x=r.randrange(W)
    y=r.randrange(395,478)
    v=r.randrange(187,244)
    d.line((x,y,x+r.randrange(4,96),y),fill=(v-10,v,v),width=r.randrange(1,4))

def pine(x,y,h,ink):
    d.line((x,y,x-3,y-h),ink,int(h/85)+1)
    for j in range(int(h*.6)):
        t=r.uniform(.04,.9)
        l=h*(t**.6)*r.uniform(.045,.16)*r.choice([-1,1])
        yy=y-h*(1-t)
        xx=x-3*(1-t)
        d.line((xx,yy,xx+l,yy+h*.047),ink,2)
        for k in range(7):
            f=r.random()
            sx=xx+l*f
            sy=yy+f*h*.047
            d.line((sx,sy,sx+l*.2,sy-h*r.uniform(.001,.042)),ink,r.randrange(1,4))
for flip,extent in [(False,610),(True,388)]:
    for i in range(extent):
        x=W-1-i if flip else i
        y=417-125*((1-i/extent)**1.5)+r.gauss(0,3)
        d.line((x,y,x,420+r.gauss(0,3)),fill="#374c49")
        if not r.randrange(10):
            pine(x,y+6,(1-i/extent)*r.uniform(39,156)+15,"#374c49")
for x,h in [(72,261),(155,179),(223,215),(308,118),(1710,215),(1650,136)]:
    pine(x,378,h,"#2b413f")
for x,y,w in [(770,113,20),(847,82,26),(895,133,14),(704,83,12)]:
    d.line((x-w,y-w*.5,x,y,x+w*.8,y-w*.72),fill="#4f5654",width=4)
# Break the wash at paper edges, leaving the open centre for writing.
a=np.asarray(canvas.filter(ImageFilter.GaussianBlur(.55))).astype(float)
x=np.clip(np.sin(np.linspace(0,np.pi,W))*5,0,1)
y=np.clip((H-np.arange(H))/90,0,1)
wash=x[None,:]*y[:,None]*(1+rng.normal(0,.12,(H,W)))
a=255-(255-a)*wash[:,:,None]
Image.fromarray(a.clip(0,255).astype('uint8')).resize((1350,368),Image.Resampling.LANCZOS).save(ROOT/'src/assets/ink-landscape.webp',quality=92)
