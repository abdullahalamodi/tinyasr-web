"""Arabic graphemes and alignment with the release's CATT predictions."""

import unicodedata

FATHA, DAMMA, KASRA, SUKUN, SHADDA = "َُِّْ"
FATHATAN, DAMMATAN, KASRATAN, DAGGER = "ًٌٍٰ"
SHORT = dict(zip((FATHA, DAMMA, KASRA), "aui"))
TANWEEN = dict(zip((FATHATAN, DAMMATAN, KASRATAN), "aui"))
VOCALIC = {*SHORT, *TANWEEN, SUKUN}
MARKS = VOCALIC | {SHADDA, DAGGER}


class DiacritizationError(ValueError):
    """The marks or CATT prediction cannot be applied without losing information."""


def is_letter(char):
    return char == "ٱ" or "ء" <= char <= "ي" and char != "ـ"


def normalize_unicode(text):
    # Expand Arabic presentation glyphs without compatibility-folding English
    # words or digits. NFC then composes decomposed hamza and maddah.
    text = "".join(
        unicodedata.normalize("NFKC", char) if 0xFB50 <= ord(char) <= 0xFDFF or
        0xFE70 <= ord(char) <= 0xFEFC else char
        for char in text
    )
    return unicodedata.normalize("NFC", text)


def letters(word):
    result = []
    for char in word:
        if is_letter(char):
            result.append((char, set()))
        elif char in MARKS:
            if not result:
                raise DiacritizationError(f"Unattached Arabic mark U+{ord(char):04X} in {word!r}")
            result[-1][1].add(char)
        elif char != "ـ":
            raise DiacritizationError(f"Unsupported character U+{ord(char):04X} in Arabic word {word!r}")
    for base, marks in result:
        if (len(marks & VOCALIC) > 1 or SUKUN in marks and SHADDA in marks
                or DAGGER in marks and marks & (VOCALIC - {FATHA})):
            raise DiacritizationError(f"Conflicting Arabic marks on {base!r} in {word!r}")
    return result


def spelled(graphemes):
    return unicodedata.normalize("NFC", "".join(
        base + "".join(sorted(marks)) for base, marks in graphemes
    ))


def supports_fathatan(base, marks, index, graphemes):
    if base not in "اى" or index == 0:
        return False
    return FATHATAN in marks or FATHATAN in graphemes[index - 1][1]


def canonical_fathatan(graphemes):
    """Move the pronunciation feature off a silent support letter."""
    graphemes = [(base, set(marks)) for base, marks in graphemes]
    for index, (base, marks) in enumerate(graphemes):
        if not supports_fathatan(base, marks, index, graphemes):
            continue
        preceding = graphemes[index - 1][1]
        if preceding & (VOCALIC - {FATHATAN}):
            raise DiacritizationError("Fatḥatān on a support alif conflicts with the preceding vowel")
        preceding.add(FATHATAN)
        marks.discard(FATHATAN)
    return graphemes


def merge_word(user, predicted):
    source, guess = letters(user), letters(predicted)

    def skeleton(graphemes):
        return "".join("ا" if base == "ٱ" else base for base, _ in graphemes)

    if skeleton(source) != skeleton(guess):
        raise DiacritizationError(f"CATT letter alignment failed for {user!r}: received {predicted!r}")

    # Compare both fatḥatān spellings internally. Preserve the user's placement
    # in the returned text and block filling on its silent alif.
    proposed = canonical_fathatan(guess)
    explicit = canonical_fathatan(source)
    merged = []
    for index, ((base, authored), (_, marks), (_, suggestion)) in enumerate(zip(source, explicit, proposed)):
        combined = set(authored)
        if not marks & (VOCALIC | {DAGGER}) and not supports_fathatan(base, authored, index, source):
            combined.update(suggestion & VOCALIC)
            if SUKUN not in combined:
                combined.update(suggestion & {SHADDA, DAGGER})
            elif SHADDA in combined:
                combined.discard(SUKUN)
        merged.append((base, combined))
    return spelled(merged)


def fill_runs(runs, diacritize):
    if not runs:
        return {}
    # CATT's cleanup removes U+0671 itself, so supply an ordinary alif to the
    # predictor and keep the original wasla in the authoritative spelling.
    inputs = [run.translate({ord("ٱ"): "ا", **{ord(mark): None for mark in MARKS}}) for run in runs]
    predictions = list(diacritize(inputs))
    if len(predictions) != len(runs):
        raise DiacritizationError(f"CATT returned {len(predictions)} results for {len(runs)} Arabic runs")
    result = {}
    for run, prediction in zip(runs, predictions):
        original, output = run.split(), normalize_unicode(prediction).split()
        if len(original) != len(output):
            raise DiacritizationError(f"CATT word alignment failed for {run!r}: received {prediction!r}")
        result[run] = " ".join(merge_word(word, guess) for word, guess in zip(original, output))
    return result
