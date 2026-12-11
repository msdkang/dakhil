'use strict';

/* Categories, categorization rules and bank-category mapping. */

/* ---------------------------------------------------------------------
 * Categories
 * Spending categories have fixed colors (assigned in a fixed order so a
 * category keeps its color in every chart, whatever the filter).
 * ------------------------------------------------------------------- */
const PAYMENTS = 'payments and credits';
const EXCLUDE = 'exclude';
const OTHER = 'other';

const CATEGORY_COLORS = {
    'groceries': '#257de0',
    'food & drink': '#f47230',
    'shopping': '#00b894',
    'travel': '#f2a600',
    'bills': '#ee7fac',
    'health & wellness': '#008a17',
    'pet': '#6a4ce2',
    'other': '#9e9e9e',
    'payments and credits': '#ec4647',
    'exclude': '#c2c2c2',
};
const CATEGORY_LIST = Object.keys(CATEGORY_COLORS);
const SPENDING_CATEGORIES = CATEGORY_LIST.filter(c => c !== PAYMENTS && c !== EXCLUDE);
const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

/* ---------------------------------------------------------------------
 * Categorization rules
 *
 * Keywords are matched against a normalized description on WORD
 * boundaries (so "eat" no longer matches "Seattle", "fee" no longer
 * matches "coffee", "att" no longer matches "Matt"). A keyword ending
 * in "*" matches as a prefix ("restau*" matches "restaurant").
 *
 * Rules are checked in order, first match wins. `generic: true` rules
 * are weak signals: they are only used when the bank's own category
 * gives no answer.
 * ------------------------------------------------------------------- */
