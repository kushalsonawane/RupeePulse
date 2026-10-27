/**
 * Categorization Engine
 * Maps merchant names and SMS keywords to spending categories.
 */

const CATEGORY_RULES = {
  food: [
    "swiggy", "zomato", "dominos", "domino", "pizza hut", "kfc", "mcdonald",
    "burger king", "subway", "haldiram", "blinkit", "dunzo", "zepto",
    "bigbasket", "grofers", "instamart", "starbucks", "cafe coffee day",
    "chaayos", "chai point", "fasoos", "box8", "freshmenu", "eatfit",
    "lunchbox", "rebel foods", "faasos", "oven story", "behrouz",
    "amul", "nestle", "milk", "grocery", "supermarket", "nature basket",
    "food", "restaurant", "canteen", "tiffin",
  ],
  travel: [
    "ola", "uber", "rapido", "meru", "savaari", "yatra", "irctc",
    "makemytrip", "goibibo", "cleartrip", "easemytrip", "redbus",
    "abhibus", "railyatri", "confirmtkt", "ixigo", "indigo", "air india",
    "spicejet", "vistara", "akasa", "go first", "metro", "bus", "auto",
    "cab", "parking", "toll", "fastag", "petrol", "bpcl", "indian oil",
    "hp fuel", "shell", "fuel",
  ],
  bills: [
    "airtel", "jio", "vodafone", "vodafone vi", "bsnl", "tata play", "dish tv",
    "sun direct", "d2h", "tata sky", "acts", "hathway", "electricity",
    "bescom", "msedcl", "bses", "tneb", "cesc", "water bill",
    "mahanagar gas", "indraprastha gas", "recharge", "broadband", "wifi",
    "internet", "landline", "insurance", "lic", "hdfc life", "sbi life",
    "bajaj allianz", "loan emi", "credit card bill", "mutual fund",
    "sip", "rent",
  ],
  shopping: [
    "amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho", "snapdeal",
    "tata cliq", "reliance", "shopify", "shopclues", "bewakoof",
    "decathlon", "adidas", "nike", "puma", "lifestyle", "westside",
    "pantaloons", "max fashion", "h&m", "zara", "uniqlo", "ikea",
    "croma", "vijay sales", "reliance digital", "apple", "samsung",
    "lenskart", "boat", "noise", "fastrack", "titan", "tanishq",
  ],
  entertainment: [
    "netflix", "amazon prime", "hotstar", "disney", "sonyliv", "zee5",
    "voot", "jio cinema", "mxplayer", "youtube premium", "spotify",
    "gaana", "jiosaavn", "wynk", "apple music", "bookmyshow",
    "pvr", "inox", "cinepolis", "paytm insider", "district", "lbb",
    "zomato live", "comedy", "event", "concert", "gaming", "steam",
    "xbox", "playstation", "google play games",
  ],
  fintech: [
    "fampay", "fi money", "jupiter", "onecard", "slice", "cred",
    "niyo", "uni card", "lazypay", "simpl", "paytm postpaid",
    "mobikwik", "freecharge",
  ],
};

export const categorize = (merchant = "", rawSms = "", customRules = []) => {
  const merchantLower = merchant.toLowerCase();
  const rawLower = rawSms.toLowerCase();

  // Helper: match whole word only (not substring of another word)
  const hasWord = (text, word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![a-z])${escaped}(?![a-z])`, "i").test(text);
  };

  // Check custom user-defined rules first (against merchant name only)
  for (const rule of customRules) {
    if (rule.keyword && merchantLower.includes(rule.keyword.toLowerCase())) {
      return rule.category;
    }
  }

  // Try matching merchant name first (more precise)
  for (const [category, keywords] of Object.entries(CATEGORY_RULES)) {
    for (const keyword of keywords) {
      if (hasWord(merchantLower, keyword)) {
        return category;
      }
    }
  }

  // Fall back to full SMS body scan (less precise, so use word boundaries)
  for (const [category, keywords] of Object.entries(CATEGORY_RULES)) {
    for (const keyword of keywords) {
      if (keyword.length >= 5 && hasWord(rawLower, keyword)) {
        return category;
      }
    }
  }

  return "others";
};

/**
 * Get all available categories as array
 */
export const getAllCategories = () => [
  "food", "travel", "bills", "shopping", "entertainment", "fintech", "others",
];
