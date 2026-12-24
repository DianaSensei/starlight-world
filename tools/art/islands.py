"""What makes the outer islands places of their own: fire bowls and black glass, snow beans and ice, nets and parasols,
and the garden of the island in the clouds with its cranes, pools and rills."""
import math
import random

import kit
from mathutils import Vector

PI = math.pi
TAU = math.tau
ISLANDS = {}
for k, v in {'x_pool': ('1c6076', .05, 0, 0, 0), 'x_obsid': ('2b2436', .14, .1, 0, 0), 'x_obsid2': ('453a58', .18, .1, 0, 0), 'x_lava': ('ff6a22', .5, 0, 1, 0), 'x_icedeep': ('86c8ee', .1, 0, .12, 0),
             'x_coal': ('26242a', .8, 0, 0, 0), 'x_beak': ('5b6147', .5, 0, 0, 0), 'x_feather': ('fbf8f0', .7, 0, .02, 0), 'x_ink': ('23222b', .6, 0, 0, 0)}.items():
    kit.SURF.setdefault(k, v)


def model(fn):
    ISLANDS[fn.__name__] = fn
    return fn


# ----------------------------------------------------------------- fishing village
@model
def t_parasol_shade(s):
    s.shade(((.02, 2.37), (.45, 2.29), (.85, 2.13), (1.18, 1.9), (1.2, 1.78)), 10, 1.8)
