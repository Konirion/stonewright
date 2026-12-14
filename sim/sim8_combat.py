"""Combat balance sim (design pass, 2026-11-28).

Steady-state model of melee fighting at each area: hit chance, kill time, damage taken,
food eaten per hour, trip efficiency, XP per hour and hours to level. Run: python3 -I sim/sim8_combat.py

Rules modelled (see the Combat section of docs/ADVENTURESCAPE_DESIGN.md):
- Skills: Attack (accuracy), Defence (avoid hits), Strength (max hit; the existing attribute).
  combatLevel = floor((Attack + Strength + Defence) / 3); HP = 10 + floor(0.9 * (combatLevel - 1)).
- Gear power p(t) = 1.15^(t-1). Weapon scales accuracy and max hit; armour (body 50%, shield 30%, helm 20%)
  scales defence as (1 + 0.5 * armour).
- accuracy = (Attack + 8) * p_weapon; defence = (Defence + 8) * (1 + 0.5 * armour)
- hit chance = acc / (acc + def); damage on a hit is uniform 1..maxHit
- maxHit = floor(1 + (Strength + 8) * p_weapon / 8)
- One swing every 2.4 s for both sides; eating costs your next swing; auto-eat below 50% HP.
- XP: XP_PER_DAMAGE(t) per point of damage dealt, to the style's skill; Strength also gets 10% unless it's the style.
"""
import math

G = 1.075; RL = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90]
def cost(L): return 150 * G ** (L - 1)
def rung(L):
    t = 1
    for i, l in enumerate(RL):
        if L >= l: t = i + 1
    return t
def xpa(t): return cost(RL[t - 1]) / 80
def p(t): return 1.15 ** (t - 1)
def trip(t): return 20 * 1.55 ** (t - 1)
METAL_RUNG = {1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 7, 9: 9, 10: 9}  # no metal at 70 and 90

STEPS = [1, 2, 3, 4, 5, 6, 7, 9]  # the rungs with a metal, in order
ARMOUR_SHORT_STEP = 2.0  # their accuracy rises by this much of itself for each metal your armour falls short (2026-12-14)

SWING = 2.4
RESPAWN = 3.0
EFF = 0.85

# Enemies: one per area, level = the area's unlock level + 5. Their stats are tuned per area (solve_enemies)
# against two targets at matched level and gear:
KILL_S = lambda t: 18 * 1.08 ** (t - 1)   # seconds per kill, slowly longer
ACCURACY = lambda t: 5 if t == 1 else 2 + 2 * t   # their accuracy rating, rising by area (2026-12-14; was solved for food = 25% of an hour of cooking, about 5 everywhere)
MAXHIT_SHARE = 0.15                        # their max hit = 15% of the HP of a player of their level
ENEMY_LEVEL = lambda t: RL[t - 1] + 5
ENEMIES = {}  # t -> dict(hp, mx, att, dfn)

def heal_at(cooking):
    for lv, h in [(80, 22.2), (60, 16.9), (50, 13.3), (40, 11.8), (30, 9.2), (20, 8.2), (15, 6.4), (1, 6.0)]:
        if cooking >= lv: return h

def hp(cl): return 10 + math.floor(0.9 * (cl - 1))

COOK_H = lambda t: 3600 * EFF / (10 * 1.2 ** (t - 1)) * 0.75   # dishes per hour of cooking at tier t (burns counted)

def solve_enemies():
    for t in range(1, 11):
        Le = ENEMY_LEVEL(t)
        ENEMIES[t] = dict(hp=10, mx=max(1, round(MAXHIT_SHARE * hp(Le))), acc=ACCURACY(t), dfn=Le)
        # HP for the kill time
        for _ in range(30):
            f = fight(Le, t)
            ENEMIES[t]['hp'] = max(5, round(ENEMIES[t]['hp'] * KILL_S(t) / f['kill']))

