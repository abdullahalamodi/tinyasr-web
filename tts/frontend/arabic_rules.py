"""MSA rules for the two published inventories, with explicit phrase boundaries."""

from .arabic_marks import (
    DAGGER, DAMMA, FATHA, FATHATAN, KASRA, SHADDA, SHORT, SUKUN, TANWEEN, VOCALIC,
    canonical_fathatan, letters, supports_fathatan,
)

# Grapheme-aligned defaults for the release's irregular words. A dagger alif
# denotes the inherent long vowel in words conventionally written without it.
_LEXICAL = {
    "هذا": "هَٰذَا", "هذه": "هَٰذِهِ", "هذان": "هَٰذَانِ", "هذين": "هَٰذَيْنِ",
    "هؤلاء": "هَٰؤُلَاءِ", "ذلك": "ذَٰلِكَ", "ذلكم": "ذَٰلِكُمْ", "تلك": "تِلْكَ",
    "لكن": "لَٰكِنْ", "لكنه": "لَٰكِنَّهُ", "لكنها": "لَٰكِنَّهَا",
    "لكنني": "لَٰكِنَّنِي", "لكني": "لَٰكِنِّي", "أولئك": "أُولَٰئِكَ",
    "هكذا": "هَٰكَذَا", "الله": "اَللّٰه", "والله": "وَاللّٰهِ",
    "بالله": "بِاللّٰهِ", "لله": "لِلّٰهِ", "الرحمن": "اَلرَّحْمَٰن",
    "إله": "إِلَٰه", "طه": "طٰهٰ", "داود": "دَاوُد", "عمرو": "عَمْرْو",
    "مئة": "مِئَة", "مائة": "مِائَة",
}
_SILENT = {"أولئك": {1}, "عمرو": {3}, "مائة": {1}}
_DARK_LAM = {"الله", "والله"}
_PREFIX = {"و": FATHA, "ف": FATHA, "ب": KASRA, "ك": FATHA, "ل": KASRA}
_SHORTEN = {"aː": "a", "iː": "i", "uː": "u", "ɑː": "ɑ"}
_HELPER_U = {"هم", "أنتم", "لكم", "عليهم", "بكم", "منهم"}


def vowel(marks, default=None):
    if SUKUN in marks:
        return None
    if DAGGER in marks:
        return "aː"
    return next((sound for mark, sound in SHORT.items() if mark in marks), default)


def lexical_graphemes(word):
    graphemes = canonical_fathatan(letters(word))
    key = "".join("ا" if base == "ٱ" else base for base, _ in graphemes)
    if key not in _LEXICAL:
        return key, graphemes
    defaults = letters(_LEXICAL[key])
    for (_, marks), (_, hints) in zip(graphemes, defaults):
        if not marks & (VOCALIC | {DAGGER}):
            marks.update(hints)
        elif FATHA in marks and DAGGER in hints:
            # Fatha is compatible with the word's inherent long a.
            marks.add(DAGGER)
    return key, graphemes


def add_vowel(out, sound, optional=False):
    if sound:
        out.append((sound, optional))


def article_prefix(graphemes, consonants, sun, phrase_initial, *, mixed=False):
    """Return consumed letter count, prefix phones, and whether it begins with wasl."""
    bases = "".join("ا" if c == "ٱ" else c for c, _ in graphemes)
    offset = 1 if bases[:1] in {"و", "ف"} else 0
    if bases[offset:offset + 1] in {"ب", "ك"}:
        offset += 1
    contracted = bases[offset:].startswith("لل")
    if not contracted and not bases[offset:].startswith("ال"):
        return 0, [], False
    after = offset + 2
    if not mixed and len(graphemes) <= after:
        return 0, [], False
    prefix = []
    for base, marks in graphemes[:offset + int(contracted)]:
        prefix.append((consonants[base], False))
        add_vowel(prefix, vowel(marks, SHORT[_PREFIX[base]]))
    wasl = offset == 0 and not contracted
    if wasl and phrase_initial:
        prefix.append(("ʔ", mixed))
    if wasl and (phrase_initial or mixed):
        add_vowel(prefix, vowel(graphemes[0][1], "a"), mixed and not phrase_initial)
    if sun is not None:
        prefix.append((sun, False))
    return after, prefix, wasl


