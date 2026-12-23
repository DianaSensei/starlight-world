"""The wall of pictures in the night market: a long board under a roof, and what hangs on it. The pictures are the scenes
of the book of discoveries, cut coarser, for they are small there."""
import math

import finds
import models

WALL = {}
KINDS = ('sunset', 'moon', 'lava', 'town', 'gull', 'pals', 'folk', 'pet', 'turtle', 'clown', 'jelly', 'koi')


def picture(kind):
    def draw(s):
        s.fine = .5
        finds.FINDS['j_' + kind](s)
    return draw


for k in KINDS:
    WALL['q_' + k] = picture(k)


def none(s):
    """A card that still waits for its picture."""
    s.fine = .6
    s.box((0, 0, -.34), (1.46, 1.24, .03), 'cream', .012)
    s.box((0, .04, -.32), (1.3, 1.0, .012), 'dark', .004)
    s.torus((0, .2, -.29), .15, .038, 'iron', 'z', 28, 8, .72, (0, 0, -.75))
    s.rod((.012, .055, -.29), (.0, -.06, -.29), .038, 'iron')
    s.ball((0, -.2, -.29), .05, 'iron', seg=14)


def photowall(s):
    for i in range(8):
        s.box((0, .5 + i * .27, -.02), (7.0, .262, .07), 'wood' if i % 2 else 'wood2', .014)
    for x in (-3.5, -1.17, 1.17, 3.5):
        s.box((x, 1.5, -.02), (.17, 3.0, .17), 'wood2', .03)
        s.box((x, .1, 0), (.34, .22, .4), 'stone2', .03)
    # Cords the pictures are pegged to.
    for y in (2.52, 1.42):
        for a, b in ((-3.42, -1.17), (-1.17, 1.17), (1.17, 3.42)):
            n = 6
            at = lambda i: (a + (b - a) * i / n, y - .05 * math.sin(math.pi * i / n), .06)
            for i in range(n):
                s.rod(at(i), at(i + 1), .012, 'rope', 6)
    models.roof(s, 7.3, .8, 2.86, .3, 'tile2', .16)
    # Small lamps under the eaves light the pictures.
    for i in range(9):
        x = -3.2 + i * .8
        s.rod((x, 2.9, .3), (x, 2.78, .34), .01, 'dark', 6)
        s.ball((x, 2.74, .34), .045, 'glow', seg=12)
    s.box((0, 3.38, .52), (1.0, .62, .06), 'wood', .02)
    s.box((0, 3.38, .555), (.86, .48, .02), 'cream', .01)
    finds.put(s, 'b_camera', (0, 3.35, .62), 1.7)


WALL['q_none'] = none
WALL['t_photowall'] = photowall
