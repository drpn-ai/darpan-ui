"""DAR-UI-182. The Sankranti kite play's 32 s timeline, as approved on the design canvas (Aditi 2026-12-08, "much better").

Every joint is a keyframe track on one timeline; the strings and the cut kite are sampled from the same tracks, so they
stay attached to hands. Writes src/lib/villageKitePlayData.ts:

    python3 scripts/village-kite-play.py src/lib/villageKitePlayData.ts
"""
import hashlib
import math
import sys

T=32.0
EASE=(0.42,0,0.58,1)
LIN=(0,0,1,1)
def bez(p1x,p1y,p2x,p2y,x):
    lo,hi=0.0,1.0
    for _ in range(40):
        t=(lo+hi)/2; bx=3*(1-t)**2*t*p1x+3*(1-t)*t*t*p2x+t**3
        if bx<x: lo=t
        else: hi=t
    t=(lo+hi)/2
    return 3*(1-t)**2*t*p1y+3*(1-t)*t*t*p2y+t**3
class Track:
    def __init__(s,v0): s.k=[(0.0,v0,EASE)]
    def at(s,t,v,e=EASE):
        s.k=[x for x in s.k if abs(x[0]-t)>1e-6]; s.k.append((t,v,e)); s.k.sort(key=lambda x:x[0]); return s
    def val(s,t):
        k=s.k
        if t<=k[0][0]: return k[0][1]
        for (t0,v0,_),(t1,v1,e) in zip(k,k[1:]):
            if t0<=t<=t1:
                u=0 if t1==t0 else (t-t0)/(t1-t0); f=bez(*e,u); return v0+(v1-v0)*f
        return k[-1][1]
    def close(s):
        if s.k[-1][0]<T: s.at(T,s.k[0][1])
        return s


FIELDS=['x','jy','lean','head','legF','legB','armF','armB','tail']
class Kid:
    def __init__(s,x,dir,sc,hat,scarf,**pose):
        base=dict(x=x,jy=0,lean=0,head=0,legF=-5,legB=5,armF=10,armB=-10,tail=-70); base.update(pose)
        s.t={f:Track(base[f]) for f in FIELDS}; s.dir,s.sc,s.hat,s.scarf=dir,sc,hat,scarf; s.mouth=[(0.0,'s')]; s.spool=False
    def pose(s,t,e=EASE,**p):
        for f,v in p.items(): s.t[f].at(t,v,e)
    def run(s,t0,t1,x1,hs=.17,arms=('armF','armB'),head=None):
        x0=s.t['x'].val(t0); ramp=.45; v=(x1-x0)/((t1-t0)-ramp)
        s.t['x'].at(t0,x0); s.t['x'].at(t0+ramp,x0+v*ramp/2,(0.42,0,1,1)); s.t['x'].at(t1-ramp,x1-v*ramp/2,LIN); s.t['x'].at(t1,x1,(0,0,0.58,1))
        s.pose(t0+.12,lean=10,tail=0)
        if head is not None: s.pose(t0+.3,head=head)
        t=t0; ph=1; legs=s.t['legF'],s.t['legB']
        while t+hs<=t1-.1:
            a=28*ph
            s.t['legF'].at(t+hs/2,-a); s.t['legB'].at(t+hs/2,a); s.t['jy'].at(t+hs/2,0)
            s.t['jy'].at(t+hs,-2.6)
            if 'armF' in arms: s.t['armF'].at(t+hs/2,a*.9)
            if 'armB' in arms: s.t['armB'].at(t+hs/2,-a*.9)
            ph=-ph; t+=hs
        s.pose(t1,legF=-5,legB=5,jy=0,lean=0,tail=-70)
    def hand(s,t,which='F'):
        g=lambda f:s.t[f].val(t)
        a=math.radians(g('armF' if which=='F' else 'armB')); sx=4 if which=='F' else -3
        px,py=sx-12*math.sin(a),-34+12*math.cos(a)
        L=math.radians(g('lean')); qx=px*math.cos(L)-(py+18)*math.sin(L); qy=px*math.sin(L)+(py+18)*math.cos(L)-18
        return g('x')+s.dir*s.sc*qx, G+g('jy')+s.sc*qy
