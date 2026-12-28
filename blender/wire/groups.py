"""Named sets of BodyParts3D parts. S(side) functions take "right" or "left"."""

_f = lambda s, *t: [x.format(s=s) for x in t]
HAMSTRINGS = lambda s="right": _f(s, "long head of {s} biceps femoris", "short head of {s} biceps femoris", "{s} semitendinosus", "{s} semimembranosus")
QUADS = lambda s="right": _f(s, "{s} rectus femoris", "{s} vastus lateralis", "{s} vastus medialis", "{s} vastus intermedius")
THIGH_OTHER = lambda s="right": _f(s, "{s} sartorius", "{s} gracilis", "{s} adductor magnus", "{s} adductor longus", "{s} adductor brevis", "{s} pectineus", "{s} tensor fasciae latae")
HIP = lambda s="right": _f(s, "{s} gluteus maximus", "{s} gluteus medius", "{s} iliacus", "{s} psoas major")
CALF = lambda s="right": _f(s, "medial head of {s} gastrocnemius", "lateral head of {s} gastrocnemius", "{s} soleus", "{s} calcaneal tendon", "{s} plantaris")
SHANK = lambda s="right": _f(s, "{s} tibialis anterior", "{s} extensor digitorum longus", "{s} extensor hallucis longus", "{s} fibularis longus", "{s} fibularis brevis",
                             "{s} flexor digitorum longus", "{s} flexor hallucis longus", "{s} tibialis posterior", "{s} popliteus")
LEG_BONES = lambda s="right": _f(s, "{s} femur", "{s} tibia", "{s} fibula", "{s} patella", "{s} hip bone")
_TOES = ("big toe", "second toe", "third toe", "fourth toe", "little toe")
_FINGERS = ("thumb", "index finger", "middle finger", "ring finger", "little finger")
_ORD = ("first", "second", "third", "fourth", "fifth")
FOOT = lambda s="right": (_f(s, "{s} calcaneus", "{s} talus", "navicular bone of {s} foot", "{s} cuboid bone", "{s} medial cuneiform bone", "{s} intermediate cuneiform bone", "{s} lateral cuneiform bone")
                          + [f"{o} metatarsal bone".join([s + " ", ""]) for o in _ORD]
                          + [f"{k} phalanx of {s} {t}" for t in _TOES for k in ("proximal", "middle", "distal") if not (t == "big toe" and k == "middle")])
HAND = lambda s="right": ([f"{s} {b}" for b in ("scaphoid", "lunate", "triquetral", "pisiform", "trapezium", "trapezoid", "capitate", "hamate")]
                          + [f"{s} {o} metacarpal bone" for o in _ORD]
                          + [f"{k} phalanx of {s} {t}" for t in _FINGERS for k in ("proximal", "middle", "distal") if not (t == "thumb" and k == "middle")])
ARM_BONES = lambda s="right": _f(s, "{s} humerus", "{s} radius", "{s} ulna", "{s} scapula", "{s} clavicle")
BICEPS = lambda s="right": _f(s, "long head of {s} biceps brachii", "short head of {s} biceps brachii")
TRICEPS = lambda s="right": _f(s, "long head of {s} triceps brachii", "lateral head of {s} triceps brachii", "medial head of {s} triceps brachii")
UPPER_ARM = lambda s="right": BICEPS(s) + TRICEPS(s) + _f(s, "{s} brachialis", "{s} coracobrachialis")
DELTOID = lambda s="right": _f(s, "clavicular part of {s} deltoid", "acromial part of {s} deltoid", "spinal part of {s} deltoid")
PEC = lambda s="right": _f(s, "clavicular part of {s} pectoralis major", "sternocostal part of {s} pectoralis major", "abdominal part of {s} pectoralis major")
FOREARM = lambda s="right": _f(s, "{s} brachioradialis", "humeral head of {s} pronator teres", "{s} flexor carpi radialis", "{s} palmaris longus", "humeral head of {s} flexor carpi ulnaris",
                               "ulnar head of {s} flexor carpi ulnaris", "humeroulnar head of {s} flexor digitorum superficialis", "radial head of {s} flexor digitorum superficialis",
                               "{s} flexor digitorum profundus", "{s} flexor pollicis longus", "{s} extensor carpi radialis longus", "{s} extensor carpi radialis brevis", "{s} extensor digitorum",
                               "{s} extensor digiti minimi", "humeral head of {s} extensor carpi ulnaris", "ulnar head of {s} extensor carpi ulnaris", "{s} anconeus", "{s} supinator",
                               "{s} abductor pollicis longus", "{s} extensor pollicis brevis", "{s} extensor pollicis longus")
BACK = lambda s="right": _f(s, "ascending part of {s} trapezius", "transverse part of {s} trapezius", "descending part of {s} trapezius", "{s} latissimus dorsi", "{s} infraspinatus muscle",
                            "{s} teres major", "{s} teres minor", "{s} supraspinatus", "{s} levator scapulae", "{s} splenius capitis")
CORE = lambda s="right": _f(s, "{s} rectus abdominis", "{s} external oblique", "{s} serratus anterior")
NECK = lambda s="right": _f(s, "{s} sternocleidomastoid", "{s} sternohyoid", "{s} omohyoid", "{s} scalenus medius")
RIBS = lambda s="right": [f"{s} {o} rib" for o in ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth")] + [f"{s} {o} costal cartilage" for o in ("second", "third", "fourth", "fifth", "sixth", "seventh")]
STERNUM = ["body of sternum", "manubrium"]
SKULL = ["frontal bone", "occipital bone", "sphenoid bone", "mandible"] + [f"{s} {b}" for s in ("right", "left") for b in ("parietal bone", "temporal bone", "zygomatic bone", "maxilla", "nasal bone")]
FACE = lambda s="right": _f(s, "superficial part of {s} masseter", "{s} temporalis")
LEG = lambda s="right": HAMSTRINGS(s) + QUADS(s) + THIGH_OTHER(s) + HIP(s) + CALF(s) + SHANK(s) + LEG_BONES(s) + FOOT(s)


def exists(names):
    import bp3d
    have = bp3d.parts()
    miss = [n for n in names if n not in have]
    if miss:
        print("no mesh for:", miss)
    return [n for n in names if n in have]
