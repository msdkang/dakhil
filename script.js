const currentDate = new Date();
const sixMonthsAgo = new Date(currentDate.getFullYear(), currentDate.getMonth() - 6, 1);
const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
const formattedFirstDayOfMonth = firstDayOfMonth.toISOString().split('T')[0];
document.getElementById("startDate").value = sixMonthsAgo.toISOString().split('T')[0];
document.getElementById("updateMonth").value = formattedFirstDayOfMonth.substring(0, 7);
document.getElementById("endDate").value = currentDate.toISOString().split('T')[0];

const SUBCATEGORIES = {
    'walmart': {
        'keywords': ['merchandise + walmard',
            'wal-mart',
            'walmart',
        ],
        'category': 'groceries',
    },
    'whole foods': {
        'keywords': ['wholefds',
            'whole foods',
        ],
        'category': 'groceries',
    },
    'whole foods': {
        'keywords': ['wholefds',
            'whole foods',
        ],
        'category': 'groceries',
    },
    'save a lot': {
        'keywords': ['save a lot'],
        'category': 'groceries'
    },
    'wawa': {
        'keywords': ['wawa'],
        'category': 'groceries'
    },
    'net cost': {
        'keywords': ['net cost'],
        'category': 'groceries'
    },
    'trader joe': {
        'keywords': ['trader joe'],
        'category': 'groceries'
    },
    'aldi': {
        'keywords': ['aldi'],
        'category': 'groceries'
    },
    'costco': {
        'keywords': ['costco'],
        'category': 'groceries'
    },
    'wegmans': {
        'keywords': ['wegmans'],
        'category': 'groceries'
    },
    'supermarket': {
        'keywords': ['supermarkets',
            'grocery', 'supermarket', 'market'],
        'category': 'groceries'
    },
    'restaurants': {
        'keywords': ['food & drink', 'restaurants',
            'food',
            'restaurant',
            'pizza',
            'grill',
            'eat',
            'restau',
        ],
        'category': 'food & drink',
    },
    'coffeshop': {
        'keywords': ['starbucks',
            'dunkin',
            'cafe',
            'ice cream',
            'coffee',
            'tea'],
        'category': 'food & drink',
    },
    'bar': {
        'keywords': [' bar ',
            'brewing',
            'beer',
            'liquer',
        ],
        'category': 'food & drink',
    },
    'amazon': {
        'keywords': ['amazon', 'amzn'],
        'category': 'shopping',
    },
    'mall': {
        'keywords': ['mall'],
        'category': 'shopping',
    },
    'other shopping': {
        'keywords': ['merchandise', 'thrift', 'store'],
        'category': 'shopping',
    },
    'hotel': {
        'keywords': ['hotel', 'inn', 'arbnb'],
        'category': 'travel',
    },
    'ticket': {
        'keywords': ['ticket', 'expedia'],
        'category': 'travel',
    },
    'transportation': {
        'keywords': ['uber', 'lyft', 'avis', 'parking', 'car rental', 'hertz'],
        'category': 'travel',
    },
    'home': {
        'keywords': ['home', 'home improvement'],
        'category': 'bills',
    },
    'gas': {
        'keywords': ['gas', 'gasoline'],
        'category': 'bills',
    },
    'auto': {
        'keywords': ['automotive', 'auto', 'ez pass', 'insurance', 'car', 'auto', 'autozone', 'carwash', 'car wash',
            'auto parts', 'car parts', 'car repair', 'car service', 'car insurance'],
        'category': 'bills',
    },
    'bills & utilities': {
        'keywords': ['bill', 'services',
            'cricket', 'hulu', 'netflix', 'hbo', 'att', 'verizon', 'sprint', 't-mobile', 'comcast', 'xfinity', 'directv', 'dish', 'cable', 'internet', 'phone', 'cell', 'cellular', 'electric', 'water', 'sewer', 'trash', 'recycling'],
        'category': 'bills',
    },
    'pharmacy': {
        'keywords': ['cvs', 'pharmacy', 'walgreens'],
        'category': 'health & wellness',
    },
    'health care': {
        'keywords': ['health', 'care', 'wellness', 'medical'],
        'category': 'health & wellness',
    },
    'deposit': {
        'keywords': ['payments and credits', 'ach deposit internet', 'payment', 'deposit'],
        'category': 'payments and credits',
    },
    'reward': {
        'keywords': ['reward', 'credit', 'award'],
        'category': 'payments and credits',
    },
    'fees': {
        'keywords': ['fees & adjustments', 'fee'],
        'category': 'payments and credits',
    },
    'pet': {
        'keywords': ['pet', 'dog', 'vet'],
        'category': 'pet',
    },
    'other': {
        'keywords': [],
        'category': 'other',
    },
    'exclude': {
        'keywords': [],
        'category': 'exclude',
    },

}

const categories = {
    'groceries': {
        'sub_categories': ['groceries', 'supermarkets',
            'merchandise + walmard'],
        'keywords': ['wal-mart',
            'walmart',
            'wholefds',
            'save a lot',
            'wawa',
            'net cost',
            'trader joe',
            'aldi',
            'grocery',
            'supermarket',
            'costco',
            'wegmans',
            'market']
    },
    'food & drink': {
        'sub_categories': ['food & drink', 'restaurants'],
        'keywords': [
            'food', ' bar ',
            'restaurant',
            'starbucks',
            'pizza',
            'grill',
            'eat',
            'dunkin',
            'cafe',
            'brewing',
            'beer',
            'liquer',
            'restau'
        ]
    },
    'shopping': {
        'sub_categories': ['shopping', 'merchandise'],
        'keywords': ['amazon', 'amzn', 'merchandise', 'mall', 'thrift', 'store']
    },
    'travel': {
        'sub_categories': ['travel', 'travel/ entertainment',
            'entertainment', 'gifts & donations'],
        'keywords': ['travel', 'hotel', 'inn', 'arbnb', 'expedia',
            'ticket', 'uber', 'avis', 'parking']
    },
    'bills': {
        'sub_categories': ['bills & utilities', 'personal',
            'services', 'automotive', 'home', 'home improvement',
            'gas', 'gasoline'
        ], 'keywords': ['bill', 'services', 'gas', 'home', 'automotive',
            'cricket', 'hulu', 'auto', 'ez pass', 'insurance']
    },
    'health & wellness': {
        'sub_categories': ['health & wellness',
            'business services-health care services', 'medical services'],
        'keywords': ['health', 'care', 'wellness', 'medical', 'cvs',
            'pharmacy', 'walgreens']
    },
    'payments and credits': {
        'sub_categories': ['payments and credits', 'ach deposit internet',
            'fees & adjustments', 'undefined', 'awards and rebate credits'],
        'keywords': ['payment', 'reward', 'credit', 'award', 'deposit']
    },
    'pet': {
        'sub_categories': ['pet'],
        'keywords': ['pet', 'dog', 'vet']
    },
    'other': {
        'sub_categories': ['other'],
        'keywords': []
    },
    'exclude': {
        'sub_categories': ['exclude'],
        'keywords': []
    }

}

