import math, json
G=1.075; A=150
def cost(L): return A*G**(L-1)          # p=0 curve
RL=[1,10,20,30,40,50,60,70,80,90]
def rung(L):
    t=1
    for i,l in enumerate(RL):
        if L>=l: t=i+1
    return t
def xpa(t): return cost(RL[t-1])/80.0
def at(base,t): return base*1.2**(t-1)
def hours(level,base,e=0.85):
    s=0
    for L in range(1,level):
        t=rung(L); s+=cost(L)/xpa(t)*at(base,t)
    return s/e/3600
base={'Mining':6,'Woodcutting':6,'Fishing':6,'Farming':6,'Smithing':12,'Cooking':10,'Herblore':12,'Crafting':15,'Construction':12}
out={}
out['total_xp_100']=round(sum(cost(L) for L in range(1,100)))
out['actions_per_level']={L:round(cost(L)/xpa(rung(L))) for L in (1,9,10,19,50,99)}
out['hours_to_by_skill']={sk:{l:round(hours(l,b),1) for l in (10,20,30,50,100)} for sk,b in base.items()}
out['sum_all_skills_to_100']=round(sum(hours(100,b) for b in base.values()))
# unlock timeline (sequential, upper bound: each skill trained once to the max level needed so far)
steps=[('Furnace & Anvil (Smithing)',{'Mining':1,'Woodcutting':1}),
('Plot (Farming)',{'Mining':10,'Smithing':10,'Woodcutting':5}),
('Dock (Fishing)',{'Smithing':10,'Woodcutting':10,'Farming':5}),
('Still (Herblore)',{'Farming':10,'Smithing':10}),
('Kitchen (Cooking)',{'Smithing':20,'Mining':20,'Woodcutting':10}),
('Bench (Crafting)',{'Smithing':20,'Woodcutting':20,'Mining':20,'Construction':10}),
('Training Yard (Combat)',{'Cooking':10,'Smithing':30,'Mining':30,'Woodcutting':20}),
('Bunkhouse (Hirelings)',{'Cooking':20,'Construction':20,'Smithing':20})]
need={}
tl=[]
for name,req in steps:
    for k,v in req.items(): need[k]=max(need.get(k,1),v)
    h=sum(hours(v,base[k]) for k,v in need.items())
    tl.append((name,round(h,1)))
out['unlock_timeline_upper_bound_h']=tl
# ascension: runs
T0=sum(hours(100,b) for b in base.values())
out['asc']=[(k,round(T0/(1+0.1*k))) for k in (0,1,2,5,10,20)]
print(json.dumps(out,indent=1))
