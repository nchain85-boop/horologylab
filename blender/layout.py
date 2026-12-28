"""Where everything sits. src/layout.json is shared with the page; the rest follows from tooth counts."""
import json; from math import hypot, sqrt, cos
globals().update(json.load(open('src/layout.json')))
def meet(a, ra, b, rb, side):
    d = hypot(b[0] - a[0], b[1] - a[1]); x = (ra * ra - rb * rb + d * d) / (2 * d); h = sqrt(ra * ra - x * x); u = ((b[0] - a[0]) / d, (b[1] - a[1]) / d)
    return (a[0] + u[0] * x - u[1] * h * side, a[1] + u[1] * x + u[0] * h * side)
THIRD = meet(CENTRE, (NC + PT) * MC / 2, CAGE, (NT + PK) * MT / 2, 1)
CROWNW = (11.0, 0.0); INTER = meet(BARREL, (NR + NI) * MR / 2, CROWNW, (NI + NW) * MR / 2, 1)
ESC = (FIXED + PE) * MF / 2; PAL = ESC - ESC_R / cos(LOCK)
if __name__ == '__main__': print(THIRD, INTER, ESC, PAL, hypot(CROWNW[0] - BARREL[0], CROWNW[1] - BARREL[1]), (NR + NI) * MR)
