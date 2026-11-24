"""
Read searches typed in Nepali script (D-081).

The rule parser (parser.py) reads English and romanized Nepali. Rather
than write a second set of rules, Devanagari text is first turned into
the words the parser already knows: Nepali digits become 0-9, and known
words (places, shoot types, services, BS months, money words) become
their English or romanized form. "पोखरामा बिहेको फोटोग्राफर" becomes
"pokharaमा weddingको photographer", which the parser reads as Kaski,
wedding, photographer. Nepali case endings (-मा "in", -को "of") can stay
attached, because the parser only needs the known word to be present.

Found by the AI audit (docs/ai/AUDIT.md): Devanagari searches returned
nothing. Words not in these lists are left as they are; add a word here
and an eval case together.
"""

import re

DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

# Nepali word -> the word the parser reads. Longer words are replaced
# first, so "फोटोग्राफर" isn't read as "फोटो" + "ग्राफर".
WORDS = {
    # Places: districts and big towns (D-015).
    "काठमाडौं": "kathmandu",
    "काठमाडौँ": "kathmandu",
    "काठमान्डु": "kathmandu",
    "ललितपुर": "lalitpur",
    "पाटन": "patan",
    "भक्तपुर": "bhaktapur",
    "नगरकोट": "nagarkot",
    "पोखरा": "pokhara",
    "कास्की": "kaski",
    "चितवन": "chitwan",
    "भरतपुर": "bharatpur",
    "सौराहा": "sauraha",
    "विराटनगर": "biratnagar",
    "बिराटनगर": "biratnagar",
    "मोरङ": "morang",
    "धरान": "dharan",
    "इटहरी": "itahari",
    "सुनसरी": "sunsari",
    "बुटवल": "butwal",
    "रुपन्देही": "rupandehi",
    "भैरहवा": "bhairahawa",
    "लुम्बिनी": "lumbini",
    "जनकपुर": "janakpur",
    "धनुषा": "dhanusha",
    "वीरगञ्ज": "birgunj",
    "बिरगञ्ज": "birgunj",
    "पर्सा": "parsa",
    "नेपालगञ्ज": "nepalgunj",
    "बाँके": "banke",
    "धनगढी": "dhangadhi",
    "कैलाली": "kailali",
    "हेटौंडा": "hetauda",
    "हेटौडा": "hetauda",
    "मकवानपुर": "makwanpur",
    "झापा": "jhapa",
    "दमक": "damak",
    "बिर्तामोड": "birtamod",
    "धुलिखेल": "dhulikhel",
    "बन्दीपुर": "bandipur",
    "तानसेन": "tansen",
    "पाल्पा": "palpa",
    "मुस्ताङ": "mustang",
    "इलाम": "ilam",
    "गोरखा": "gorkha",
    # Shoot types.
    "प्रि-वेडिङ": "pre-wedding",
    "प्रिवेडिङ": "pre-wedding",
    "बिहे": "wedding",
    "विवाह": "wedding",
    "बिबाह": "wedding",
    "सगाई": "engagement",
    "इन्गेजमेन्ट": "engagement",
    "पास्नी": "pasni",
    "व्रतबन्ध": "bratabandha",
    "ब्रतबन्ध": "bratabandha",
    "बर्तबन्ध": "bratabandha",
    "जन्मदिन": "birthday",
    "पोर्ट्रेट": "portrait",
    # Services.
    "फोटोग्राफर": "photographer",
    "फोटो": "photo",
    "भिडियोग्राफर": "videographer",
    "भिडियो": "video",
    "ड्रोन": "drone",
    "इन्फ्लुएन्सर": "influencer",
    "टिकटक": "tiktok",
    "रिल्स": "reels",
    "एडिटर": "editor",
    "सम्पादक": "editor",
    "स्टुडियो": "studio",
    # Money.
    "लाख": "lakh",
    "हजार": "hajar",
    "रुपैयाँ": "rs",
    "बजेट": "budget",
    # Order.
    "सस्तो": "cheap",
    "उत्कृष्ट": "best",
    # Bikram Sambat months (D-064).
    "बैशाख": "baisakh",
    "वैशाख": "baisakh",
    "जेठ": "jestha",
    "असार": "asar",
    "साउन": "shrawan",
    "श्रावण": "shrawan",
    "भदौ": "bhadra",
    "असोज": "ashwin",
    "कात्तिक": "kartik",
    "कार्तिक": "kartik",
    "मंसिर": "mangsir",
    "मङ्सिर": "mangsir",
    "पुस": "poush",
    "पौष": "poush",
    "माघ": "magh",
    "फागुन": "falgun",
    "चैत्र": "chaitra",
    "चैत": "chaitra",
    # Days.
    "पर्सि": "day after tomorrow",
    "भोलि": "tomorrow",
    "आज": "today",
}
_ORDERED = sorted(WORDS, key=len, reverse=True)

# "१ लाख भन्दा कम" (1 lakh less-than) puts the amount first; the parser
# expects "under 1 lakh". Likewise "भन्दा बढी" (more than).
AMOUNT = r"(\d[\d,.]*\s*(?:lakh|hajar|k)?)"
UNDER = re.compile(AMOUNT + r"\s*(?:भन्दा\s*(?:कम|तल|मुनि)|भित्र|सम्म)")
OVER = re.compile(AMOUNT + r"\s*भन्दा\s*(?:बढी|माथि)")

_DEVANAGARI = re.compile(r"[ऀ-ॿ]")


def normalize(text: str) -> str:
    """
    Turn known Nepali-script words and digits into the words the parser
    reads. Text with no Devanagari is returned unchanged.
    """
    if not _DEVANAGARI.search(text):
        return text
    text = text.translate(DIGITS)
    for word in _ORDERED:
        # Spaces around the replacement keep it a separate word for the
        # parser even when Nepali endings are attached ("पोखरामा").
        text = text.replace(word, f" {WORDS[word]} ")
    text = UNDER.sub(r"under \1", text)
    text = OVER.sub(r"over \1", text)
    return " ".join(text.split())
