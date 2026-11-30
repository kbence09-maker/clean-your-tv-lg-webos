"""Generate original short PCM feedback tones; no sampled audio is required."""
import math
from pathlib import Path
import struct
import wave

RATE = 24000
NOTES = {'MOVE': (660, 0, .046), 'SELECT': (580, 870, .076),
         'BACK': (540, 390, .069), 'HOME': (490, 735, .097)}
PROFILES = {'soft': (1.0, .13), 'warm': (.76, .08), 'bright': (1.25, .22)}


def generate(output_dir):
    output_dir.mkdir(parents=True, exist_ok=True)
    for profile, (pitch, overtone) in PROFILES.items():
        for action, (first, second, duration) in NOTES.items():
            data = bytearray()
            for index in range(round(duration * RATE)):
                t = index / RATE
                frequency = (second if second and t > duration * .45 else first) * pitch
                phase = 2 * math.pi * frequency * t
                local = t - duration * .45 if second and t > duration * .45 else t
                # Each note has a short fade so there is no discontinuity.
                end = duration * .45 if second and t < duration * .45 else duration
                envelope = min(1, max(0, local / .006), max(0, (end - t) / .008)) * math.exp(-t / duration)
                sample = (math.sin(phase) + overtone * math.sin(phase * 2)) * envelope
                data.extend(struct.pack('<h', round(sample * 8800)))
            with wave.open(str(output_dir / (profile + '-' + action + '.wav')), 'wb') as output:
                output.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
                output.writeframes(data)


if __name__ == '__main__':
    import sys
    generate(Path(sys.argv[1]))
