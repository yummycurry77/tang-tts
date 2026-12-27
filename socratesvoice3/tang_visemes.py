import math

import numpy as np


ROUNDED = {'o', 'ou', 'ong', 'u', 'un', 'uo', 'iong', 'iu', 'v', 've', 'vn', 'ue'}
WIDE = {'i', 'in', 'ing', 'ir', 'ii', 'ei', 'ie', 'er'}
CLOSED = 'mouth'


def mouth_cues(audio, sample_rate, timing):
    if not timing:
        return []
    fps = 30
    shapes = [CLOSED] * math.ceil(len(audio) * fps / sample_rate)
    for start, end, phone in timing:
        if phone is None:
            # Prerecorded audio has no phoneme timing. Follow its amplitude.
            mouth = 'mouth-ah'
        elif phone[-1].isdigit():
            final = phone.rstrip('0123456789')
            mouth = 'mouth-oo' if final in ROUNDED else 'mouth-ee' if final in WIDE else 'mouth-ah'
        else:
            continue
        first = max(0, round(start * fps / sample_rate) - 1)
        for frame in range(first, min(len(shapes), round(end * fps / sample_rate))):
            center = round((frame + .5) * sample_rate / fps)
            window = audio[max(0, center - sample_rate // 40):center + sample_rate // 40]
            if window.size and np.sqrt(np.mean(window ** 2)) >= .012:
                shapes[frame] = mouth
    for i in range(1, len(shapes) - 1):
        if shapes[i] == CLOSED and shapes[i - 1] == shapes[i + 1] != CLOSED:
            shapes[i] = shapes[i - 1]
    cues = [[round(i / fps, 6), shape] for i, shape in enumerate(shapes)
            if i == 0 or shape != shapes[i - 1]]
    if cues and cues[-1][1] != CLOSED:
        cues.append([len(audio) / sample_rate, CLOSED])
    return cues
