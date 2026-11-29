"""Consistent, original vector icons. Normalized 100-unit square coordinates."""
import math


def draw_icon(p, name, cx, cy, size=90, color='#087F8C', bg='#FFFFFF'):
    scale=size/100
    def line(x1,y1,x2,y2,w=3.5):
        p.line(cx+x1*scale,cy+y1*scale,cx+x2*scale,cy+y2*scale,color,w*scale)
    def path(points,w=3.5):
        for a,b in zip(points,points[1:]):line(*a,*b,w)
    def circle(x,y,r,fill=bg,w=3.5):
        p.circle(cx+x*scale,cy+y*scale,r*scale,fill,color,w*scale)
    def rect(x,y,w,h,r=0,fill=bg):
        p.rect(cx+x*scale,cy+y*scale,w*scale,h*scale,fill,color,r*scale,3.5*scale)
    def polygon(points):
        p.polygon([(cx+x*scale,cy+y*scale) for x,y in points],bg,color,3.5*scale)

    if name=='chip':
        rect(-27,-27,54,54,5)
        for a in [-18,0,18]:
            line(-42,a,-27,a);line(27,a,42,a)
            line(a,-42,a,-27);line(a,27,a,42)
        rect(-10,-10,20,20,2)
    elif name=='send':
        line(-39,0,38,0,5)
        path([(15,-24),(39,0),(15,24)],5)
        circle(-36,-25,4,color,1)
        circle(-20,-25,4,color,1)
    elif name=='split':
        path([(-29,0),(-5,0),(-5,-26),(28,-26)])
        path([(-5,0),(-5,26),(28,26)])
        circle(-34,0,7);circle(32,-26,9);circle(32,26,9)
    elif name=='measure':
        rect(-35,-28,70,56,7)
        pts=[]
        for i in range(25):
            a=math.radians(200+140*i/24)
            pts.append((23*math.cos(a),10+23*math.sin(a)))
        path(pts,3)
        line(0,10,17,-11,4);circle(0,10,3,color,1)
        line(-20,38,20,38);line(0,28,0,38)
    elif name=='log':
        polygon([(-26,-35),(9,-35),(29,-15),(29,35),(-26,35)])
        path([(9,-35),(9,-15),(29,-15)],3)
        for y in [-2,11,24]:
            circle(-14,y,1.6,color,1);line(-5,y,17,y,3)
    elif name=='grid':
        rect(-33,-28,66,56,3)
        for x in [-11,11]:line(x,-28,x,28,2.8)
        for y in [-9,9]:line(-33,y,33,y,2.8)
        p.rect(cx+12*scale,cy-27*scale,20*scale,17*scale,color)
    elif name in ['shield','double_check']:
        polygon([(0,-39),(32,-26),(28,16),(0,39),(-28,16),(-32,-26)])
        if name=='shield':path([(-16,-1),(-4,12),(19,-14)],4)
        else:
            path([(-14,-14),(-5,-5),(12,-23)],3.5)
            path([(-11,10),(-2,19),(15,1)],3.5)
    elif name=='chains':
        for y in [-19,19]:
            line(-27,y,27,y)
            for x in [-28,0,28]:circle(x,y,7)
    elif name=='rebuild':
        path([(-30,-25),(-9,-25),(10,0),(29,0)])
        path([(-30,25),(-9,25),(10,0)])
        circle(-33,-25,7);circle(-33,25,7);rect(22,-14,23,28,4)
    elif name=='server':
        rect(-34,-43,68,86,7)
        path([(-16,-22),(16,-22),(16,10),(-16,10),(-16,-22)],2.5)
        for x,y in [(-16,-22),(16,-22),(-16,10),(16,10)]:circle(x,y,6)
        for x in [-17,0,17]:circle(x,29,2.3,color,1)
        line(-43,49,43,49,4)
    elif name=='qubit':
        circle(0,0,30, bg,3)
        line(-40,26,40,-26,2.5)
        circle(0,0,6,color,1)
    elif name=='key':
        circle(-19,-12,19)
        circle(-19,-12,4,color,1)
        line(-5,2,31,38,5)
        line(12,19,22,9,5);line(25,32,35,22,5)
    elif name=='check':
        path([(-28,0),(-8,22),(29,-24)],5)
    elif name=='abort':
        circle(0,0,32)
        line(-13,-13,13,13,4);line(-13,13,13,-13,4)
    else:
        raise ValueError(name)