def word_phones(word, af, phrase_initial, at_pause):
    key, graphemes = lexical_graphemes(word)
    if not graphemes:
        return [], False
    i, out, wasl = article_prefix(graphemes, af.CONS, None, phrase_initial)
    if i:
        base, marks = graphemes[i]
        if key == "لله":
            out.extend((("l", False), ("l", False)))
            add_vowel(out, vowel(graphemes[i - 1][1], "aː"))
        elif base in af.SUN:
            if key in _DARK_LAM and base == "ل":
                out.append(("l", False))
            else:
                marks.add(SHADDA)
        else:
            out.append(("l", False))
    elif graphemes[0][0] in "اٱ":
        wasl = True
        i = 1
        if phrase_initial:
            out.append(("ʔ", False))
            default = "u" if len(graphemes) > 2 and SUKUN in graphemes[1][1] and DAMMA in graphemes[2][1] else "i"
            add_vowel(out, vowel(graphemes[0][1], default))

    while i < len(graphemes):
        base, marks = graphemes[i]
        previous = out[-1][0] if out else ""
        last = i == len(graphemes) - 1
        if i == len(graphemes) - 2:
            last = supports_fathatan(*graphemes[i + 1], i + 1, graphemes) or i + 1 in _SILENT.get(key, ())
        if i in _SILENT.get(key, ()) and not marks & ((VOCALIC - {SUKUN}) | {SHADDA, DAGGER}):
            i += 1
            continue
        if base in "اى":
            if supports_fathatan(base, marks, i, graphemes):
                pass
            elif previous in ("a", "ɑ"):
                out[-1] = ("aː", False)
            elif previous == "aː":   # an authored dagger alif already supplies the vowel
                pass
            elif base == "ا" and last and i and graphemes[i - 1][0] == "و" and previous in {"uː", "w"}:
                pass                 # orthographic alif after plural wāw
            else:
                out.append(("aː", False))
        elif base == "آ":
            out.extend((("ʔ", False), ("aː", False)))
        elif (base in "وي" and not marks & ((VOCALIC - {SUKUN}) | {SHADDA, DAGGER})
              and previous == {"و": "u", "ي": "i"}[base]):
            out[-1] = (previous + "ː", False)
        else:
            if base == "ة" and last and at_pause:
                if previous not in af.VOWELS:
                    out.append(("a", False))
                i += 1
                continue
            consonant = af.CONS[base]
            if base == "ل" and key in _DARK_LAM:
                consonant = "lˤ"
            out.append((consonant, False))
            if SHADDA in marks and not (base == "ل" and key in _DARK_LAM):
                out.append((consonant, False))
            tanween = next((sound for mark, sound in TANWEEN.items() if mark in marks), None)
            if tanween:
                if last and at_pause:
                    if tanween == "a":
                        out.append(("aː", False))
                else:
                    out.extend(((tanween, last), ("n", last)))
            else:
                sound = vowel(marks)
                if key == "داود" and i == 2 and sound == "u":
                    sound = "uː"
                if sound and not (last and at_pause and sound in SHORT.values()):
                    out.append((sound, last and sound in SHORT.values()))
        i += 1
    return out, wasl


def link_wasl(previous, current, previous_word, af):
    """Link an elided wasl to the preceding word inside the same phrase."""
    tail, optional = previous[-1]
    if tail in _SHORTEN:
        previous[-1] = (_SHORTEN[tail], False)
    elif tail not in af.VOWELS:
        bare = af.strip_marks(previous_word)
        helper = "u" if bare in _HELPER_U else "a" if bare == "من" else "i"
        previous.append((helper, False))
    elif optional:
        previous[-1] = (tail, False)
    if previous[-1][0] == "i":
        current[:] = [("l" if phone == "lˤ" else phone, flag) for phone, flag in current]
