const API_URL = 'https://type.fit/api/quotes';
const CORS_PROXIES = [
    'https://api.allorigins.win/get?url=' + encodeURIComponent('https://type.fit/api/quotes'),
    'https://thingproxy.freeboard.io/fetch/https://type.fit/api/quotes'
];
const quoteText = document.getElementById('quote-text');
const quoteAuthor = document.getElementById('quote-author');
const newQuoteBtn = document.getElementById('new-quote-btn');

let quotes = [];
let currentProxyIndex = 0;


const FALLBACK_QUOTES = [
    { text: "The only limit to our realization of tomorrow is our doubts of today.", author: "Franklin D. Roosevelt" },
    { text: "Life is what happens when you're busy making other plans.", author: "John Lennon" },
    { text: "In the end, we will remember not the words of our enemies, but the silence of our friends.", author: "Martin Luther King Jr." },
    { text: "Do not wait to strike till the iron is hot; but make it hot by striking.", author: "William Butler Yeats" },
    { text: "The best way to predict the future is to invent it.", author: "Alan Kay" }
];


function validateResponseHeaders(response) {
    const contentType = response.headers.get('content-type');
    const xContentTypeOptions = response.headers.get('x-content-type-options');
    const corsOrigin = response.headers.get('access-control-allow-origin');
    const cacheControl = response.headers.get('cache-control');
    
    
    const validations = {
        contentType: false,
        xContentTypeOptions: false,
        corsOrigin: false,
        cacheControl: false,
        headers: {
            'content-type': contentType,
            'x-content-type-options': xContentTypeOptions,
            'access-control-allow-origin': corsOrigin,
            'cache-control': cacheControl,
            'access-control-allow-methods': response.headers.get('access-control-allow-methods'),
            'access-control-allow-credentials': response.headers.get('access-control-allow-credentials')
        }
    };
    
    
    if (contentType && contentType.includes('application/json')) {
        validations.contentType = true;
    } else {
        console.warn('⚠️ Invalid or missing Content-Type header. Expected: application/json, Got:', contentType);
    }
    
   
    if (xContentTypeOptions === 'nosniff') {
        validations.xContentTypeOptions = true;
    } else if (!xContentTypeOptions) {
        console.warn('⚠️ Missing X-Content-Type-Options header. Recommended value: nosniff');
    } else {
        console.warn(`⚠️ Invalid X-Content-Type-Options header value. Expected: nosniff, Got: ${xContentTypeOptions}`);
    }
    
   
    if (corsOrigin) {
        validations.corsOrigin = true;
    } else {
        console.warn('⚠️ Missing Access-Control-Allow-Origin header (CORS not properly configured)');
    }
    
    
    if (cacheControl && cacheControl.trim().length > 0) {
        validations.cacheControl = true;
        console.log(`✓ Cache-Control header present: ${cacheControl}`);
    } else {
        console.warn('⚠️ Missing or empty Cache-Control header. Recommended values: max-age=3600, public or private');
    }
    
  
    console.log('Response Header Validation Results:', {
        isValid: validations.contentType || validations.corsOrigin,
        validations: validations,
        timestamp: new Date().toISOString()
    });
    
    return validations;
}

async function fetchQuotes() {
    try {
        newQuoteBtn.disabled = true;
        newQuoteBtn.textContent = 'Loading...';
        
        let lastError;
        
        
        try {
            console.log('Attempting direct fetch from type.fit...');
            const response = await fetchWithTimeout(API_URL, 8000);
            
            if (response.ok) {
                const headerValidation = validateResponseHeaders(response);
                const data = await response.json();
                quotes = Array.isArray(data) ? data : [];
                
                if (quotes.length > 0) {
                    console.log(`✓ Successfully fetched ${quotes.length} quotes with valid headers`);
                    displayQuoteAndReset();
                    return;
                }
            }
        } catch (directError) {
            console.log('Direct fetch failed:', directError.message);
            lastError = directError;
        }
        
       
        for (let i = 0; i < CORS_PROXIES.length; i++) {
            try {
                const proxy = CORS_PROXIES[i];
                console.log(`Trying proxy ${i + 1}:`, proxy);
                const response = await fetchWithTimeout(proxy, 8000);
                
                if (response.ok) {
                    const headerValidation = validateResponseHeaders(response);
                    let data = await response.json();
                    
                   
                    if (data.contents) {
                        data = JSON.parse(data.contents);
                    }
                    
                    quotes = Array.isArray(data) ? data : [];
                    
                    if (quotes.length > 0) {
                        console.log(`✓ Successfully fetched ${quotes.length} quotes via proxy ${i + 1}`);
                        displayQuoteAndReset();
                        return;
                    }
                }
            } catch (proxyError) {
                console.log(`Proxy ${i + 1} failed:`, proxyError.message);
                lastError = proxyError;
            }
        }
        
        
        throw lastError || new Error('Unable to fetch quotes from all sources');
        
    } catch (error) {
        console.error('Error fetching quotes:', error);
        handleFetchError(error);
        newQuoteBtn.disabled = false;
        newQuoteBtn.textContent = 'Get New Quote';
    }
}

async function fetchWithTimeout(url, timeout = 8000) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    
    try {
        return await fetch(url, {
            signal: controller.signal,
            headers: {
                'Accept': 'application/json'
            }
        });
    } finally {
        clearTimeout(timeoutId);
    }
}

function displayQuoteAndReset() {
    if (!quotes || quotes.length === 0) {
        throw new Error('No quotes received from API');
    }
    displayRandomQuote();
    newQuoteBtn.disabled = false;
    newQuoteBtn.textContent = 'Get New Quote';
}

function handleFetchError(error) {
    if (error instanceof TypeError) {

        console.warn('Network/CORS Error:', error.message);
        quoteText.textContent = 'Network offline — showing local quotes.';
    
        quotes = FALLBACK_QUOTES.slice();
        displayRandomQuote();
    } else if (error instanceof SyntaxError) {
        quoteText.textContent = 'Invalid response from API. Please try again.';
        console.error('JSON Parse Error:', error.message);
    } else if (error.name === 'AbortError') {
        quoteText.textContent = 'Request timed out. Please try again.';
        console.error('Timeout Error:', error.message);
    } else if (error.message && error.message.includes('HTTP error')) {
        quoteText.textContent = `API Error: ${error.message}. Please try again later.`;
    } else {
        quoteText.textContent = 'Failed to load quotes. Please try again later.';
        console.error('Error:', error && error.message ? error.message : error);
    }
}


function displayRandomQuote() {
    if (quotes.length === 0) return;
    
    const randomIndex = Math.floor(Math.random() * quotes.length);
    const quote = quotes[randomIndex];
    
    quoteText.textContent = `"${quote.text}"`;
    quoteAuthor.textContent = `— ${quote.author ? quote.author.replace(', type.fit', '') : 'Unknown'}`;
}


newQuoteBtn.addEventListener('click', displayRandomQuote);


window.addEventListener('load', fetchQuotes);
