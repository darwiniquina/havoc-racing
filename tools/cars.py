"""Bake the original twelve car shells. Coordinates here match Three, Y up, nose toward -Z."""
import math, bpy, pathlib
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
materials = ['Paint','Ink','Glass','Trim','Lamp','Tail','Chrome','Stripe','Marker','Black']
mats=[bpy.data.materials.new(name) for name in materials]
def face(points,m='Paint'):
    k=len(vertices)
    vertices.extend((x,-z,y) for x,y,z in points)
    faces.append(tuple(range(k,len(vertices))))
    ids.append(materials.index(m))
def box(x,y,z,w,h,d,m='Ink',angle=0,bank=0):
    def p(a,b,c):
        u,v,t=a*w*.5,b*h*.5,c*d*.5
        v,t=v*cos(angle)-t*sin(angle),v*sin(angle)+t*cos(angle)
        return (x+u*cos(bank)-v*sin(bank),y+v*cos(bank)+u*sin(bank),z+t)
    for sign in [-1,1]:
        for axis in range(3):
            pts=[]
            for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                v=[a,b,sign]
                pts.append(p(*(v[axis:]+v[:axis])))
            face(pts[::sign],m)
def pipe(x,y,z,r):
    for k in range(16):
        a=k*pi/8;b=a+pi/8
        pt=lambda a,i,d:(x+cos(a)*r*i,y+sin(a)*r*i,z+d)
        face([pt(a,1,-.21),pt(b,1,-.21),pt(b,1,0),pt(a,1,0)],'Chrome')
        face([pt(a,1,0),pt(b,1,0),pt(b,.76,0),pt(a,.76,0)],'Trim')
        face([pt(a,.76,0),pt(b,.76,0),(x,y,z)],'Black')
def span(a,b,m='Paint'):
    for i in range(len(a)-1):
        face([a[i],a[i+1],b[i+1],b[i]],m)
# nose height, roof, windshield start, roof start/end, rear glass end, wing, stripe style, cabin style
shapes=[
 (.87,1.46,-.93,-.24,.68,1.47,1,0,'coupe'),
 (.84,1.61,-1.12,-.46,1.14,1.73,2,1,'hatch'),
 (1.09,1.83,-.91,-.48,.52,.66,0,2,'truck'),
 (.79,1.42,-1.01,-.31,.51,1.2,3,1,'coupe'),
 (.72,1.35,-1.32,-.45,.36,1.53,1,2,'gt'),
 (.93,1.5,-.74,-.18,.81,1.54,0,0,'coupe'),
 (.79,1.57,-1.2,-.42,1.03,1.66,2,2,'hatch'),
 (1.13,1.9,-1.07,-.61,1.41,1.82,0,1,'suv'),
 (.62,1.29,-1.36,-.43,.39,1.36,3,1,'gt'),
 (.66,1.32,-1.31,-.58,.15,1.1,2,2,'gt'),
 (1.02,1.72,-.96,-.46,.61,.76,1,0,'truck'),
 (.59,1.26,-1.42,-.48,.28,1.24,3,0,'gt')]

def seq(n,a=0,b=1):
    return [a+(b-a)*i/n for i in range(n+1)]
def blend(a,b,t):
    return a+(b-a)*t
def cap(t):
    return min(max(t,0),1)
def interp(points,t):
    for (a,b),(c,d) in zip(points,points[1:]):
        if t<c:
            return blend(b,d,cap((t-a)/(c-a)))
    return points[-1][1]
def patch(us,vs,f,mat='Paint'):
    start=len(vertices)
    n=len(vs)
    for i,u in enumerate(us):
        for j,v in enumerate(vs):
            x,y,z=f(u,v)
            k=len(vertices)
            vertices.append((x,-z,y))
            if i and j:
                faces.append((k-n-1,k-n,k,k-1))
                ids.append(materials.index(mat))
def ellipsoid(x,y,z,w,h,d,m):
    patch(seq(12,0,2*pi),seq(6,-pi*.5,pi*.5),lambda a,b:(x+w*cos(a)*cos(b),y+h*sin(b),z+d*sin(a)*cos(b)),m)
