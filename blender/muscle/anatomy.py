"""Sourced dimensions for muscle and tendon. Change numbers here and every scene follows.

Entries marked UNSOURCED are textbook-style values we could not trace to a paper we read.
"""
import math

UM = 1.0            # base unit in this file is the micrometre
MM = 1000.0

FIBRE_CSA_PRE = 5150.0       # um2, type II vastus lateralis, 24 wk training (older men, n=22) PMC5377411
FIBRE_CSA_POST = 6719.0      # um2, same men after 24 wk, PMC5377411
CAPS_PER_FIBRE_PRE = 2.62    # capillary contacts, type II, PMC5377411 table 2
CAPS_PER_FIBRE_POST = 2.67
NUCLEI_PER_FIBRE = 3.2       # per cross-section, type II, young men, PMC5764368 (unchanged at 10 wk)
SARCOMERE = 2.84             # um, vastus lateralis in vivo, knee 50 deg, PMC5507365
ENDOMYSIUM = (0.2, 1.0)      # um, network layer, Schmalbruch 1974 via PMC7248366
PERIMYSIUM = (10.0, 30.0)    # um, septa, animal muscles, PMC7137673
MYOFIBRIL_DIAM = 1.0          # um, approximate, PMC12130008
FASCICLE_DIAM = 1000.0       # um, UNSOURCED

# medial gastrocnemius, ankle at -15 deg, rest and maximal contraction, PMC2231202
MG_FASCICLE_REST, MG_FASCICLE_MVC = 53.0, 27.2     # mm
MG_PENNATION_REST, MG_PENNATION_MVC = 17.8, 37.0   # degrees
MG_THICKNESS = 17.0                                # mm, no change with contraction

# tendon, PMC6454883; crimp from horse extensor tendon, PMC5894809
FIBRIL_NM, TFIBRE_UM, TFASCICLE_UM = (50, 500), (10, 50), (100, 500)
CRIMP_LENGTH, CRIMP_ANGLE = 135.4, 13.1            # um, degrees
TENDON_FAIL_STRAIN = (0.075, 0.099)                # human Achilles substance at 1 and 10 %/s, Wren 2001


def diameter(area):
    """Diameter of the circle with this area."""
    return 2 * math.sqrt(area / math.pi)
