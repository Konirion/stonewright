exec(open('sim2.py').read().split("out={}")[0])
base['Magic']=12
T0=sum(hours(100,b) for k,b in base.items() if k!='Magic')
T1=sum(hours(100,b) for b in base.values())
print('nine',round(T0),'ten',round(T1),'magic100',round(hours(100,12),1),'magic30',round(hours(30,12),1))
print('asc',[(k,round(T1/(1+0.1*k))) for k in (1,5,10,20)])
# Sanctum prereqs: Crafting 30 (for cut sapphire), Smithing 30, Mining 30, Construction 20
need={'Crafting':30,'Smithing':30,'Mining':30,'Woodcutting':20,'Cooking':10,'Construction':20}
print('Sanctum+TY upper bound h',round(sum(hours(v,base[k]) for k,v in need.items()),1))
# training yard timeline before: 46.6 incl bunkhouse; recompute full set needs
full={'Cooking':20,'Construction':20,'Smithing':30,'Mining':30,'Woodcutting':20,'Farming':10,'Crafting':30}
print('all nine+Sanctum upper bound',round(sum(hours(v,base[k]) for k,v in full.items()),1))
# enchant model
import math
def ench(E): return 0.5*(1-0.99**E)
for E in (50,100,200,300,500): print('E',E,round(ench(E),3))
# items to reach E at tier1 (20 items/action, 1 E)
print('tier1 items for E=100',100*20)
# cum upgrade bars
for N in (10,20): print('upgrade bars to +',N, sum(math.ceil(2*1.2**n) for n in range(N)))
# final multipliers
print('max mult',1+1.0+0.0025*98+0.5)