G=362.5

STILL = 1.0  # the reduced-motion frame: the kite up, both kids standing
STEP = .08
N = int(T / STEP)
TIMES = [i * STEP for i in range(N + 1)]

F = Kid(150, -1, 1.2, 'rose', 'gold', lean=-4, head=-16, armF=-150, armB=-62, legF=-8, legB=8)
S = Kid(222, -1, 1.08, 'teal', 'rose', head=-10, armF=-72, armB=-84, legF=-4, legB=6); S.spool = True
K = Kid(-60, 1, 1.0, 'gold', 'blue')
FKx, FKy = Track(70), Track(86)
def tug(t, hard=False):
    d = 34 if hard else 26
    F.pose(t, armF=-150, lean=-4); F.pose(t + .16, armF=-150 + d, lean=-11 if hard else -8, e=(0.3, 0, 0.7, 1)); F.pose(t + .62, armF=-150, lean=-4)
    y = FKy.val(t); FKy.at(t + .2, y); FKy.at(t + .5, y - (16 if hard else 11)); FKy.at(t + 1.2, y)
for t in (0.8, 2.3, 3.6): tug(t)
FKx.at(5.2, 70); FKy.at(5.2, 86); FKx.at(6.4, 104); FKy.at(6.4, 112); FKx.at(7.4, 88); FKy.at(7.4, 98)
tug(7.0, True); tug(8.0, True)
FKx.at(8.7, 96); FKy.at(8.7, 90); FKx.at(10.4, 70); FKy.at(10.4, 86)
for t in (13.2, 15.8, 18.4, 24.2, 27.4, 30.2): tug(t)
RKx, RKy, RKr = Track(330), Track(140), Track(0)
RKx.at(3.0, 330); RKy.at(3.0, 140); RKx.at(5.5, 186); RKy.at(5.5, 152)
RKx.at(6.5, 96); RKy.at(6.5, 150); RKx.at(7.6, 84); RKy.at(7.6, 138); RKx.at(8.6, 92); RKy.at(8.6, 146)
RKr.at(8.6, 0); RKr.at(9.0, 42); RKr.at(9.5, -18); RKr.at(10.0, 30)
RKx.at(10.2, 236); RKy.at(10.2, 182)
RKx.at(16.8, 1104); RKy.at(16.8, 104, LIN); RKx.at(18.2, 1172); RKy.at(18.2, 168); RKr.at(18.2, -26)
RKx.at(19.4, 1140); RKy.at(19.4, 214); RKr.at(19.4, 24); RKx.at(20.4, 1166); RKy.at(20.4, 252); RKr.at(20.4, -12)
for k, arms in ((F, dict(armB=140)), (S, dict(armF=-150, armB=135))):
    k.pose(8.7, jy=0, **{a: k.t[a].val(8.6) for a in arms}); k.pose(9.0, jy=-13, lean=0, **arms); k.pose(9.35, jy=0)
    k.pose(9.7, jy=-11); k.pose(10.05, jy=0)
    k.mouth += [(8.7, 'o'), (10.6, 's')]
