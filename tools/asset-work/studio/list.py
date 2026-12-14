import json
from get import api
P = [('own_fuel_barrel','a-small-squat-oil-barrel-made-of-dark-wo__20261213-113343'),('own_candle','a-single-thick-cream-wax-candle-with-mel__20261213-113653'),
 ('own_coins','a-small-neat-stack-of-gold-coins-three-s__20261213-113828'),('own_quiver','a-brown-leather-quiver-standing-upright__20261213-114451'),
 ('own_sword_shield','a-round-wooden-shield-with-an-iron-boss__20261213-114139'),('own_shelf','a-small-free-standing-wooden-shelf-unit__20261213-114003'),
 ('own_jackolantern','a-carved-jack-o-lantern-pumpkin-with-tri__20261213-112235'),('own_bottle','a-single-round-bellied-green-glass-potio__20261213-113518'),
 ('own_nuggets','a-small-pile-of-rough-raw-iron-ore-nugge__20261213-113207'),('own_iron_bars','a-small-neat-stack-of-six-dark-grey-iron__20261213-112410'),
 ('own_copper_bars','a-small-neat-stack-of-six-orange-brown-c__20261213-112545'),('own_stone_bricks','a-small-neat-stack-of-cut-grey-stone-bri__20261213-112720'),
 ('own_stone_chunks','a-small-pile-of-rough-broken-grey-rock-c__20261213-112855'),('own_textiles','a-small-stack-of-rolled-and-folded-cloth__20261213-113031'),
 ('own_coffin','a-closed-wooden-burial-coffin-lying-flat__20261213-114653')]
for n, d in P:
    open(f'pics/{n}.png', 'wb').write(api(f'output/images/{d}/{d}.png'))
open('items.json', 'w').write(json.dumps(P))
print(len(P), 'pictures')