def fight(L, t, gear=None, cooking=None, pack=50):
    """Player with all three combat stats at L, gear of `gear` metal rung, fighting area t."""
    g = METAL_RUNG[gear or rung(L)]
    pw = p(g); armour = p(g)  # full set of one metal: shares add to 1
    acc = (L + 8) * pw
    dfn = (L + 8) * (1 + 0.25 * armour)
    mx = math.floor(1 + (L + 8) * pw / 4)
    E = ENEMIES[t]
    short = max(0, STEPS.index(METAL_RUNG[t]) - STEPS.index(g))   # metals your armour is behind the area's
    e_acc = E['acc'] * (1 + ARMOUR_SHORT_STEP * short)
    e_def = (E['dfn'] + 8) * (1 + 0.25 * p(METAL_RUNG[t]))
    e_mx = E['mx']
    e_hp = E['hp']
    hc = acc / (acc + e_def)
    ehc = e_acc / (e_acc + dfn)
    dmg_swing = hc * (mx + 1) / 2
    in_swing = ehc * (e_mx + 1) / 2
    kill = e_hp / dmg_swing * SWING
    cycle = kill + RESPAWN
    in_per_s = in_swing / SWING * (kill / cycle)
    heal = heal_at(cooking if cooking is not None else L)
    food_per_s = in_per_s / heal
    # Eating costs a swing: slows damage out a little.
    out_per_s = (e_hp / cycle) / (1 + food_per_s * SWING)
    # A trip: pack holds food plus loot (1 item a kill). Bring F food, fight until food runs out or the pack is full.
    F = max(1, min(pack // 2, round(pack * food_per_s / (food_per_s + 1 / cycle))))
    fight_s = min(F / food_per_s if food_per_s > 0 else 1e9, (pack - F) * cycle, 3600 * 4)
    tripeff = fight_s / (fight_s + trip(t))
    return dict(L=L, t=t, hc=hc, ehc=ehc, mx=mx, e_mx=e_mx, e_hp=e_hp, kill=kill, hp=hp(L),
                dmg_h=out_per_s * 3600 * EFF * tripeff, food_h=food_per_s * 3600 * EFF * tripeff,
                kills_h=3600 / cycle * EFF * tripeff, tripeff=tripeff, F=F,
                one_hit_share=e_mx / hp(L))

# XP per damage: set so one combat skill trained on its own reaches 100 in TARGET_H hours,
# at the same per-tier shape as everything else (each tier's first level ~ the same number of kills).
TARGET_H = 80
GATHER_XP_H = lambda t: xpa(t) / (6 * 1.2 ** (t - 1)) * 3600 * EFF
def xp_per_damage_fit(t):
    ref = fight(RL[t - 1] + 5, t)
    want = GATHER_XP_H(t) * 57 / TARGET_H
    return want / ref['dmg_h']

# The rule the game uses: a smooth fit of xp_per_damage_fit (printed below for comparison).
XPD0, XPD_G = 0.46, 1.25
def xp_per_damage(t): return XPD0 * XPD_G ** (t - 1)

def hours_to(level, style_share=1.0):
    h = 0
    for L in range(1, level):
        t = rung(L)
        f = fight(L, t)
        h += cost(L) / (f['dmg_h'] * xp_per_damage(t) * style_share)
    return h

solve_enemies()

if __name__ == '__main__':
    print('Enemies:', {t: e for t, e in ENEMIES.items()})
    print('area  enemy_lv  enemy_hp  hit%  their_hit%  maxhit  their_max  kill_s  kills/h  food/h  trip_eff  xp/dmg  food as % of cooking')
    for t in range(1, 11):
        f = fight(RL[t - 1] + 5, t)
        print(f"{t:>4}  {ENEMY_LEVEL(t):>8}  {f['e_hp']:>8}  {f['hc']*100:>4.0f}  {f['ehc']*100:>10.0f}  {f['mx']:>6}  {f['e_mx']:>9}  {f['kill']:>6.1f}  {f['kills_h']:>7.0f}  {f['food_h']:>6.1f}  {f['tripeff']:>8.2f}  {xp_per_damage(t):>6.2f}  {f['food_h'] / f['tripeff'] / COOK_H(t) * 100:>6.0f}")
    print('\nxp/dmg ratio per tier:', [round(xp_per_damage(t + 1) / xp_per_damage(t), 3) for t in range(1, 10)])
    print('\nHours to level, one skill trained alone:', {l: round(hours_to(l), 1) for l in (10, 20, 30, 50, 100)})
    print('Attack, Strength and Defence all to 100 (Strength gets 10% of combat XP, gathering not counted):',
          round(3 * hours_to(100) * (1 - 0.1 / 3), 0), 'h')
    print('\nFighting one area up or down, at level unlock+5 with matched gear:')
    for t in (2, 4, 6, 8):
        L = RL[t - 1] + 5
        for dt in (-1, 0, 1):
            f = fight(L, t + dt)
            xph = f['dmg_h'] * xp_per_damage(t + dt)
            print(f"  lv {L} in area {t+dt}: hit {f['hc']*100:.0f}%, taken {f['ehc']*100:.0f}%, food/h {f['food_h']:.0f}, xp/h {xph:,.0f}, their max hit {f['e_mx']} vs your HP {f['hp']}")
    print('\nWorse gear (one metal behind) in your own area:')
    for t in (3, 5, 7):
        L = RL[t - 1] + 5
        a, b = fight(L, t), fight(L, t, gear=t - 1)
        print(f"  area {t}: food/h {a['food_h']:.0f} -> {b['food_h']:.0f}, damage/h {a['dmg_h']:,.0f} -> {b['dmg_h']:,.0f}")
    print('\nFood: cooking at the same tier gives roughly', [round(3600 * EFF / (10 * 1.2 ** (t - 1)) * 0.75) for t in range(1, 11)], 'dishes per hour of cooking')
    print('\nWhy cook better food: pack slots. Fighting area t at matched level with a 50-slot pack, cheapest dish vs best dish:')
    for t in (5, 7, 9, 10):
        L = RL[t - 1] + 5
        a, b = fight(L, t, cooking=1), fight(L, t)
        print(f"  area {t}: trip efficiency {a['tripeff']:.2f} with Shrimp Hash vs {b['tripeff']:.2f} with the best dish; food/h {a['food_h']:.0f} vs {b['food_h']:.0f}")
