"""Opt-in inference using the release's original Arabic inventory."""

import re

from . import arabic_frontend as af
from . import text as release
from .arabic_marks import DiacritizationError, MARKS, canonical_fathatan, fill_runs, letters, normalize_unicode
from .arabic_rules import link_wasl, word_phones
from .numbers import expand_numbers

_ARABIC = re.compile(r"[ء-يٱ\u064b-\u0652\u0670]+")


def phonemize(text, *, mode, reading):
    if mode not in ("manual", "auto") or reading not in ("msa", "literal"):
        raise ValueError("Expected mode 'manual' or 'auto' and reading 'msa' or 'literal'")
    if not isinstance(text, str) or not text.strip():
        raise ValueError("text must not be empty")
    text = expand_numbers(normalize_unicode(text))
    phrases = []
    for phrase, punct in af.split_phrases(text):
        arabic = " ".join(word for word in phrase.split() if _ARABIC.fullmatch(word))
        if arabic:
            phrases.append((arabic, punct))

    retained = sorted(mark for phrase, _ in phrases for mark in phrase if mark in MARKS)
    if retained != sorted(mark for mark in text if mark in MARKS):
        raise DiacritizationError("Arabic normalization would discard a caller-supplied mark")
    if not phrases:
        raise release.NothingToPronounce("the text has nothing to pronounce")

    runs = dict.fromkeys(phrase for phrase, _ in phrases)
    for phrase in runs:
        for word in phrase.split():
            canonical_fathatan(letters(word))
    diacritized = fill_runs(runs, af.diacritize) if mode == "auto" else {phrase: phrase for phrase in runs}
    symbols, stress, optional, shown = [release.BOS], [0], [0], []

    def boundary(symbol):
        symbols.append(symbol)
        stress.append(0)
        optional.append(0)

    for phrase, punct in phrases:
        vowelled = diacritized[phrase]
        shown.append(vowelled)
        words, sounded = vowelled.split(), []
        for i, word in enumerate(words):
            phones, wasl = word_phones(word, af, not sounded, reading == "msa" and i == len(words) - 1)
            if phones:
                if wasl and sounded:
                    before, previous = sounded[-1]
                    link_wasl(previous, phones, before, af)
                sounded.append((word, phones))
        for i, (_, phones) in enumerate(sounded):
            if i:
                boundary(release.SP)
            sounds = af.emphasis([phone for phone, _ in phones])
            stressed = af.syllable_stress(sounds)
            for index, (sound, (_, flag)) in enumerate(zip(sounds, phones, strict=True)):
                symbols.append(sound)
                stress.append(int(index == stressed))
                optional.append(int(flag))
        if sounded and punct:
            boundary(release._PUNCT_MAP[punct])
    if len(symbols) == 1:
        raise release.NothingToPronounce("the text has nothing to pronounce")
    boundary(release.EOS)
    return release.Phonemized(tuple(symbols), tuple(release.SYMBOL_TO_ID[s] for s in symbols),
                              tuple(stress), (), tuple(optional), tuple(shown))
