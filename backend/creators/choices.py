"""
Fixed lists used by creator profiles: Nepal's districts and common languages.

Why fixed lists instead of free text (D-015): search filters by district,
and free text would split one place into many spellings ("Kathmandu",
"KTM", "kathmandu valley"), so a client searching one would miss the others.
"""

# Nepal's 77 districts, grouped by province (Constitution of Nepal, 2015).
# Grouping makes the admin and web dropdowns easier to scan.
DISTRICTS_BY_PROVINCE: dict[str, list[str]] = {
    "Koshi": [
        "Bhojpur",
        "Dhankuta",
        "Ilam",
        "Jhapa",
        "Khotang",
        "Morang",
        "Okhaldhunga",
        "Panchthar",
        "Sankhuwasabha",
        "Solukhumbu",
        "Sunsari",
        "Taplejung",
        "Terhathum",
        "Udayapur",
    ],
    "Madhesh": [
        "Bara",
        "Dhanusha",
        "Mahottari",
        "Parsa",
        "Rautahat",
        "Saptari",
        "Sarlahi",
        "Siraha",
    ],
    "Bagmati": [
        "Bhaktapur",
        "Chitwan",
        "Dhading",
        "Dolakha",
        "Kathmandu",
        "Kavrepalanchok",
        "Lalitpur",
        "Makwanpur",
        "Nuwakot",
        "Ramechhap",
        "Rasuwa",
        "Sindhuli",
        "Sindhupalchok",
    ],
    "Gandaki": [
        "Baglung",
        "Gorkha",
        "Kaski",
        "Lamjung",
        "Manang",
        "Mustang",
        "Myagdi",
        "Nawalpur",
        "Parbat",
        "Syangja",
        "Tanahun",
    ],
    "Lumbini": [
        "Arghakhanchi",
        "Banke",
        "Bardiya",
        "Dang",
        "Gulmi",
        "Kapilvastu",
        "Palpa",
        "Parasi",
        "Pyuthan",
        "Rolpa",
        "Rukum East",
        "Rupandehi",
    ],
    "Karnali": [
        "Dailekh",
        "Dolpa",
        "Humla",
        "Jajarkot",
        "Jumla",
        "Kalikot",
        "Mugu",
        "Rukum West",
        "Salyan",
        "Surkhet",
    ],
    "Sudurpashchim": [
        "Achham",
        "Baitadi",
        "Bajhang",
        "Bajura",
        "Dadeldhura",
        "Darchula",
        "Doti",
        "Kailali",
        "Kanchanpur",
    ],
}

# Django "grouped choices": [(group label, [(value, label), ...]), ...].
DISTRICT_CHOICES = [
    (province, [(district, district) for district in districts])
    for province, districts in DISTRICTS_BY_PROVINCE.items()
]

# Languages a creator can work in. Clients often need someone who speaks
# the family's language at a wedding or ceremony.
LANGUAGE_CHOICES = [
    ("nepali", "Nepali"),
    ("english", "English"),
    ("hindi", "Hindi"),
    ("maithili", "Maithili"),
    ("bhojpuri", "Bhojpuri"),
    ("tharu", "Tharu"),
    ("tamang", "Tamang"),
    ("newari", "Nepal Bhasa (Newari)"),
    ("magar", "Magar"),
    ("gurung", "Gurung"),
    ("sherpa", "Sherpa"),
    ("rai", "Rai"),
    ("limbu", "Limbu"),
    ("doteli", "Doteli"),
]


# D-070: what an influencer or content creator makes content about, so a
# restaurant can find food creators and a hotel travel creators.
NICHE_CHOICES: list[tuple[str, str]] = [
    ("food", "Food and restaurants"),
    ("travel", "Travel and hotels"),
    ("reviews", "Product reviews"),
    ("tech", "Tech and gadgets"),
    ("fashion", "Fashion"),
    ("beauty", "Beauty and skincare"),
    ("fitness", "Fitness and health"),
    ("lifestyle", "Lifestyle and vlogs"),
    ("comedy", "Comedy and entertainment"),
    ("music", "Music and dance"),
    ("education", "Education"),
    ("automotive", "Cars and bikes"),
    ("real_estate", "Real estate and interiors"),
    ("events", "Events and nightlife"),
]

# D-070: the kinds of business that hire creators, for client accounts.
BUSINESS_TYPE_CHOICES: list[tuple[str, str]] = [
    ("restaurant", "Restaurant or cafe"),
    ("hotel", "Hotel, resort or homestay"),
    ("retail", "Shop or brand"),
    ("salon", "Salon, spa or beauty"),
    ("fitness", "Gym or fitness"),
    ("real_estate", "Real estate"),
    ("events", "Events or venue"),
    ("education", "School or institute"),
    ("health", "Clinic or health"),
    ("tech", "Tech or app"),
    ("travel", "Travel or trekking agency"),
    ("other", "Other business"),
]
