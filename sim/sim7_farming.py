# Farming pacing: real hours (with check-ins) and active minutes to reach Farming levels.
# Run: python -I sim7_farming.py
import math
G = 1.075; A = 150
RL = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90]
def cost(L): return A * G ** (L - 1)
def rung(L): return max(i + 1 for i, l in enumerate(RL) if L >= l)
def xpa(t): return cost(RL[t - 1]) / 80.0
CUM = [0, 0] + [sum(cost(l) for l in range(1, L)) for L in range(2, 101)]
def level(xp):
    L = 1
    while L < 100 and xp >= CUM[L + 1]: L += 1
    return L

# Crop unlock levels from the doc; the crop's tier is the rung of its unlock level.
CROPS = [1, 10, 15, 30, 35, 50, 55, 80]
def best_tier(L): return rung(max(c for c in CROPS if c <= L))

def run(name, growth, plots, yield_per_plot, harvest_mult, plant_xp, awake_check_h, targets=(5, 10, 20, 30, 50, 100), max_days=400):
    """Day = 16 awake hours with a check-in every awake_check_h (0 = the moment crops are ready), then 8 h asleep.
    At a check-in: harvest every mature plot, replant all plots with the best crop."""
    xp = 0.0; t = 0.0; active_s = 0.0
    beds = []  # ready times
    out = {}; step = 1 / 60
    next_check = 0.0
    while t < max_days * 24 and len(out) < len(targets):
        if t % 24 >= 16:                      # asleep: wake at the start of the next day
            t = (t // 24 + 1) * 24
            continue
        L = level(xp); tier = best_tier(L); P = plots(L)
        ready = [b for b in beds if b <= t + 1e-9]
        beds = [b for b in beds if b > t + 1e-9]
        for _ in ready:
            n = yield_per_plot(tier)
            xp += n * xpa(tier) * harvest_mult
            active_s += n * 6 * 1.2 ** (tier - 1)
        while len(beds) < P:
            beds.append(t + growth(tier))
            xp += plant_xp * xpa(tier)
            active_s += 30
        L2 = level(xp)
        for tg in targets:
            if tg not in out and L2 >= tg: out[tg] = (t, active_s / 60)
        t = max(min(beds) if awake_check_h == 0 else t + awake_check_h, t + 1 / 60)
    row = '  '.join(f'L{k}: {v[0]:6.1f} h real / {v[1]:5.0f} min active' if k in out else f'L{k}: >{max_days} d' for k, v in ((k, out.get(k)) for k in targets))
    print(f'{name}\n  {row}')

doc_growth = lambda t: 2 * 1.25 ** (t - 1)
fast_growth = lambda t: 0.5 * 1.35 ** (t - 1)
one_plot = lambda L: 1
plots_by_level = lambda L: min(12, 3 + L // 8)
y12 = lambda t: 12

print('Real hours count sleep: 16 h awake, 8 h asleep per day.\n')
print('A) Doc as written (1 plot, 12/plot, XP like gathering)')
run('   check when ready', doc_growth, one_plot, y12, 1, 0, 0, targets=(5, 10, 20))
print('B) Doc, but 3 plots rising to 12 with level')
run('   check when ready', doc_growth, plots_by_level, y12, 1, 0, 0)
for mult, plant in ((4, 10), (5, 12), (6, 15)):
    print(f'C) Doc growth, plots 3..12, harvest XP x{mult}, planting XP {plant}x per plot')
    run('   check when ready', doc_growth, plots_by_level, y12, mult, plant, 0)
    run('   check every 4 h', doc_growth, plots_by_level, y12, mult, plant, 4)
print('D) Growth 0.5 h x 1.35^(t-1), plots 3..12, harvest XP x2, planting 5x')
run('   check when ready', fast_growth, plots_by_level, y12, 2, 5, 0)
run('   check every 4 h', fast_growth, plots_by_level, y12, 2, 5, 4)