def ribbon(a,b,c,d,m):
    face([a,b,c,d],m)
def line(a,b,w,m):
    dx,dy,dz=w
    shift=lambda v:(v[0]+dx,v[1]+dy,v[2]+dz)
    face([a,b,shift(b),shift(a)],m)
for model,(nose,roof,wind,r1,r2,rear,wing,stripe,kind) in enumerate(shapes):
    vertices=[];faces=[];ids=[]
    truck=kind in ('truck','suv')
    fast=kind=='gt'
    rally=kind in ('hatch','suv')
    classic=kind=='coupe'
    belt=1.144 if truck else .928 if fast else .969
    roof-=.032
    nose=max(.621,nose-.09)
    wind-=.107
    deck=belt+.044
    rw=.77 if truck else .681 if not fast else .645
    r2+=.057
    wheel=1.43
    front=-2.428;back=2.345
    radius=.461
    hub=.402
    def halfwidth(z):
        return 1.02+.066*math.exp(-((abs(z)-wheel)/.487)**2)-.081*cap((abs(z)-1.91)/.52)**1.66
    # End panels curve around the corners to meet the side stampings.
    def bend(z,x):
        amount=cap((abs(z)-1.912)/.47)
        return z-math.copysign(amount**2*.162*(abs(x)/.96)**3,z)
    def center(z):
        return nose+(belt-nose)*math.sin(cap((z-front)/(wind-front))*pi/2)+.035*cap(z/1.87)
    def shoulder(z):
        return max(center(z)-.026+.035*math.sin(cap((z-front)/4.5)*pi),.927-.56*(abs(abs(z)-wheel))**2)
    def top(z,u):
        c=center(z)
        a=shoulder(z)
        crown=(.028 if classic else .016)*math.sin(cap((z-front)/(wind-front))*pi)
        if u<.55:return c+crown*(1-(u/.56)**4)
        return interp([(.55,c),(.61,c-.016),(.66,c-.019),(.72,blend(c,a,.37)),(.81,blend(c,a,.86)+.021),(.868,a+.033),(.915,a+.021),(.965,a-.009),(1,a-.081)],u)
    def capPoint(z,u,s=1,up=0):
        x=halfwidth(z)*u*s
        return (x,top(z,u)+up,bend(z,x))
    def arch(z):
        n=abs(abs(z)-wheel)
        return hub+math.sqrt(max(0,radius*radius-n*n)) if n<radius+.0001 else .185
    def sidePoint(z,t,s,offset=0):
        wy=shoulder(z)-.081
        y=blend(wy,arch(z),t)
        f=cap((wy-y)/.64)
        x=s*(halfwidth(z)+offset+interp([(0,0),(.095,.005),(.14,-.005),(.21,-.011),(.48,-.031),(.75,-.024),(1,-.06)],f))
        return (x,y,bend(z,x))
    zs=[front,-2.35,-2.27,-2.2,-2.13,-2.045,-1.97,-.91,-.81,-.7,-.55,-.28,0,.32,.54,.68,.81,.92,1.97,2.04,2.15,2.24,back]
    for axle in [-wheel,wheel]:
        zs+= [axle-radius-.005,axle+radius+.005]
        zs+=[axle-radius*cos(a*pi/22) for a in range(23)]
    zs=sorted(set(zs))
    for s in [-1,1]:
        patch(zs,[0,.28,.48,.55,.61,.66,.72,.81,.868,.915,.965,1],lambda z,u:capPoint(z,u,s))
        patch(zs,[0,.07,.15,.24,.47,.62,.78,1],lambda z,t:sidePoint(z,t,s))
        patch(zs,[0,1],lambda z,f:(sidePoint(z,1,s)[0]-s*.185*f,arch(z),sidePoint(z,1,s)[2]),'Black')
        # Rolled fender lips and dark inner wheel wells.
        for axle in [-wheel,wheel]:
            def lip(a,r):
                z=axle-r*cos(a)
                return (s*(halfwidth(z)-.008+.015*math.sin(a)),hub+sin(a)*r,z)
            patch(seq(24,0,pi),[radius-.008,radius+.019],lip,'Ink' if truck else 'Paint')
            patch(seq(24,0,pi),[radius+.016,radius+.027],lip,'Trim' if truck else 'Paint')
            box(s*.79,.458,axle,.185,.745,.923,'Black')
        box(.938*s,.178,0,.185,.091,1.962,'Ink')
        box(1.023*s,.211,0,.032,.034,1.936,'Paint')
        # Sill and intake details. Vertical door cuts follow the actual sheet metal.
        for z in [-.79,.66 if not truck else .54]:
            patch([z,z+.012],seq(12),lambda a,t:sidePoint(a,t,s,.004),'Black')
        patch(seq(10,-.81,.81),[.785,.813],lambda z,t:sidePoint(z,t,s,.006),'Stripe')
        patch(seq(10,-.81,.81),[.825,.99],lambda z,t:sidePoint(z,t,s,.006),'Ink')
        patch([.28,.46,.73,.85],[0,1],lambda z,t:sidePoint(z,blend(.775,.80-(z-.28)*.79,t),s,.011),'Stripe')
        patch([.52,.68,.79],[0,1],lambda z,t:sidePoint(z,blend(.717,.70-(z-.52)*.88,t),s,.014),'Black')
        x,y,z=sidePoint(.461,.18,s)
        ellipsoid(x+.01*s,y,z,.016,.023,.111,'Ink')
        box(x+.019*s,y+.004,z,.019,.021,.148,'Trim')
        # Clear-coat graphics over the hood and trunk.
        for a,b in [[front,wind-.035],[rear+.033,back]]:
            if a>=b or (kind=='truck' and a>0):continue
            strips=[(.025,.207),(.225,.244)] if stripe==0 else [(.413,.49),(.5,.522)] if stripe==1 else [(0,.054)]
            for l,r in strips:
                patch(seq(16,a,b),[l,r],lambda z,u:capPoint(z,u,s,.005),'Stripe')
        if not truck:
            for j in range(4):
                z=front+.44+j*.091
                patch([z,z+.034],[.34,.49],lambda k,u:capPoint(k,u,s,.009),'Black')
                patch([z+.016,z+.038],[.34,.49],lambda k,u:capPoint(k,u,s,.014),'Trim')
    # Wrapped front and rear glass. Roof rails and pillars share the glazing boundary.
    def pane(u,t,tail):
        base=rear if tail else wind
        upper=r2 if tail else r1
        k=1 if tail else -1
        x=u*blend(.897,rw,t)
        z=blend(base,upper,t)+k*(1-u*u)*blend(.153,.064,t)
        y=blend((deck if tail else belt)-.001*(1-u*u),roof-.037*u*u,t)+math.sin(t*pi)*.014
        return x,y,z
    for tail in [False,True]:
        patch(seq(20,-1,1),seq(8),lambda u,t:pane(u,t,tail),'Glass')
        for ta,tb in [(0,.069),(.958,1.0)]:
            def rubber(u,t):
                x,y,z=pane(u,t,tail)
                return x,y+.003,z+(.003 if tail else -.003)
            patch(seq(20,-1,1),[ta,tb],rubber,'Black')
        for s in [-1,1]:
            def pillar(t,j):
                x,y,z=pane(s,t,tail)
                return (x+s*.023*j,y-.02*j+.008,z+j*(.091 if not tail else -.122))
            patch(seq(8),[0,.28,.7,1],pillar)
    def rooftop(u,f):
        return (rw*u,roof-.036*u*u+.015*sin(f*pi),blend(r1-.064*(1-u*u),r2+.064*(1-u*u),f))
    patch(seq(14,-1,1),seq(9),rooftop)
    for s in [-1,1]:
        def sideglass(f,t,extra=0):
            a=pane(s,t,False);b=pane(s,t,True)
            return (a[0]+s*(.029+.025*sin(pi*t)+.022*sin(pi*f)+extra),blend(a[1],b[1],f)-.02,blend(a[2],b[2],f))
        patch(seq(13),seq(7),sideglass,'Glass')
        for start,end,mat in [(0,.051,'Paint'),(.60,.647,'Ink'),(.89,1,'Paint')]:
            patch([start,end],seq(8),lambda f,t:sideglass(f,t,.005),mat)
        for ta,tb,mat in [(0,.067,'Ink'),(.925,.964,'Ink'),(.964,1,'Paint')]:
            patch(seq(13),[ta,tb],lambda f,t:sideglass(f,t,.008),mat)
        patch(seq(13),[0,1],lambda f,t:sideglass(f,1,.013) if t else rooftop(s,f))
        patch(seq(16),[0,1],lambda f,t:sideglass(f,0,.015) if t else capPoint(blend(wind,rear,f),.977,s))
        patch(seq(9),[0,1],lambda t,j:sideglass(1,t,.019) if j else pane(s,t,True))
        # Body-coloured mirrors and a compact turn repeater.
        box(s*.963,belt+.081,wind+.25,.204,.045,.074,'Ink',0,s*.32)
        ellipsoid(1.102*s,belt+.133,wind+.26,.138,.069,.12,'Paint')
        ellipsoid(1.106*s,belt+.129,wind+.312,.128,.063,.081,'Ink')
        ellipsoid(1.108*s,belt+.137,wind+.361,.106,.049,.038,'Glass')
        box(1.131*s,belt+.126,wind+.149,.137,.012,.02,'Marker')
    if truck or rally:
        for s in [-1,1]:
            box(.611*s,roof+.028,(r1+r2)/2,.042,.057,r2-r1,'Ink')
    if kind=='truck':
        box(0,deck+.006,.5*(rear+2.18),1.74,.029,2.18-rear,'Black')
        for j in range(-5,6):
            box(j*.147,deck+.024,.5*(rear+2.18),.04,.024,2.18-rear,'Trim')
    elif fast:
        for j in range(6):
            box(0,deck+.028,rear+.175+j*.126,1.19,.046,.089,'Ink',-.11)
    for s in [-1,1]:
        # Curved bumper surfaces, then skins conforming to the bumper contour.
        for z in [front,back]:
            def bumper(u,t):
                x=halfwidth(z)*s*(1-.061*cap((.42-t)*2))*u
                return (x,blend(.185,top(z,u),t),bend(z,x))
            patch([0,.4,.72,.85,.91,.966,1],[0,.25,.61,.84,1],bumper)
        def nosePt(x,y,bias=.014):
            return (x*s,y,bend(front,x)-bias)
        def rearPt(x,y,bias=.014):
            return (x*s,y,bend(back,x)+bias)
        def skin(f,xs,low,high,mat,offset=.014):
            patch(xs,[0,1],lambda x,j:f(x,blend(low(x),high(x),j),offset),mat)
        # Upper grille. Elliptical corner lights and swept daytime running lights.
        low=nose-.221
        skin(nosePt,seq(11,0,.553),lambda x:low+.04*(x/.553)**8,lambda x:nose-.046-x*.041,'Black')
        for j in range(4):
            skin(nosePt,seq(8,0,.48),lambda x:low+.019+j*.037,lambda x:low+.026+j*.037,'Trim',.019)
        skin(nosePt,seq(10,.51,.899),lambda x:low+.013+(x-.51)*.14,lambda x:nose-.075+(x-.51)*.08,'Ink',.023)
        skin(nosePt,seq(9,.526,.888),lambda x:nose-.119+.08*(x-.51),lambda x:nose-.093+.08*(x-.51),'Lamp',.032)
        for k in range(3):
            x=.583+k*.084
            z=nosePt(x,0,.041)[2]
            ellipsoid(x*s,nose-.153+.08*(x-.51),z,.03,.024,.012,'Lamp')
        line(nosePt(.53,nose-.106,.033),nosePt(.61,low+.039,.034),(.022*s,0,0),'Lamp')
        line(nosePt(.884,nose-.09,.035),nosePt(.86,low+.09,.035),(.017*s,0,0),'Marker')
        # Lower cooling ducts and front splitter.
        skin(nosePt,seq(9,0,.58),lambda x:.214,lambda x:max(.32,low-.048) - .065*(x/.58)**5,'Black',.022)
        for j in range(3):
            y=.227+j*.044
            skin(nosePt,seq(7,0,.508),lambda x:y,lambda x:y+.008,'Ink',.028)
        skin(nosePt,seq(6,.635,.865),lambda x:.219+.089*(x-.635),lambda x:low+.03+(x-.635)*.167,'Ink',.027)
        for j in range(3):
            x=.66+j*.059
            line(nosePt(x,.23,.033),nosePt(x+.073,low+.028,.033),(.019*s,0,0),'Trim')
        skin(nosePt,seq(10,0,.93),lambda x:.123,lambda x:.185+.07*(x/.93)**6,'Ink',.045)
        patch(seq(10,0,.934),[0,1],lambda x,t:nosePt(x,.184+.07*(x/.93)**6,blend(.049,-.18,t)),'Trim')
        patch(seq(10,0,.934),[0,1],lambda x,t:nosePt(x,nose-.022,-.004+t*.027),'Paint')
        # Flush tail lamp cluster, rear diffuser, brake vents and dual exhaust tips.
        tail=deck-.146
        skin(rearPt,seq(15,0,.908),lambda x:tail-.122+.055*(x/.91)**4,lambda x:tail+.067-.027*(x/.91)**4,'Ink',.02)
        skin(rearPt,seq(12,0,.884),lambda x:tail+.017-.024*(x/.89)**4,lambda x:tail+.041-.024*(x/.89)**4,'Tail',.033)
        if model%3==0:
            for j in range(3):
                x=.491+j*.127
                line(rearPt(x,tail-.087,.054),rearPt(x+.051,tail+.022,.054),(.055*s,0,0),'Tail')
        else:
            skin(rearPt,seq(12,.39,.873),lambda x:tail-.067+.011*(x-.4),lambda x:tail-.044+.027*(x-.4),'Tail',.034)
            line(rearPt(.826,tail-.05,.04),rearPt(.865,tail+.016,.04),(.018*s,0,0),'Tail')
        skin(rearPt,seq(12,0,.912),lambda x:.172,lambda x:.415+.128*(x/.912)**4,'Ink',.033)
        skin(rearPt,seq(6,.586,.83),lambda x:.471+.053*(x-.6),lambda x:.489+.053*(x-.6),'Tail',.049)
        for j in range(3):
            box(s*(.106+.148*j),.21,2.275,.022,.145,.38,'Black',-.127)
        for j in range(2 if not truck else 1):
            pipe(s*(.622+j*.153),.289,2.401-j*.027,.07)
    box(0,.19,0,1.732,.11,4.48,'Black')
    box(0,nose-.137,front-.03,.145,.051,.014,'Chrome',0,-.05)
    box(0,.558,back+.023,.505,.203,.048,'Ink')
    box(0,.563,back+.052,.433,.151,.023,'Black')
    if wing:
        h=roof-.017 if kind=='hatch' else deck+(.157 if wing==1 else .327)
        z=1.61 if kind=='hatch' else 2.057
        for s in [-1,1]:
            box(s*.618,h-.096,z,.044,.193 if wing==1 else .341,.133,'Ink',.375)
            box(s*.979,h+.01,z,.036,.121,.307,'Ink',-.102)
        for dy,mat in [(0,'Ink'),(.028,'Trim')]:
            patch(seq(20,-.993,.993),seq(4,-.145,.145),lambda a,b:(a,h+dy+.052*a*a+.1*b,z+b+.122*a*a),mat)
        box(0,h,z+.145,1.95,.037,.044,'Ink')
    else:
        box(0,deck+.034,2.14,1.827,.073,.19,'Ink')
    mesh=bpy.data.meshes.new('Shell'+str(model))
    mesh.from_pydata(vertices,[],faces)
    for m in mats:mesh.materials.append(m)
    for poly,i in zip(mesh.polygons,ids):
        poly.material_index=i
        poly.use_smooth=True
    mesh.update()
    ob=bpy.data.objects.new('Body'+str(model),mesh)
    bpy.context.collection.objects.link(ob)
path=pathlib.Path(__file__).resolve().parents[1]/'assets'/'cars.glb'
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_texcoords=False,export_cameras=False)
print(path,path.stat().st_size)