F.pose(10.6, armB=-62, lean=-4); S.pose(10.6, armF=-72, armB=-84)
S.pose(11.0, armB=120, head=4); S.pose(12.6, armB=120, head=4); S.pose(13.2, armB=-84, head=-10)
K.mouth += [(0.01, 's')]
K.run(10.2, 19.6, 1146, head=-8)
K.pose(19.6, head=-8, armF=10, armB=-10); K.pose(20.0, head=-24, armF=-120, armB=-100, x=1152, legF=-14, legB=10)
K.pose(20.35, x=1158, legF=8, legB=-6); K.pose(20.6, jy=2, lean=8, armF=-128, armB=-112, legF=-5, legB=5)
K.pose(21.0, jy=-26, lean=-6, armF=-150, armB=-135, legF=-18, legB=22, e=(0.2, 0.6, 0.4, 1)); K.mouth += [(21.0, 'o')]
K.pose(21.4, jy=0, legF=-5, legB=5, armB=135, e=(0.6, 0, 0.8, 0.4)); K.pose(21.8, jy=-8); K.pose(22.15, jy=0); K.pose(22.5, jy=-8); K.pose(22.85, jy=0, head=-6)
K.mouth += [(23.4, 's')]
K.pose(23.0, armF=-150, armB=-10)
K.run(23.1, 26.6, 1470, arms=('armB',))
held = lambda t: (lambda h: (h[0] + 4, h[1] - 17))(K.hand(t, 'F'))
def rk(t):
    if 20.9 <= t <= 31.9:
        if t < 21.0:
            u = (t - 20.9) / .1; a = (RKx.val(20.9), RKy.val(20.9)); b = held(21.0); return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0)
        return (*held(t), 0)
    if t > 31.9: return (330, 140, 0)
    return (RKx.val(t), RKy.val(t), RKr.val(t))

r1 = lambda v: round(v, 1) + 0.0
def nums(xs): return '[' + ','.join(f'{r1(x):g}' for x in xs) + ']'
def track(tr):
    tr.close(); k = tr.k
    return ('{ values: ' + nums([v for _, v, _ in k]) + ', keyTimes: [' + ','.join(f'{round(t / T, 5):g}' for t, _, _ in k) + ']'
            + ', keySplines: [' + ','.join("'" + ' '.join(f'{c:g}' for c in e) + "'" for _, _, e in k[1:]) + ']'
            + f', still: {r1(tr.val(STILL)):g} }}')
def mouth(kid):
    m = kid.mouth + [(T, kid.mouth[0][1])]
    return '{ open: [' + ','.join('1' if st == 'o' else '0' for _, st in m) + '], keyTimes: [' + ','.join(f'{round(t / T, 5):g}' for t, _ in m) + '] }'
def kid(k):
    joints = ', '.join(f'{f}: {track(k.t[f])}' for f in ('lean', 'head', 'legF', 'legB', 'armF', 'armB', 'tail'))
    return (f"  {{ dir: {k.dir}, scale: {k.sc}, hat: '{k.hat}', scarf: '{k.scarf}', spool: {'true' if k.spool else 'false'},\n"
            f"    x: {nums(k.t['x'].val(t) for t in TIMES)},\n    jy: {nums(k.t['jy'].val(t) for t in TIMES)},\n"
            f"    mouth: {mouth(k)},\n    joints: {{ {joints} }} }}")
def hand(k, which):  # offset from the kid's own x, so a stretched x never parts a hand from its arm
    return '{ dx: ' + nums(k.hand(t, which)[0] - k.t['x'].val(t) for t in TIMES) + ', y: ' + nums(k.hand(t, which)[1] for t in TIMES) + ' }'

out = f'''/* DAR-UI-182. Generated by scripts/village-kite-play.py from the timeline Aditi approved on the design canvas.
   Do not edit by hand: change the beats there and re-run it (villageKitePlayData.spec.ts checks this stamp).
   generator sha256: {hashlib.sha256(open(__file__, 'rb').read()).hexdigest()} */
export const KITE_PLAY_DATA = {{
  step: {STEP},
  samples: {N + 1},
  kids: [
{kid(F)},
{kid(S)},
{kid(K)},
  ],
  hands: {{ flyerString: {hand(F, 'F')}, flyerManja: {hand(F, 'B')}, spoolManja: {hand(S, 'F')} }},
  flyerKite: {{ x: {nums(FKx.val(t) for t in TIMES)}, y: {nums(FKy.val(t) for t in TIMES)} }},
  rivalKite: {{ x: {nums(rk(t)[0] for t in TIMES)}, y: {nums(rk(t)[1] for t in TIMES)}, r: {nums(rk(t)[2] for t in TIMES)} }},
  stillIndex: {round(STILL / STEP)},
}} as const
'''
open(sys.argv[1], 'w').write(out)
print(len(out))
