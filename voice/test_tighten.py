import numpy as np

from tighten import SR, pauses, tighten


def tone(sec):
    return (0.3 * np.sin(np.arange(int(sec * SR)) * 0.05)).astype(np.float32)


def gap(sec):
    return np.zeros(int(sec * SR), np.float32)


def test_long_pauses_shrink_and_short_ones_stay():
    x = np.concatenate([tone(1), gap(1.5), tone(1), gap(0.3), tone(1)])
    y = tighten(x, 0.45)
    assert [round((b - a) / SR, 2) for a, b in pauses(y)] == [0.45, 0.3]


def test_kept_pause_is_untouched():
    x = np.concatenate([tone(1), gap(1.2), tone(1), gap(1.2), tone(1)])
    y = tighten(x, 0.45, keep=[1.5])
    assert [round((b - a) / SR, 2) for a, b in pauses(y)] == [1.2, 0.45]


def test_no_speech_is_lost():
    x = np.concatenate([tone(1), gap(1.5), tone(2)])
    assert abs(np.abs(tighten(x, 0.45)).sum() / np.abs(x).sum() - 1) < 0.001
