import math, json
G=1.075; A=50
def cost(L): return A*L*G**(L-1)
RUNG_LVL=[1,10,20,30,40,50,60,70,80,90]
def xp_action(t): return cost(RUNG_LVL[t-1])/80.0
def rung(L):
    t=1
    for i,l in enumerate(RUNG_LVL):
        if L>=l: t=i+1
    return t
def action_time(base,t): return base*1.2**(t-1)
def eff(cap,t,g=1.55,base=6.0):
    fill=cap*action_time(base,t); trip=20*g**(t-1); return fill/(fill+trip)
# hours to reach level target from 1, single job, gathering skill (base time), efficiency e
def hours_to(level,base=6.0,e=0.85):
    s=0.0
    for L in range(1,level):
        t=rung(L); n=cost(L)/xp_action(t); s+=n*action_time(base,t)
    return s/e/3600
out={}
# 1. level times
out['hours_to']={str(l):round(hours_to(l),1) for l in [10,20,30,40,50,60,70,80,90,100]}
out['actions_per_level']={str(L):round(cost(L)/xp_action(rung(L))) for L in [1,9,10,19,20,50,90,99]}
out['total_xp_100']=round(sum(cost(L) for L in range(1,100)))
# 2. hauling efficiency by area and pack
caps=[('Satchel',20),('Backpack',40),('Pack frame',80),('Handcart',150),('Ox cart',500),('Wagon',1500),('Caravan',4000)]
for g in (1.4,1.55):
    tab={}
    for t in (1,3,5,7,10):
        tab[t]={n:round(eff(c,t,g),2) for n,c in caps}
    out['eff_g%s'%g]=tab
# best pack per tier with eff >=0.8
def firstpack(t,g=1.55):
    for n,c in caps:
        if eff(c,t,g)>=0.8: return n
    return 'none'
out['first_pack_80']={t:firstpack(t) for t in range(1,11)}
# 3. storage vs offline (per raw pool, item/hr with 0.85 eff, yield bonus 0 )
rows=[]
for t in (1,3,5,7,10):
    rate=3600/action_time(6.0,t)*0.85
    fill0=200/rate
    need=4*rate
    n=max(0,math.ceil(math.log(need/200)/math.log(1.09))) if need>200 else 0
    rows.append(dict(tier=t,rate=round(rate),base_fill_h=round(fill0,2),n_for_4h=n,cap_at_n=round(200*1.09**n)))
out['storage']=rows
# 4. yield bonus
out['yield_bonus_100']=0.0025*100
# 5. ore per bar
out['bars_per_ore']=[round(1.0 if t<=2 else 0.8**(t-2),2) for t in range(1,11)]
out['ore_per_bar']=[round(1.0 if t<=2 else 1.25**(t-2),2) for t in range(1,11)]
# 6. farming
fm={}
for plots in (1,2,4,8,12):
    fm[plots]={c:round(plots*12/c,1) for c in (1,2,3,4)}
out['farm_yield_each']=fm
out['grow_h']={t:round(2*1.25**(t-1),1) for t in range(1,11)}
# 7. ascension
asc=[]
T0=out['hours_to']['100']
for k in (0,1,2,5,10,20):
    b=0.01*10*k  # 10 ages cleared per run
    asc.append(dict(asc=k,bonus=round(b,2),run_hours=round(T0/(1+b),1)))
out['ascension']=asc
# 8. hireling workshop
w=[]
for n in (0,10,20,40):
    w.append(dict(level=n,rate_bonus_per_track=round(0.005*n,3), cost=round(400*1.15**n)))
out['workshop']=w
print(json.dumps(out,indent=1))
