"""Read digits as Modern Standard Arabic words before diacritization.

Cardinals use the masculine nominative form without gender agreement with the counted noun, which is
how numbers are most often read aloud. Handles Western and Arabic-Indic digits, thousands separators,
decimals (فاصلة), percent (في المائة) and a leading minus (سالب).
"""
import re

ONES = ["صفر", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"]
TEENS = ["عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر",
         "ثمانية عشر", "تسعة عشر"]
TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"]
HUNDREDS = ["", "مائة", "مئتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"]
# (value, singular, dual, plural for 3-10)
SCALES = [(10 ** 9, "مليار", "ملياران", "مليارات"), (10 ** 6, "مليون", "مليونان", "ملايين"),
          (1000, "ألف", "ألفان", "آلاف")]
INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def _below_1000(n):
    parts = []
    h, rest = divmod(n, 100)
    if h:
        parts.append(HUNDREDS[h])
    if rest:
        if rest < 10:
            parts.append(ONES[rest])
        elif rest < 20:
            parts.append(TEENS[rest - 10])
        else:
            t, o = divmod(rest, 10)
            parts.append(f"{ONES[o]} و{TENS[t]}" if o else TENS[t])
    return " و".join(parts)


def number_words(n):
    if n == 0:
        return ONES[0]
    if n >= 10 ** 12:
        return " ".join(ONES[int(d)] for d in str(n))
    parts = []
    for value, one, two, few in SCALES:
        k, n = divmod(n, value)
        if not k:
            continue
        if k == 1:
            parts.append(one)
        elif k == 2:
            parts.append(two)
        elif k <= 10:
            parts.append(f"{_below_1000(k)} {few}")
        else:
            parts.append(f"{_below_1000(k)} {one}")
    if n:
        parts.append(_below_1000(n))
    return " و".join(parts)


_NUMBER = re.compile(r"(-?)(\d{1,3}(?:[,٬]\d{3})+|\d+)(?:[.٫](\d+))?(\s*[%٪])?")


def _read(m):
    sign, whole, frac, pct = m.groups()
    out = number_words(int(re.sub(r"[,٬]", "", whole)))
    if frac:
        out += " فاصلة " + (number_words(int(frac)) if not frac.startswith("0") else " ".join(ONES[int(d)] for d in frac))
    if sign:
        out = "سالب " + out
    if pct:
        out += " في المائة"
    return f" {out} "


# ── Text normalisation applied before the digits are read (2026-12 front-end fixes) ──────────────
# The diacritiser drops Latin letters, so Latin text is rewritten in Arabic script first: acronyms
# (all caps, or mixed with digits) are spelled with English letter names, other words get a rough
# grapheme transliteration. Single Arabic letters used as initials ("ن.") are read by their names so
# the period does not end a sentence, a hyphen between a word and a number is not a minus sign, and
# dotted standard / version numbers ("802.11a", "1.2.3") are read part by part with "نقطة".
LETTER_NAMES = {"A": "إيه", "B": "بي", "C": "سي", "D": "دي", "E": "إي", "F": "إف", "G": "جي", "H": "إتش",
                "I": "آي", "J": "جاي", "K": "كي", "L": "إل", "M": "إم", "N": "إين", "O": "أو", "P": "بي",
                "Q": "كيو", "R": "آر", "S": "إس", "T": "تي", "U": "يو", "V": "في", "W": "دبليو", "X": "إكس",
                "Y": "واي", "Z": "زد"}
AR_LETTER_NAMES = {"ا": "ألف", "أ": "ألف", "إ": "ألف", "ب": "باء", "ت": "تاء", "ث": "ثاء", "ج": "جيم",
                   "ح": "حاء", "خ": "خاء", "د": "دال", "ذ": "ذال", "ر": "راء", "ز": "زاي", "س": "سين",
                   "ش": "شين", "ص": "صاد", "ض": "ضاد", "ط": "طاء", "ظ": "ظاء", "ع": "عين", "غ": "غين",
                   "ف": "فاء", "ق": "قاف", "ك": "كاف", "ل": "لام", "م": "ميم", "ن": "نون", "ه": "هاء",
                   "و": "واو", "ي": "ياء"}
_DIGRAPHS = [("sh", "ش"), ("ch", "تش"), ("th", "ث"), ("ph", "ف"), ("gh", "غ"), ("kh", "خ"), ("oo", "و"),
             ("ee", "ي"), ("ou", "و"), ("ck", "ك"), ("qu", "كو")]
_GRAPH = {"a": "ا", "b": "ب", "c": "ك", "d": "د", "e": "ي", "f": "ف", "g": "غ", "h": "ه", "i": "ي", "j": "ج",
          "k": "ك", "l": "ل", "m": "م", "n": "ن", "o": "و", "p": "ب", "q": "ك", "r": "ر", "s": "س", "t": "ت",
          "u": "و", "v": "ف", "w": "و", "x": "كس", "y": "ي", "z": "ز"}


def _spell(word):
    return " ".join(LETTER_NAMES[c] for c in word.upper() if c in LETTER_NAMES)


def _transliterate(word):
    w, out, i = word.lower(), [], 0
    while i < len(w):
        for a, b in _DIGRAPHS:
            if w.startswith(a, i):
                out.append(b); i += len(a); break
        else:
            c = w[i]; i += 1
            # word-internal short vowels are mostly unwritten in Arabic script; keep a/o/u/i/e only
            # word-initially (as alif / long vowel) or when doubled by the next letter
            if c == "e" and i == len(w) and len(w) > 2:
                continue                                 # silent final e
            if c in "aeiou" and 0 < i - 1 < len(w) - 1 and c in "ei":
                out.append("ي")
            elif c in "aeiou" and i == 1:
                out.append({"a": "ا", "e": "إ", "i": "إ", "o": "أو", "u": "أو"}[c])
            else:
                out.append(_GRAPH.get(c, ""))
    return "".join(out)


def _latin(m):
    pre, word = m.group(1), m.group(2)
    if re.fullmatch(r"[A-Z]{2,6}s?", word) or (any(ch.isdigit() for ch in word) and len(word) <= 8):
        body = _spell(word)
    elif len(word) == 1:
        body = LETTER_NAMES[word.upper()]
    else:
        body = _transliterate(word)
    return (f"{pre} " if pre else " ") + body + " "


_VERSION = re.compile(r"(?<![\d.])(\d+(?:[.]\d+)+)([A-Za-z]{1,2})?(?![\d])")


def _version(m):
    nums, suffix = m.group(1), m.group(2)
    if not suffix and nums.count(".") < 2:
        return m.group(0)                                # an ordinary decimal: left to _read
    out = " نقطة ".join(number_words(int(p)) for p in nums.split("."))
    return f" {out} {_spell(suffix)} " if suffix else f" {out} "


def normalize_text(text):
    text = text.translate(INDIC)
    # initials: a lone Arabic letter followed by a period ("ن. وين")
    text = re.sub(r"(?<![\w\u064B-\u0652])([\u0621-\u064A])\.(?=\s|$)",
                  lambda m: AR_LETTER_NAMES.get(m.group(1), m.group(1)), text)
    # a hyphen joining a word to a number is not a minus sign ("كوفيد-19")
    text = re.sub(r"(?<=[^\W\d_]{2})-(?=\d)", " ", text)
    # a hyphen between two numbers is a range ("5-10" -> "خمسة إلى عشرة"), not a minus sign
    text = re.sub(r"(?<=\d)\s?-\s?(?=\d)", " إلى ", text)
    text = _VERSION.sub(_version, text)
    # Latin words / acronyms, possibly glued to an Arabic proclitic ("لNPWS")
    text = re.sub(r"([\u0621-\u064A]{0,2})(?<![A-Za-z])([A-Za-z][A-Za-z0-9]*)", _latin, text)
    return text


def expand_numbers(text):
    return re.sub(r"[ \t]+", " ", _NUMBER.sub(_read, normalize_text(text))).strip()