const RULES = [
    // --- payments & credits (specific phrases first) ---
    { sub: 'card payment', category: PAYMENTS, keywords: ['payment thank you', 'autopay', 'auto pay', 'automatic payment', 'online payment', 'mobile payment', 'payment received', 'epayment', 'ach pmt', 'online pymt', 'internet payment', 'payments and credits'] },
    { sub: 'rewards', category: PAYMENTS, keywords: ['cash back', 'cashback', 'statement credit', 'reward*', 'rebate*', 'award*'] },
    { sub: 'fees & interest', category: PAYMENTS, keywords: ['annual fee', 'annual membership fee', 'late fee', 'foreign transaction fee', 'interest charge*', 'finance charge', 'fees & adjustments'] },
    { sub: 'deposit', category: PAYMENTS, keywords: ['ach deposit', 'direct deposit', 'mobile deposit'] },

    // --- food delivery (before "uber") ---
    { sub: 'delivery', category: 'food & drink', keywords: ['uber eats', 'ubereats', 'doordash', 'dd doordash', 'grubhub', 'seamless', 'postmates', 'caviar'] },

    // --- streaming & subscriptions (before "amazon"/"apple") ---
    { sub: 'streaming', category: 'bills', keywords: ['netflix', 'hulu', 'hbo', 'hbo max', 'disney plus', 'disneyplus', 'spotify', 'apple.com bill', 'youtube premium', 'youtubepremium', 'google youtube', 'prime video', 'paramount', 'peacock', 'audible', 'sirius*', 'pandora'] },

    // --- groceries ---
    { sub: 'walmart', category: 'groceries', keywords: ['walmart', 'wal mart', 'wm supercenter', 'merchandise + walmard'] },
    { sub: 'whole foods', category: 'groceries', keywords: ['whole foods', 'wholefds'] },
    { sub: "trader joe's", category: 'groceries', keywords: ['trader joe*'] },
    { sub: 'costco', category: 'groceries', keywords: ['costco'] },
    { sub: 'aldi', category: 'groceries', keywords: ['aldi'] },
    { sub: 'wegmans', category: 'groceries', keywords: ['wegmans'] },
    { sub: 'save a lot', category: 'groceries', keywords: ['save a lot'] },
    { sub: 'wawa', category: 'groceries', keywords: ['wawa'] },
    { sub: 'net cost', category: 'groceries', keywords: ['net cost'] },
    { sub: 'supermarket', category: 'groceries', keywords: ['h mart', 'hmart', 'lidl', 'kroger', 'safeway', 'shoprite', 'stop & shop', 'giant', 'acme', 'publix', 'food lion', 'sprouts', "bj's wholesale", 'bjs wholesale', "sam's club", 'sams club', 'instacart', 'patel brothers', 'h e b', 'heb', 'harris teeter', 'weis', 'fresh market', 'freshdirect'] },

    // --- food & drink ---
    { sub: 'coffee shop', category: 'food & drink', keywords: ['starbucks', 'dunkin*', "peet's", 'peets', 'tim hortons', 'cafe', 'café', 'coffee', 'espresso', 'bubble tea', 'boba', 'tea house', 'teahouse'] },
    { sub: 'fast food', category: 'food & drink', keywords: ["mcdonald's", 'mcdonalds', 'burger king', "wendy's", 'wendys', 'chick fil a', 'chipotle', 'taco bell', 'subway', 'five guys', 'shake shack', 'popeyes', 'kfc', 'panera', "domino's", 'dominos', 'papa john*', 'pizza hut', 'wingstop', 'sweetgreen', 'cava', 'jersey mike*', 'qdoba', 'halal guys', 'panda express', 'in n out', 'arby*', 'sonic drive'] },
    { sub: 'bar', category: 'food & drink', keywords: ['bar', 'pub', 'brewing', 'brewery', 'beer', 'wine*', 'liquor*', 'liquer', 'spirits', 'tavern', 'taproom'] },
    { sub: 'dessert', category: 'food & drink', keywords: ['ice cream', 'bakery', 'donut*', 'doughnut*', 'dessert*', 'gelato', 'creamery', 'cold stone', 'baskin'] },
    { sub: 'restaurants', category: 'food & drink', keywords: ['tst', 'restau*', 'pizza*', 'pizzeria', 'grill', 'kitchen', 'diner', 'bistro', 'sushi', 'ramen', 'taqueria', 'steakhouse', 'bbq', 'deli', 'eatery', 'cantina', 'trattoria', 'kebab', 'shawarma', 'burger*', 'noodle*', 'thai', 'pho', 'tacos'] },

    // --- travel ---
    { sub: 'airline', category: 'travel', keywords: ['airline*', 'airways', 'delta air*', 'united air*', 'american air*', 'jetblue', 'southwest air*', 'spirit air*', 'frontier air*', 'alaska air*', 'lufthansa', 'emirates', 'qatar air*', 'turkish air*', 'klm', 'air france', 'british airways', 'air canada'] },
    { sub: 'hotel', category: 'travel', keywords: ['hotel*', 'inn', 'motel', 'resort', 'marriott', 'hilton', 'hyatt', 'sheraton', 'westin', 'airbnb', 'arbnb', 'vrbo', 'booking.com', 'hotels.com'] },
    { sub: 'booking & tickets', category: 'travel', keywords: ['expedia', 'priceline', 'kayak', 'ticket*', 'ticketmaster', 'stubhub', 'eventbrite', 'seatgeek'] },
    { sub: 'transportation', category: 'travel', keywords: ['uber', 'lyft', 'taxi', 'amtrak', 'nj transit', 'njt', 'septa', 'mta', 'path', 'greyhound', 'parking', 'parkmobile', 'park mobile', 'spothero', 'avis', 'hertz', 'enterprise rent*', 'budget rent*', 'national car', 'car rental', 'zipcar', 'citi bike', 'lime'] },
    { sub: 'entertainment', category: 'travel', keywords: ['cinema*', 'amc', 'regal', 'theater', 'theatre', 'museum', 'bowling', 'golf', 'concert', 'zoo', 'aquarium'] },

    // --- bills ---
    { sub: 'phone & internet', category: 'bills', keywords: ['verizon', 'at&t', 'att', 't mobile', 'tmobile', 'sprint', 'cricket', 'mint mobile', 'visible', 'comcast', 'xfinity', 'spectrum', 'optimum', 'fios', 'directv', 'dish network', 'internet', 'wireless', 'cable'] },
    { sub: 'utilities', category: 'bills', keywords: ['electric*', 'pse&g', 'pseg', 'con ed', 'coned', 'peco', 'pg&e', 'duke energy', 'national grid', 'water', 'sewer', 'trash', 'recycling', 'energy', 'utility', 'utilities'] },
    { sub: 'gas station', category: 'bills', keywords: ['shell', 'exxon*', 'mobil', 'bp', 'chevron', 'sunoco', 'citgo', 'valero', 'speedway', 'marathon petro*', 'gulf oil', 'quickchek', 'sheetz', 'racetrac', 'circle k', 'fuel', 'gas', 'gasoline', 'gas station'] },
    { sub: 'auto & insurance', category: 'bills', keywords: ['geico', 'progressive', 'state farm', 'allstate', 'liberty mutual', 'insurance', 'ez pass', 'ezpass', 'e zpass', 'e zpassnj', 'autozone', 'advance auto', 'pep boys', 'jiffy lube', 'valvoline', 'car wash', 'carwash', 'automotive', 'auto parts', 'car repair', 'car service', 'tire*', 'dmv', 'njmvc', 'mvc'] },
    { sub: 'home', category: 'bills', keywords: ['home depot', "lowe's", 'lowes', 'home improvement', 'ace hardware', 'hardware', 'menards'] },

    // --- health & wellness ---
    { sub: 'pharmacy', category: 'health & wellness', keywords: ['cvs', 'walgreens', 'rite aid', 'pharmacy', 'duane reade'] },
    { sub: 'fitness', category: 'health & wellness', keywords: ['gym', 'fitness', 'planet fitness', 'la fitness', 'equinox', 'peloton', 'yoga', 'crunch'] },
    { sub: 'health care', category: 'health & wellness', keywords: ['medical', 'clinic', 'hospital', 'dental', 'dentist', 'doctor', 'urgent care', 'optometr*', 'labcorp', 'lab corp', 'quest diag*', 'physician*', 'pediatric*', 'dermatolog*', 'health', 'wellness'] },

    // --- pet ---
    { sub: 'pet', category: 'pet', keywords: ['petco', 'petsmart', 'chewy', 'pet', 'pets', 'vet', 'veterinar*', 'animal hosp*', 'banfield', 'dog groom*', 'grooming'] },

    // --- shopping ---
    { sub: 'amazon', category: 'shopping', keywords: ['amazon', 'amzn'] },
    { sub: 'department & retail', category: 'shopping', keywords: ['target', 'best buy', 'homegoods', 'home goods', 'tj maxx', 'tjmaxx', 'marshalls', 'ross stores', "kohl's", 'kohls', "macy's", 'macys', 'nordstrom', 'old navy', 'gap', 'h&m', 'zara', 'uniqlo', 'ikea', 'etsy', 'ebay', 'shein', 'temu', 'apple store', 'sephora', 'ulta', 'dollar tree', 'five below', 'burlington', 'wayfair', 'bed bath'] },

    // --- weak / generic signals (used only when the bank category doesn't help) ---
    { sub: 'restaurants', category: 'food & drink', generic: true, keywords: ['food', 'food & drink', 'restaurants', 'eats'] },
    { sub: 'supermarket', category: 'groceries', generic: true, keywords: ['supermarket*', 'grocery', 'groceries', 'market'] },
    { sub: 'other shopping', category: 'shopping', generic: true, keywords: ['mall', 'thrift', 'store', 'shop', 'merchandise', 'outlet', 'boutique'] },
    { sub: 'home', category: 'bills', generic: true, keywords: ['home'] },
    { sub: 'auto & insurance', category: 'bills', generic: true, keywords: ['auto', 'car'] },
    { sub: 'bills & utilities', category: 'bills', generic: true, keywords: ['bill', 'services', 'service', 'phone', 'cell', 'cellular'] },
    { sub: 'health care', category: 'health & wellness', generic: true, keywords: ['care'] },
    { sub: 'card payment', category: PAYMENTS, generic: true, keywords: ['payment', 'credit', 'deposit', 'refund'] },
];

