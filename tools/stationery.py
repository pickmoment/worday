"""Generate the oak desktop, paper fibres and pressed garden flowers used in the diary."""
from math import cos, sin, pi
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

assets = Path(__file__).resolve().parents[1] / 'src' / 'assets'
random = Random(12)
noise = np.random.default_rng(19)
rand = random.uniform
choose = random.choice


def clouds(shape, size):
    img = Image.fromarray(noise.normal(0, 1, shape).astype('float32'))
    return np.array(img.resize(size, Image.Resampling.BICUBIC))


def desk():
    h, w = 940, 1600
    size = w, h
    y, x = np.mgrid[:h, :w]
    t = y + 7 * clouds((7, 4), size) + .9 * clouds((30, 11), size) + x * .017
    rings = np.sin(t * .35 + 3 * np.sin(t / 84) + np.sin(x * .01 + y * .012))
    grain = clouds((h, 7), size)[t.astype(int) % h, x]
    grain += clouds((460, 35), size) * .65
    grain += clouds((50, 5), size) * .7
    grain += clouds((4, 4), size) * .76
    grain += clouds((h, w), size) * .45
    grain -= np.maximum(0, rings - .53) * 2
    col = np.array([213, 185, 151]) + grain[:, :, None] * [4.1, 5.5, 6.1]
    Image.fromarray(np.clip(col, 0, 255).astype('uint8')).save(assets/'oak.webp', quality=86)


def paper():
    size = 480,480
    grain = 143 + clouds(size,size)*24 + clouds((110,110),size)*15 + clouds((24,24),size)*9
    im = Image.fromarray(np.clip(grain,0,255).astype('uint8'))
    d = ImageDraw.Draw(im)
    for _ in range(780):
        x,y = rand(0,480),rand(0,480)
        d.line((x,y,x+rand(-5,5),y+rand(-5,5)),fill=choose([59,90,201]))
    im.save(assets/'fibres.webp',quality=77)


def pressed():
    im = Image.new('RGBA', (610,920))
    d = ImageDraw.Draw(im)
    def leaf(x,y,angle,length,width,colors):
        s,c = sin(angle),cos(angle)
        def point(a,b):
            return (x+length*c*a-width*s*b,y+length*s*a+width*c*b)
        for side in [-1,1]:
            pts = [point(i/30,side*(sin(pi*i/30)**.85)*rand(.89,1.09)) for i in range(31)]
            d.polygon(pts,choose(colors))
            for _ in range(36):
                a = rand(.05,.9)
                z = side*sin(pi*a)*rand(.08,.87)
                d.line([point(a,z),point(a+.07,z*.8)],choose(colors),1)
        d.line([point(0,0),point(.88,0)],choose(colors),1)

    def daisy(x,y,r):
        for i in range(24):
            a = pi*i/12+rand(-.11,.11)
            leaf(x,y,a,r*rand(.73,1.06),r*rand(.102,.163),
                 ['#f2e5ce','#fcf8ea','#fffcf0','#f3e9d3','#e8d9bd'])
        d.ellipse((x-.26*r,y-.26*r,x+.26*r,y+.26*r),fill='#99622c')
        for _ in range(int(3.1*r)):
            a,rad = rand(0,2*pi),r*.25*rand(0,1)**.5
            xx,yy = x+rad*cos(a),y+rad*sin(a)
            d.ellipse((xx,yy,xx+3,yy+3),choose(['#d58723','#f4b62e','#e6a11d','#f4c554','#ad6625']))

    for start,mid,end,flower in [
        ((136,889),(307,570),(142,287),60),
        ((159,875),(296,690),(505,323),0),
        ((135,861),(253,602),(343,116),99),
        ((142,851),(139,538),(81,457),0),
        ((157,839),(389,468),(462,420),57),
    ]:
        pts = []
        for i in range(101):
            t=i/100
            pts.append(tuple(start[k]*(1-t)**2+2*mid[k]*t*(1-t)+end[k]*t*t for k in (0,1)))
        d.line(pts,'#5f5e30',width=6)
        d.line(pts,'#a29855',width=2)
        side=1
        for i in range(28,85,random.randint(11,16)):
            side*=-1
            x,y = pts[i]
            colors = choose([['#586036','#79804c','#828553','#6d7742'],['#999151','#747440','#9c9e66']])
            leaf(x,y,rand(-1.5,-1.04)+side*rand(.37,1.07),rand(58,135),rand(7,18),colors)
        if flower:
            daisy(*end,flower)
        else:
            for _ in range(16):
                x,y = end[0]+rand(-56,56),end[1]+rand(-100,55)
                d.line([pts[83],(x,y)],'#938443',width=2)
                r=rand(5,16)
                d.ellipse((x-r,y-r,x+r,y+r),choose(['#b47927','#d79021','#dda630','#efbd3a']))
    px=np.array(im)
    px[:,:,:3]=np.clip(px[:,:,:3]+noise.normal(0,10,(*px.shape[:2],1)),0,255)
    Image.fromarray(px).resize((488,736),Image.Resampling.LANCZOS).save(assets/'pressed.webp',quality=90)


if __name__ == '__main__':
    desk()
    paper()
    pressed()