const templates = {
    'template': {
        'mapper': {
            'Post Date': 'Post Date',
            'Month': 'Month',
            'Description': 'Description',
            'Category': 'Category',
            'Merchant': 'Merchant',
            'Card': 'Card',
            'Card Holder': 'Card Holder',
            'Amount': 'Amount'
        },
        'columns': [
            'id',
            'Post Date',
            'Month',
            'Description',
            'Category',
            'Merchant',
            'Card',
            'Card Holder',
            'Amount',
            'filename'
        ],
        'costSign': 1
    },
    'Chase': {
        'mapper': {
            "Post Date": "Post Date",
            'Description': 'Description',
            "Category": 'Category',
            "Amount": 'Amount'
        },
        'columns': [
            "Transaction Date",
            "Post Date",
            "Description",
            "Category",
            "Type",
            'Amount'],
        'costSign': -1
    },
    'Bank of America': {
        'mapper': {
            "Posted Date": "Post Date",
            'Payee': 'Description',
            "Amount": 'Amount'
        },
        'columns': [
            "Posted Date",
            "Reference Number",
            "Payee",
            "Address",
            "Amount"],
        'costSign': -1
    },
    'Amex': {
        'mapper': {
            "Date": "Post Date",
            'Description': 'Description',
            "Category": 'Category',
            "Amount": 'Amount'
        },
        'columns': [
            "Date",
            "Description",
            "Card Member",
            "Account #",
            "Amount"],
        'costSign': 1
    },
    'Discover': {
        'mapper': {
            "Post Date": "Post Date",
            'Description': 'Description',
            "Category": 'Category',
            "Amount": 'Amount'
        },
        'columns': [
            "Trans. Date",
            "Post Date",
            "Description",
            "Amount",
            "Category"
        ],
        'costSign': 1
    },
    "Apple Card": {
        'mapper': {
            "Transaction Date": "Post Date",
            'Description': 'Description',
            "Category": 'Category',
            "Amount (USD)": 'Amount'
        },
        'columns': [
            "Transaction Date",
            "Clearing Date",
            "Description",
            "Merchant",
            "Category",
            "Type",
            'Amount (USD)',
            "Purchased By"],
        'costSign': +1
    }
};
const USERS = ['Masood', 'Hamide'];
const BANKS = Object.keys(templates).filter(key => key !== 'template');

var jsonData = [];
var jsonAllData = [];
document.getElementById('summaryCategory').innerHTML = '<option value="all" selected>all</option>'; // Clear existing options
document.getElementById('updateCategoryDropDown').innerHTML = '<option value="all" selected>all</option>';
document.getElementById('categoryDropDownForChart').innerHTML = ''; // Clear existing options
Object.keys(categories).forEach(key => {
    const option = document.createElement('option');
    option.value = key;
    option.text = key;
    document.getElementById('summaryCategory').appendChild(option);
    document.getElementById('updateCategoryDropDown').appendChild(option.cloneNode(true));
    document.getElementById('categoryDropDownForChart').appendChild(option.cloneNode(true));
});

document.getElementById('updateBankDropDown').innerHTML = '<option value="all" selected>all</option>'; // Clear existing options
document.getElementById('summaryCard').innerHTML = '<option value="all" selected>all</option>'; // Clear existing options
document.getElementById('userDropDown').innerHTML = '<option value="template">template</option>'; // Clear existing options
BANKS.forEach(bank => {
    const option = document.createElement('option');
    option.value = bank;
    option.text = bank;
    document.getElementById('updateBankDropDown').appendChild(option);
    document.getElementById('bankDropDown').appendChild(option.cloneNode(true));
    document.getElementById('summaryCard').appendChild(option.cloneNode(true));
});


document.getElementById('updateUserDropDown').innerHTML = '<option value="all" selected>all</option>'; // Clear existing options
document.getElementById('userDropDown').innerHTML = ''; // Clear existing options
document.getElementById('summaryCardHolder').innerHTML = '<option value="all" selected>all</option>'; // Clear existing options
USERS.forEach(user => {
    const option = document.createElement('option');
    option.value = user;
    option.text = user;
    document.getElementById('updateUserDropDown').appendChild(option);
    document.getElementById('userDropDown').appendChild(option.cloneNode(true));
    document.getElementById('summaryCardHolder').appendChild(option.cloneNode(true));
});


function containsWords(text, words) {
    const lowercaseText = text.toLowerCase();
    for (let i = 0; i < words.length; i++) {
        if (lowercaseText.includes(words[i])) {
            return true;
        }
    }
    return false;
}
function aggCategories(category) {
    for (let i = 0; i < Object.keys(categories).length; i++) {
        const key = Object.keys(categories)[i];
        const value = categories[key].sub_categories;
        if (value.indexOf(category) != -1) {
            return key;
        }
    }
    return 'other';
}

function findCategories(description) {
    for (let i = 0; i < Object.keys(categories).length; i++) {
        const key = Object.keys(categories)[i];
        const value = categories[key].keywords;
        if (containsWords(String(description).toLowerCase(),
            value)) {
            return key;
        }
    }
    return 'other';
}

function findSubCategories(description) {
    for (let i = 0; i < Object.keys(SUBCATEGORIES).length; i++) {
        const key = Object.keys(SUBCATEGORIES)[i];
        const value = SUBCATEGORIES[key].keywords;
        if (containsWords(String(description).toLowerCase(),
            value)) {
            return key;
        }
    }
    return '';
}