// Bank-provided category text -> our category (substring, checked in order).
const BANK_CATEGORY_MAP = [
    ['exclude', EXCLUDE],
    ['payment', PAYMENTS], ['credit', PAYMENTS], ['rebate', PAYMENTS], ['award', PAYMENTS],
    ['fees', PAYMENTS], ['interest', PAYMENTS], ['deposit', PAYMENTS],
    ['grocer', 'groceries'], ['supermarket', 'groceries'], ['warehouse club', 'groceries'], ['walmard', 'groceries'],
    ['restaurant', 'food & drink'], ['food', 'food & drink'], ['dining', 'food & drink'],
    ['pet', 'pet'],
    ['health', 'health & wellness'], ['medical', 'health & wellness'], ['pharmac', 'health & wellness'],
    ['gas', 'bills'], ['fuel', 'bills'], ['automotive', 'bills'],
    ['airline', 'travel'], ['hotel', 'travel'], ['lodging', 'travel'], ['travel', 'travel'],
    ['entertainment', 'travel'], ['gift', 'travel'], ['transportation', 'travel'], ['car rental', 'travel'],
    ['utilit', 'bills'], ['bill', 'bills'], ['communication', 'bills'], ['cable', 'bills'], ['home', 'bills'],
    ['personal', 'bills'], ['service', 'bills'], ['education', 'bills'], ['insurance', 'bills'], ['government', 'bills'],
    ['merchandise', 'shopping'], ['shopping', 'shopping'], ['department', 'shopping'], ['retail', 'shopping'], ['clothing', 'shopping'],
    ['other', OTHER],
];

