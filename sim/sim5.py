import math
G=1.2
opb=lambda r:1.0 if r<=2 else 1.25**(r-2)
coal=lambda r:math.ceil(r/2)
mult=lambda r:2.0**(r-1)
SET=24
# scenario per metal rung: (mining level, tool n, workbench lvl, potion tier bonus %, hirelings, hireling rate, specialty lvl)
sc={6:(55,10,10,0.03,3,0.25,10),7:(65,15,15,0.04,4,0.28,15),9:(85,20,20,0.05,5,0.30,20)}
def run(r,asc=0,hire=True):
    ml,n,wb,pot,nh,hr,sp=sc[r]
    bars=SET*mult(r)
    ore=bars*opb(r)*6*G**(r-1)/0.85/3600
    cl=bars*coal(r)*6/0.85/3600
    sm=bars*12*G**(r-1)/0.85/3600
    save=1-0.005*sp
    ore*=save; cl*=save
    tool=(1+0.02*n)*1.0075**n
    W=1+0.015*wb
    P=(1+pot)**2          # harvest+haste for mining
    Ph=1+pot              # haste for smelting
    skill=1+0.0025*ml
    mine_p=skill*tool*W*P; mine_h=(hr*tool*W*P if hire else 0)*nh
    smelt_p=W*Ph; smelt_h=(hr*W*Ph if hire else 0)*nh
    A=1+0.10*asc
    t=(ore+cl)/((mine_p+mine_h)*A)+sm/((smelt_p+smelt_h)*A)
    base=ore/save+cl/save+sm
    return base,t
for r,m in ((6,'Mithril'),(7,'Adamantine'),(9,'Orichalcum')):
    b,t0=run(r,0,False); _,t1=run(r,0,True); _,t5=run(r,5,True)
    print(m,'all-in base',round(b,1),'| bonuses, solo',round(t0,1),'| +hirelings',round(t1,1),'| +5 ascensions',round(t5,1))