function findMerchant(str) {
    if (str === null ||
        str === undefined ||
        typeof str !== 'string' ||
        /^\s*$/.test(str)) {
        return '';
    }
    str = str.replace(/\d/g, '');

    const parts = str.split(/[^\w']+/, 3);
    const stopWords = [
        'a', 'about', 'above', 'after', 'again', 'all', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'because',
        'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'can', 'did', 'do', 'does', 'doing', 'down',
        'during', 'each', 'few', 'for', 'from', 'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers',
        'herself', 'him', 'himself', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me',
        'more', 'most', 'my', 'myself', 'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our',
        'ours', 'ourselves', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that',
        'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through',
        'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while',
        'who', 'whom', 'why', 'will', 'with', 'you', 'your', 'yours', 'yourself', 'yourselves'
    ];

    const filteredParts = parts.map(part => part.replace(/\d/g, '').toLowerCase())
        .filter(part => !stopWords.includes(part))
        .filter(part => part.length > 1);


    const capitalizedParts = filteredParts.map(part =>
        part.charAt(0).toUpperCase() + part.slice(1).toLowerCase());
    const result = capitalizedParts.slice(0, 3).join(' ');
    return result;
}

function loadJSONFromLocalStorage() {
    const jsonData = localStorage.getItem('json_database');

    // Check if JSON data exists in local storage
    if (jsonData) {
        return JSON.parse(jsonData);
    } else {
        return [];
    }
}
function saveJSONToLocalStorage() {
    if (!confirm('This will overwrite the existing data. Are you sure?')) {
        return;
    }
    localStorage.setItem('json_database', JSON.stringify(jsonAllData));
    refreshPage();
}

function deleteData() {
    jsonAllData = [];
    summary();
}
window.onload = function () {
    jsonAllData = loadJSONFromLocalStorage();

    if (jsonAllData) {
        summary();
    }
};


document.getElementById('bankDropDown').addEventListener('change', function () {
    selectedBank = this.value;
});
document.getElementById('fileInput').addEventListener('change', function (e) {
    preLoad();
});

function parseExcel(contents) {
    const workbook = XLSX.read(contents, { type: 'binary' });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
    return json.filter(row => row.length > 0)
}

function findBank(columns) {
    let bank = null;
    Object.keys(templates).forEach(key => {
        if (templates[key].columns.every(col => columns.includes(col))) {
            bank = key;
        }
    });
    if (bank === 'template') {
        document.getElementById('isTemplateInput').checked = true;
        document.getElementById('bankDropDown').disabled = true;
        document.getElementById('userDropDown').disabled = true;
        return bank;
    }
    document.getElementById('isTemplateInput').checked = false;
    document.getElementById('bankDropDown').disabled = false;
    document.getElementById('userDropDown').disabled = false;
    document.getElementById('bankDropDown').value = bank;
    return bank;
}

function dateConvertor(excelDate) {
    if (typeof excelDate === 'number' && !isNaN(excelDate)) {
        const jsDate = new Date((excelDate - (25567 + 1)) * 86400 * 1000);
        return jsDate;
    }
    const jsDate = new Date(excelDate);
    return jsDate;
}

function dateToString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateString = `${year}-${month}-${day}`;

    return dateString;
}

function dateToMonthYearString(str) {
    const date = new Date(str);
    date.setDate(date.getDate() + 1);
    return date.toLocaleString('en-US', { month: 'short', year: 'numeric' });
}

function convertToJson(json) {
    const isTemplate = document.getElementById('isTemplateInput').checked;
    if (isTemplate) {
        const columns = templates['template'].columns;
        json.shift();
        json = json.map(row => {
            const obj = {};
            columns.forEach((col, index) => {
                if (col === 'Post Date')
                    obj[col] = dateToString(dateConvertor(row[index]));
                else if (col === 'Month') {
                    var i = columns.indexOf('Post Date');
                    var d = dateConvertor(row[i]);
                    var dd = new Date(d.getFullYear(), d.getMonth(), 1);
                    obj[col] = dateToString(dd);
                }
                else
                    obj[col] = row[index];
            });
            return obj;
        });
        return json;
    }
    selectedBank = document.getElementById('bankDropDown').value;
    card_holder = document.getElementById('userDropDown').value;
    var columns = json[0];
    var rowCounter = 0;
    var fileName = document.getElementById('fileInput').files[0].name;
    var jdata = json.slice(1).map(function (row) {
        rowCounter++;
        var obj = {
            "id": rowCounter,
            "Post Date": null,
            "Month": null,
            'Description': '',
            "Category": '',
            'Merchant': '',
            'Card': selectedBank,
            'Card Holder': card_holder,
            "Amount": 0,
            "filename": fileName
        };
        for (let i = 0; i < columns.length; i++) {
            if (columns[i] in templates[selectedBank].mapper) {
                col = templates[selectedBank].mapper[columns[i]]
                obj[col] = row[i]
            }
        }
        obj['Amount'] = templates[selectedBank].costSign * obj['Amount'];
        const date = dateConvertor(obj['Post Date']);
        obj['Post Date'] = dateToString(date);
        const month = new Date(date.getFullYear(), date.getMonth(), 1);
        obj['Month'] = dateToString(month);

        const subCategory = findSubCategories(
            String(obj['Category']).toLowerCase() + ' ' +
            String(obj['Description']).toLowerCase() + ' ' +
            String(obj['Merchant']).toLowerCase());
        obj['Sub Category'] = subCategory;

        let category = findCategories(
            String(obj['Description']).toLowerCase());
        if (category == 'other') {
            category = aggCategories(
                String(obj['Category']).toLowerCase());
        }
        obj['Category'] = category;
        obj['Merchant'] = findMerchant(obj['Description']);

        return obj;
    });
    return jdata;
}

function displayTableInPages(data, tableId, rowsPerPage = 20) {
    const tableContainer = document.getElementById(tableId);
    let currentPage = 1;
    const totalPages = Math.ceil(data.length / rowsPerPage);
    function renderTable(page) {
        let tableHtml = '<table><thead><tr>';

        // Add headers
        if (data && data.length > 0) {
            Object.keys(data[0]).forEach(function (header) {
                tableHtml += '<th>' + header + '</th>';
            });
        }

        tableHtml += '</tr></thead><tbody>';

        // Add rows for the current page
        const start = (page - 1) * rowsPerPage;
        const end = Math.min(start + rowsPerPage, data.length);
        for (let i = start; i < end; i++) {
            tableHtml += '<tr>';
            Object.values(data[i]).forEach(function (value) {
                tableHtml += '<td>' + value + '</td>';
            });
            tableHtml += '</tr>';
        }

        tableHtml += '</tbody></table>';

        // Output the table HTML to the HTML
        tableContainer.innerHTML = tableHtml;

        // Add pagination controls
        let paginationHtml = '<div class="pagination">';
        paginationHtml += `<span>Page ${page} of ${totalPages} </span>`;
        paginationHtml += `<button class="page-btn" data-page="${1}">1</button>`;
        if (page > 5) {
            paginationHtml += `<button class="page-btn" data-page="${page - 5}"><<</button>`;
        }
        if (page > 1) {
            paginationHtml += `<button class="page-btn" data-page="${page - 1}"><</button>`;
        }
        if (page < totalPages) {
            paginationHtml += `<button class="page-btn" data-page="${page + 1}">></button>`;
        }
        if (totalPages - page > 5) {
            paginationHtml += `<button class="page-btn" data-page="${page + 5}">>></button>`;
        }
        paginationHtml += `<button class="page-btn" data-page="${totalPages}">${totalPages}</button>`;
        paginationHtml += '</div>';

        tableContainer.innerHTML += paginationHtml;

        // Add event listeners to pagination buttons
        document.querySelectorAll('.page-btn').forEach(button => {
            button.addEventListener('click', function () {
                renderTable(parseInt(this.getAttribute('data-page')));
            });
        });
    }

    renderTable(currentPage);
}

function displayTable(data, table_id) {

    var tableHtml = '<table style="width: 100%; table-layout: fixed; word-wrap: break-word;"><thead><tr>';
    // Add headers
    if (data && data.length > 0) {
        Object.keys(data[0]).forEach(function (header) {
            tableHtml += '<th>' + header + '</th>';
        });
    }

    tableHtml += '</tr></thead><tbody>';

    // Add rows
    data.forEach(function (row) {
        tableHtml += '<tr>';
        Object.values(row).forEach(function (value) {
            tableHtml += '<td>' + value + '</td>';
        });
        tableHtml += '</tr>';
    });

    tableHtml += '</tbody></table>';

    // Output the table HTML to the HTML
    document.getElementById(table_id).innerHTML = tableHtml;
}

function groupBy(array, keys, columns, isNumeric = true) {
    return array.reduce((result, currentValue) => {
        var groupKey = [];
        for (let i = 0; i < keys.length; i++) {
            groupKey.push(currentValue[keys[i]]);
        }
        groupKey = JSON.stringify(groupKey);
        if (!result[groupKey]) {
            var obj = { count: 0 };
            if (isNumeric) {
                obj = { count: 0, sum: 0, max: -Infinity, min: Infinity, mean: 0 };
            }
            if (!result[groupKey]) {
                var objs = {}
                for (let i = 0; i < columns.length; i++) {
                    objs[columns[i]] = obj;
                }
                result[groupKey] = objs;
            }
        }
        for (let i = 0; i < columns.length; i++) {
            result[groupKey][columns[i]].count++;
            if (isNumeric) {
                const value = currentValue[columns[i]];
                result[groupKey][columns[i]].sum += value;
                result[groupKey][columns[i]].max = Math.max(
                    result[groupKey][columns[i]].max, value);
                result[groupKey][columns[i]].min = Math.min(
                    result[groupKey][columns[i]].min, value);
                result[groupKey][columns[i]].mean =
                    result[groupKey][columns[i]].sum /
                    result[groupKey][columns[i]].count;
            }
        }
        return result;
    }, {});
}

function summaryFiles() {
    const fileSum = groupBy(jsonAllData, ['filename'], ['Amount']);
    const ul = document.getElementById("fileList");
    ul.innerHTML = '';
    Object.keys(fileSum).forEach(key => {
        const row = fileSum[key].Amount;
        const filename = JSON.parse(key)[0];
        const li = document.createElement("li");
        li.setAttribute('style', 'grid-template-columns: 4fr 1fr 1fr;padding: 0 5px;');
        li.innerHTML = `
            <p class="bold">${filename}</p>
            <p class="gray">${row.count} transactions</p>
            <p class="bold">$${row.sum.toFixed(2)}</p>
        `;
        ul.appendChild(li);
    });
}
function getRandomColor(alpha, seed) {
    const colors = [
        [63, 81, 181],      // Deep Blue
        [255, 152, 0],      // Orange
        [33, 150, 243],     // Blue
        [76, 175, 80],      // Green
        [244, 67, 54],      // Red
        [0, 188, 212],      // Cyan
        [158, 158, 158],    // Medium Gray
        [255, 23, 68],      // Light Red
        [255, 193, 7],      // Yellow
        [142, 36, 170],     // Light Purple
        [0, 77, 64],        // Dark Green
        [255, 152, 0],      // Light Orange
        [96, 125, 139],     // Blue Grey
        [233, 30, 99],      // Pink
        [205, 220, 57]      // Lime
    ];
    Math.seed = seed;
    var red = Math.floor(Math.random() * 256);
    var green = Math.floor(Math.random() * 256);
    var blue = Math.floor(Math.random() * 256);

    if (seed < colors.length) {
        red = colors[seed][0];
        green = colors[seed][1];
        blue = colors[seed][2];
    }
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
var myStackChart;
var myMonthlyExpensesChart;
var myBankPieChart;
var myCategoryPieChart;
var mySubCategoryBarChart;

function updateTiles() {
    let totalCost = 0;
    let totalPayments = 0;
    let totalExluded = 0;
    jsonData.forEach(row => {
        if (row.Category != 'payments and credits') {
            totalCost += row.Amount;
            if (row.Category == 'exclude')
                totalExluded += row.Amount;
        }
        else {
            totalPayments += -1 * row.Amount;
        }
    });
    document.getElementById('total-cost').innerHTML = totalCost.toFixed(2) + ' $';

    const maxDate = new Date(Math.max.apply(null, jsonData.map(row => new Date(row['Post Date']))));
    const minDate = new Date(Math.min.apply(null, jsonData.map(row => new Date(row['Post Date']))));
    const nMonths = (maxDate - minDate) / (1000 * 60 * 60 * 24) / 30;
    document.getElementById('monthly-cost').innerHTML = (totalCost / nMonths).toFixed(2) + ' $';
    document.getElementById('total-payment').innerHTML = totalPayments.toFixed(2) + ' $';
    document.getElementById('monthly-payment').innerHTML = (totalPayments / nMonths).toFixed(2) + ' $';
    document.getElementById('monthly-cost-sub').innerHTML = ((totalCost - totalExluded) / nMonths).toFixed(2) + ' $';
    document.getElementById('total-cost-sub').innerHTML = 'filter excluded: ' + (totalCost - totalExluded).toFixed(2) + ' $';
    document.getElementById('total-payment-sub').innerHTML = (totalPayments - totalExluded).toFixed(2) + ' $';
    document.getElementById('monthly-payment-sub').innerHTML = ((totalPayments - totalExluded) / nMonths).toFixed(2) + ' $';

}

function summaryTable() {
    var purchasesOnly = jsonData.filter(row => row.Category != 'payments and credits');
    var paymentsOnly = jsonData.filter(row => row.Category == 'payments and credits');

    const temp = groupBy(purchasesOnly, ['Month'], ['Amount']);
    const temp2 = groupBy(paymentsOnly, ['Month'], ['Amount']);
    // Sort based on 'Month'
    const monthlySum = Object.keys(temp).sort((a, b) => new Date(JSON.parse(a)[0]) - new Date(JSON.parse(b)[0])).reduce((acc, key) => {
        acc[key] = temp[key];
        return acc;
    }, {});

    const monthlyPayments = Object.keys(temp2).sort((a, b) => new Date(JSON.parse(a)[0]) - new Date(JSON.parse(b)[0])).reduce((acc, key) => {
        acc[key] = temp2[key];
        return acc;
    }, {});
    const monthlyLabels = Object.keys(monthlySum).map(key =>
        dateToMonthYearString(JSON.parse(key)[0]));


    const monthlyData = Object.values(monthlySum).map(row => row.Amount.sum);
    const monthlyPaymentData = Object.keys(monthlySum).map(key => {
        if (key in monthlyPayments)
            return -1 * monthlyPayments[key].Amount.sum;
    });

    const monthlyExpensesData = {
        labels: monthlyLabels,
        datasets: [{
            label: 'Expenses',
            data: monthlyData,
            backgroundColor: getRandomColor(0.5, 0),
            borderColor: getRandomColor(0.5, 0),
            fill: false
        },
        {
            label: 'Payments',
            data: monthlyPaymentData,
            backgroundColor: getRandomColor(0.5, 1),
            borderColor: getRandomColor(0.5, 1),
            fill: false
        }]
    };

    if (myMonthlyExpensesChart) {
        myMonthlyExpensesChart.destroy();
    }

    const monthlyExpensesCtx = document.getElementById('monthlyExpenseChart').getContext('2d');
    myMonthlyExpensesChart = new Chart(monthlyExpensesCtx, {
        type: 'line',
        data: monthlyExpensesData,
        options: {
            responsive: true,
            plugins: {
                title: {
                    display: true,
                    text: 'Monthly Expenses vs Payments'
                },
                legend: {
                    position: 'right'
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    grid: {
                        display: false
                    }
                }
            }
        }
    });

    // average monthly spending per category
    const catSum = groupBy(purchasesOnly, ['Category', 'Month'],
        ['Amount']);
    const maxDate = new Date(Math.max.apply(null, jsonData.map(row => new Date(row['Post Date']))));
    const minDate = new Date(Math.min.apply(null, jsonData.map(row => new Date(row['Post Date']))));
    const nMonths = (maxDate - minDate) / (1000 * 60 * 60 * 24) / 30;

    var labels = {};
    var values = {};
    var counter = 0;

    Object.keys(catSum).forEach(key => {
        const row = catSum[key];
        const key_list = JSON.parse(key);
        if (!labels[key_list[1]]) {
            labels[key_list[1]] = dateToMonthYearString(key_list[1]);
        }
        if (!values[key_list[0]]) {
            values[key_list[0]] = {
                label: key_list[0],
                data: [],
                obj: {},
                backgroundColor: getRandomColor(0.5, counter),
                borderColor: '#fff',
                borderWidth: 1
            };
            counter++;
        }
        values[key_list[0]].obj[key_list[1]] = row.Amount.sum.toFixed(2);
    });

    labels = Object.keys(labels).sort((a, b) => new Date(a) - new Date(b)).reduce((acc, key) => {
        acc[key] = labels[key];
        return acc;
    }, {});

    Object.values(values).forEach(row => {
        row.data = []
        Object.keys(labels).forEach(cat => {
            var val = 0;
            if (cat in row.obj) {
                val = row.obj[cat];
            }
            row.data.push(val);
        });
    });

    const data = {
        labels: Object.values(labels),
        datasets: Object.values(values),
    };

    // Create a stacked bar chart
    if (myStackChart) {
        myStackChart.destroy();
    }
    const canvas = document.getElementById('monthlyExpenseByCategoryChart');
    const ctx = canvas.getContext('2d');

    myStackChart = new Chart(ctx, {
        type: 'bar',
        data: data,
        options: {
            responsive: true,
            plugins: {
                title: {
                    display: true,
                    text: 'Purchases by Cayegory'
                },
                legend: {
                    position: 'right'
                }
            },
            scales: {
                x: {
                    stacked: true,
                    grid: {
                        display: false
                    }
                },
                y: {
                    stacked: true,
                    grid: {
                        display: false
                    }
                }
            }
        }
    });

    // Card Usage Pie Chart
    const cardSum = groupBy(purchasesOnly, ['Card'], ['Amount']);
    const cardLabels = Object.keys(cardSum).map(key => JSON.parse(key)[0]);
    const cardData = Object.values(cardSum).map(row => row.Amount.sum / nMonths);
    const cardPercent = cardData.map(value => (value / cardData.reduce((a, b) => a + b, 0) * 100).toFixed(2));
    const cardPieData = {
        labels: cardLabels,
        datasets: [{
            label: 'Card Usage',
            data: cardData,
            backgroundColor: cardLabels.map((_, index) => getRandomColor(0.5, index)),
            hoverOffset: 4
        }]
    };

    const cardPieOptions = {
        responsive: true,
        plugins: {
            title: {
                display: true,
                text: 'Card Usage'
            },
            tooltip: {
                callbacks: {
                    label: function (tooltipItem) {
                        const dataIndex = tooltipItem.dataIndex;
                        const value = cardData[dataIndex];
                        const percentage = cardPercent[dataIndex];
                        return `${cardLabels[dataIndex]}: ${value.toFixed(2)}$ (${percentage}%)`;
                    }
                }
            },
            legend: {
                position: 'right'
            }
        },
        cutout: '50%'
    };

    if (myBankPieChart) {
        myBankPieChart.destroy();
    }
    const cardPieCtx = document.getElementById('bankPieChart').getContext('2d');
    myBankPieChart = new Chart(cardPieCtx, {
        type: 'doughnut',
        data: cardPieData,
        options: cardPieOptions
    });

    // Category Pie Chart
    const catSum2 = groupBy(purchasesOnly, ['Category'], ['Amount']);
    const catLabels = Object.keys(catSum2).map(key => JSON.parse(key)[0]);
    const catData = Object.values(catSum2).map(row => row.Amount.sum / nMonths);
    const catPercent = catData.map(value => (value / catData.reduce((a, b) => a + b, 0) * 100).toFixed(2));
    const catPieData = {
        labels: catLabels,
        datasets: [{
            label: 'Category',
            data: catData,
            backgroundColor: catLabels.map((_, index) => getRandomColor(0.5, index)),
            hoverOffset: 4
        }]
    };

    const catPieOptions = {
        responsive: true,
        plugins: {
            title: {
                display: true,
                text: 'Category'
            },
            tooltip: {
                callbacks: {
                    label: function (tooltipItem) {
                        const dataIndex = tooltipItem.dataIndex;
                        const value = catData[dataIndex];
                        const percentage = catPercent[dataIndex];
                        return `${catLabels[dataIndex]}: ${value.toFixed(2)}$ (${percentage}%)`;
                    }
                }
            },
            legend: {
                position: 'right'
            }
        },
        cutout: '50%'
    };

    if (myCategoryPieChart) {
        myCategoryPieChart.destroy();
    }
    const catPieCtx = document.getElementById('categoryPieChart').getContext('2d');
    myCategoryPieChart = new Chart(catPieCtx, {
        type: 'doughnut',
        data: catPieData,
        options: catPieOptions
    });

}


function topTransactions(json, n = 20) {
    const sortedArray = Object.values(json)
        .sort((a, b) => b.Amount - a.Amount)
        .slice(0, n)
        .map(function (value) {
            var obj = {}
            obj = {
                'Date': dateToMonthYearString(value['Post Date']),
                'Merchant': value.Merchant,
                'Category': value.Category,
                'Bank': value.Card,
                'CardHolder': value['Card Holder'],
                'Description': value.Description,
                'Amount': value.Amount
            };
            return obj;
        });
    displayUserList(sortedArray, 'topNList');
}

function displayUserList(json, elementId) {
    const element = document.getElementById(elementId);
    element.innerHTML = '';
    json.forEach(row => {
        const li = document.createElement('li');
        li.innerHTML = `
            <p class="bold">${row.Date}</p>
            <p class="gray">${row.Merchant} <br style="margin: 1px;">
            <span class="sub">(${row.Description})</span>
            </p>
            <p class="gray">${row.Category}</p>
            <p class="gray">${row.Bank} <br style="margin: 1px;">
            <span class="sub">(${row.CardHolder})</span></p>
            <p class="bold">${row.Amount}$</p>
        `;
        element.appendChild(li);
    });
}

function summary() {
    //displayTable(jsonAllData, 'output');
    displayTableInPages(jsonAllData, 'output');
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;
    const bank = document.getElementById('summaryCard').value;
    const card_holder = document.getElementById('summaryCardHolder').value;
    const category = document.getElementById('summaryCategory').value;

    jsonData = jsonAllData.map((item, index) => ({ ...item, index })
    ).filter(({ index, ...item }) => {
        return 1 == 1 &&
            item['Post Date'] >= startDate && item['Post Date'] < endDate &&
            (item['Card'] === bank || bank === 'all') &&
            (item['Card Holder'] === card_holder || card_holder === 'all') &&
            (item['Category'] === category || category === 'all');
    });

    summaryFiles();
    updateTiles();
    summaryTable();
    topTransactions(jsonData);
    findRecurringExpenses(jsonData);
    summaryCategory(jsonData);
}

document.getElementById('categoryDropDownForChart').addEventListener('change', function () {
    summaryCategory(jsonData);
});
function summaryCategory(json) {
    const maxDate = new Date(Math.max.apply(null, json.map(row => new Date(row['Post Date']))));
    const minDate = new Date(Math.min.apply(null, json.map(row => new Date(row['Post Date']))));
    const nMonths = (maxDate - minDate) / (1000 * 60 * 60 * 24) / 30;

    const category = document.getElementById('categoryDropDownForChart').value;

    var expenese = json.filter(row => row.Category === category);
    const temp = groupBy(expenese, ['Sub Category'], ['Amount']);
    const labels = Object.keys(temp).map(key => JSON.parse(key)[0]);
    const data = Object.values(temp).map(row => row.Amount.sum / nMonths);
    // Sort labels and data based on data values
    const sortedData = labels.map((label, index) => ({
        label: label,
        value: data[index]
    })).sort((a, b) => b.value - a.value);
    const sortedLabels = sortedData.map(item => item.label);
    const sortedValues = sortedData.map(item => item.value);

    const total = sortedValues.reduce((acc, val) => acc + val, 0);
    const percentageValues = sortedValues.map(value => ((value / total) * 100).toFixed(2));
    const subCategoryOptions = {
        responsive: true,
        plugins: {
            title: {
                display: true,
                text: 'Sub Category Expenses'
            },
            tooltip: {
                callbacks: {
                    label: function (tooltipItem) {
                        const dataIndex = tooltipItem.dataIndex;
                        const value = sortedValues[dataIndex];
                        const percentage = percentageValues[dataIndex];
                        return `${sortedLabels[dataIndex]}: ${value.toFixed(2)}$ (${percentage}%)`;
                    }
                }
            },
            legend: null
        },
        indexAxis: 'y', // This makes the chart horizontal
        scales: {
            x: {
                grid: {
                    display: false
                }
            },
            y: {
                grid: {
                    display: false
                }
            }
        }
    };

    const subCategoryData = {
        labels: sortedLabels,
        datasets: [{
            label: 'Sub Category',
            data: percentageValues,
            backgroundColor: sortedLabels.map((_, index) => getRandomColor(0.5, index)),
            borderColor: sortedLabels.map((_, index) => getRandomColor(1, index)),
            borderWidth: 1
        }]
    };

    if (mySubCategoryBarChart) {
        mySubCategoryBarChart.destroy();
    }

    const subCategoryCtx = document.getElementById('subCategoryBarChart').getContext('2d');
    mySubCategoryBarChart = new Chart(subCategoryCtx, {
        type: 'bar',
        data: subCategoryData,
        options: subCategoryOptions
    });

    const merchant = groupBy(expenese, ['Merchant'], ['Amount']);
    const topMerchant = Object.keys(merchant).map(key => {
        const row = JSON.parse(key);
        return {
            'Merchant': row[0],
            'Amount': merchant[key].Amount.sum
        };
    }).sort((a, b) => b.Amount - a.Amount).slice(0, 50);

    // Create a word cloud of topMerchant
    const wordCloudContainer = document.getElementById('wordCloudContainer');
    wordCloudContainer.innerHTML = ''; // Clear existing word cloud

    const wordCloudData = topMerchant.map(item => ({
        text: item.Merchant,
        weight: item.Amount
    }));
    const randColor = [];
    for (let i = 0; i < wordCloudData.length; i++) {
        randColor.push(getRandomColor(0.9, i));
    }
    $(wordCloudContainer).jQCloud(wordCloudData, {
        autoResize: true,
        colors: randColor
    });

}



function findRecurringExpenses(json) {
    var expenses = json.filter(row => row.Category != 'payments and credits').map(row => {
        return {
            'Merchant': row.Merchant ? row.Merchant.split(' ').slice(0, 2).join(' ') : '',
            'Category': row.Category,
            'Card': row.Card,
            'Card Holder': row['Card Holder'],
            'Amount': row.Amount
        };
    });

    const temp = groupBy(expenses, ['Merchant',
        'Category',
        'Card',
        'Card Holder',
        'Amount'], ['Amount']);

    const startDate = dateToMonthYearString(document.getElementById("startDate").value);
    const endDate = dateToMonthYearString(document.getElementById("endDate").value);

    const recurringExpenses = Object.keys(temp).map(key => {
        const row = JSON.parse(key);
        return {
            'Date': `${startDate} - ${endDate}`,
            'Merchant': row[0],
            'Description': `${temp[key].Amount.count} cycles of ${row[4].toFixed(2)}$. Total: ${temp[key].Amount.sum.toFixed(2)}$`,
            'Category': row[1],
            'Bank': row[2],
            'CardHolder': row[3],
            'Amount': row[4],
            'Count': temp[key].Amount.count,
            'Sum': temp[key].Amount.sum
        };
    }).filter(row => row.Count > 1).sort((a, b) => b.Sum - a.Sum);

    displayUserList(recurringExpenses, 'recurringExpensesList');
}

function filterByDate(json) {
    const startDate = document.getElementById("startDate").value;
    const endDate = document.getElementById("endDate").value;
    var j = json.filter(item => {
        return item['Post Date'] >= startDate && item['Post Date'] <= endDate;
    });
    return j;
}
document.getElementById('isTemplateInput').addEventListener('change', function () {
    const isTemplate = this.checked;
    if (isTemplate) {
        document.getElementById('bankDropDown').disabled = true;
        document.getElementById('userDropDown').disabled = true;
    } else {
        document.getElementById('bankDropDown').disabled = false;
        document.getElementById('userDropDown').disabled = false;
    }
});

function preLoad() {
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = function (event) {
        const contents = event.target.result;
        var json = parseExcel(contents);
        if (json && json.length > 0) {
            findBank(json[0]);
        }
    };
    reader.readAsBinaryString(file);
}

function load() {
    const fileInput = document.getElementById('fileInput');
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = function (event) {
        const contents = event.target.result;
        var tableData = parseExcel(contents);
        tableData = convertToJson(tableData);
        if (jsonAllData.length == 0) {
            jsonAllData = tableData;
        }
        else {
            tableData.forEach(obj2 => {
                // drop duplicates
                const is_duplicated = jsonAllData.findIndex(obj1 =>
                    obj1['Post Date'] === obj2['Post Date'] &&
                    obj1['Description'] === obj2['Description'] &&
                    obj1['Card'] === obj2['Card'] &&
                    obj1['Amount'] === obj2['Amount'] &&
                    obj1.filename !== obj2.filename) != -1;
                if (!is_duplicated) {
                    // if the same file is loaded
                    const id = jsonAllData.findIndex(obj1 =>
                        obj1.id === obj2.id &&
                        obj1.filename === obj2.filename)
                    if (id != -1) {
                        jsonAllData[id] = obj2;
                    }
                    else {
                        jsonAllData.push(obj2);
                    }
                }
            });
        }
        jsonData = filterByDate(jsonAllData);
        summary();
    };

    reader.readAsBinaryString(file);
}

document.getElementById('convertButton').addEventListener('click', function () {
    load();
});

function saveJsonAsCSV(jsonData, filename = 'data_table.csv') {
    const csvRows = [];
    const headers = Object.keys(jsonData[0]);
    csvRows.push(headers.join(','));

    jsonData.forEach(row => {
        const values = headers.map(header => {
            const escaped = ('' + row[header]).replace(/"/g, '\\"');
            return `"${escaped}"`;
        });
        csvRows.push(values.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

document.getElementById('downloadButton').addEventListener('click', function () {
    saveJsonAsCSV(jsonAllData);
});


document.addEventListener("DOMContentLoaded", function () {
    // Get all tab links
    const tabLinks = document.querySelectorAll('.tab-link');

    // Add click event listener to each tab link
    tabLinks.forEach(function (link) {
        link.addEventListener('click', function (e) {
            e.preventDefault();

            // Get the target tab content
            const tabId = this.getAttribute('data-tab');
            const tabContent = document.getElementById(tabId);
            // Hide all tab contents
            document.querySelectorAll('.tab-content').forEach(function (tab) {
                tab.classList.remove('active');
            });


            // Display the target tab content
            tabContent.classList.add('active');
        });
    });
});


function refreshPage() {
    var tab = document.querySelector('.tab-content.active').getAttribute('id');
    localStorage.setItem('activeTab', tab);
    window.location.reload();
}
window.addEventListener('load', () => {
    var activeTab = localStorage.getItem('activeTab');
    if (activeTab) {
        // Click the tab link to activate the stored tab
        document.querySelector(`.tab-link[data-tab="${activeTab}"]`).click();

        // Optionally, remove the stored information from localStorage
        localStorage.removeItem('activeTab');
    }
});

function retrieveTransactions() {
    const bank = document.getElementById('updateBankDropDown').value;
    const card_holder = document.getElementById('updateUserDropDown').value;
    const startDate = document.getElementById('updateMonth').value + '-01';
    const endDate = new Date(new Date(startDate).getFullYear(), new Date(startDate).getMonth() + 2, 1).toISOString().split('T')[0];
    const category = document.getElementById('updateCategoryDropDown').value;
    const sortby = document.getElementById('updateSortByDropDown').value;
    var jsonData = jsonAllData.map((item, index) => ({ ...item, index })
    ).filter(({ index, ...item }) => {
        return 1 == 1 &&
            item['Post Date'] >= startDate && item['Post Date'] < endDate &&
            (item['Card'] === bank || bank === 'all') &&
            (item['Card Holder'] === card_holder || card_holder === 'all') &&
            (item['Category'] === category || category === 'all');
    }).sort((a, b) => {
        if (sortby === 'Amount') {
            return b.Amount - a.Amount;
        }
        if (sortby === 'Date') {
            return new Date(a['Post Date']) - new Date(b['Post Date']);
        }
        if (sortby === 'Category') {
            return a.Category.localeCompare(b.Category);
        }
        return 0;
    });
    // Add edit button to each row
    jsonData.forEach((row, index) => {
        row['Edit'] = `<button class="edit-btn" data-index="${index}">edit</button>`;
    });
    displayTable(jsonData, 'transactionOutput');


    // Add event listener for edit buttons
    document.querySelectorAll('.edit-btn').forEach(button => {
        button.addEventListener('click', function () {
            const index = this.getAttribute('data-index');
            const rowData = jsonData[index];
            openEditPopup(rowData, index);
        });
    });

    function openEditPopup(rowData, index) {
        // Create the popup form
        const popup = document.createElement('div');
        popup.classList.add('popup');
        var style = 'class="container-row" style="grid-template-columns: 1fr 2fr;"';
        popup.innerHTML = `
            <div class="popup-content">
                <h2>Edit Transaction</h2>
                <form id="editForm" class="container-row" style="grid-template-columns: 1fr;">
            ${Object.keys(rowData).map(key => {
            if (key === 'id' || key === 'Edit')
                return '';

            if (key === 'Category') {
                return `<span ${style}">
                                    <label for="${key}">${key}</label>
                                <select id="${key}" name="${key}">
                                    ${Object.keys(categories).map(category => {
                    return `<option value="${category}" ${category === rowData[key] ? 'selected' : ''}>${category}</option>`;
                }).join('')}
                                </select>
                                </span>`;
            }
            if (key === 'Amount') {
                return `<span ${style}">
                                    <label for="${key}">${key}</label>
                                <input type="number" id="${key}" name="${key}" value="${rowData[key]}" step="0.01">
                                </span>`;
            }
            if (key === 'Card Holder') {
                return `<span ${style}">
                                <label for="${key}">${key}</label>
                                <select id="${key}" name="${key}">
                                    <option value="Masood" ${'Masood' === rowData[key] ? 'selected' : ''}>Masood</option>
                                    <option value="Hamide" ${'Hamide' === rowData[key] ? 'selected' : ''}>Hamide</option>
                                </select>
                                </span>`;
            }
            if (key === 'Description') {
                return `<span ${style}">
                                <label for="${key}">${key}</label>
                                <textarea id="${key}" name="${key}" rows="2" cols="50">${rowData[key]}</textarea>
                                </span>`;
            }
            return `<span ${style}">
                                <label for="${key}">${key}</label>
                                <input type="text" id="${key}" name="${key}" value="${rowData[key]}" disabled>
                                </span>`;

        }).join('')}
                </form>
                <br>
                <span ${style}">
                        <button class="cancel-edit-form">Cancel</button>
                        <button class="submit-edit-form">Submit</button>
                </span>
            </div>
        `;

        document.body.appendChild(popup);

        // Close popup
        popup.querySelector('.cancel-edit-form').addEventListener('click', () => {
            document.body.removeChild(popup);
        });
        popup.querySelector('.submit-edit-form').addEventListener('click', () => {
            document.getElementById('editForm').dispatchEvent(new Event('submit'));
        });

        // Handle form submission
        document.getElementById('editForm').addEventListener('submit', function (e) {
            e.preventDefault();
            const formData = new FormData(this);
            const index_main = jsonData[index].index;
            formData.forEach((value, key) => {
                if (key === 'Category' || key === 'Amount' || key === 'Card Holder' || key === 'Description') {
                    jsonData[index][key] = value;
                    if (jsonAllData[index] && jsonAllData[index][key]) {
                        if (key === 'Amount')
                            jsonAllData[index_main][key] = 1 * value;
                        else
                            jsonAllData[index_main][key] = value;
                    }

                }

            });
            document.body.removeChild(popup);
            displayTable(jsonData, 'transactionOutput');
            // Add event listener for edit buttons
            document.querySelectorAll('.edit-btn').forEach(button => {
                button.addEventListener('click', function () {
                    const index = this.getAttribute('data-index');
                    const rowData = jsonData[index];
                    openEditPopup(rowData, index);
                });
            });

        });
    }
}   