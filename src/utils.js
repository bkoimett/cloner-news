// src/utils.js - Helper Functions (Throttle, Debounce, etc.)
// Assigned to: Daniel Keya

/**
 * Debounce function - delays execution until after wait time
 * Useful for search inputs, resize events
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {Function} Debounced function
 */
export function debounce(fn, delay = 300) {
    let timeoutId;

    return function(...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
            fn.apply(this, args);
        }, delay);
    };
}

/**
 * Throttle function - limits execution to once per interval
 * Useful for scroll events, API rate limiting
 * @param {Function} fn - Function to throttle
 * @param {number} limit - Limit in milliseconds
 * @returns {Function} Throttled function
 */
export function throttle(fn, limit = 100) {
    let inThrottle;
    let lastResult;

    return function(...args) {
        if (!inThrottle) {
            lastResult = fn.apply(this, args);
            inThrottle = true;
            setTimeout(() => {
                inThrottle = false;
            }, limit);
        }
        return lastResult;
    };
}

/**
 * Throttle with trailing execution
 * @param {Function} fn - Function to throttle
 * @param {number} limit - Limit in milliseconds
 * @returns {Function} Throttled function with trailing
 */
export function throttleTrailing(fn, limit = 100) {
    let inThrottle;
    let lastFn;
    let lastTime;

    return function(...args) {
        const context = this;
        if (!inThrottle) {
            fn.apply(context, args);
            lastTime = Date.now();
            inThrottle = true;
            setTimeout(() => {
                inThrottle = false;
                if (lastFn) {
                    lastFn.apply(context, args);
                    lastFn = null;
                }
            }, limit);
        } else {
            lastFn = fn;
        }
    };
}

/**
 * Rate limiter for API calls
 * @param {Function} fn - Function to rate limit
 * @param {number} maxCalls - Maximum calls per interval
 * @param {number} interval - Interval in milliseconds
 * @returns {Function} Rate limited function
 */
export function rateLimit(fn, maxCalls = 10, interval = 1000) {
    let callTimes = [];

    return async function(...args) {
        const now = Date.now();
        callTimes = callTimes.filter(time => now - time < interval);

        if (callTimes.length >= maxCalls) {
            const oldestCall = callTimes[0];
            const waitTime = interval - (now - oldestCall);
            console.warn(`Rate limit hit. Waiting ${waitTime}ms`);
            await new Promise(resolve => setTimeout(resolve, waitTime));
        }

        callTimes.push(Date.now());
        return fn.apply(this, args);
    };
}

/**
 * Exponential backoff retry
 * @param {Function} fn - Async function to retry
 * @param {number} maxRetries - Maximum retry attempts
 * @param {number} baseDelay - Base delay in milliseconds
 * @returns {Promise<any>}
 */
export async function retryWithBackoff(fn, maxRetries = 3, baseDelay = 1000) {
    let lastError;

    for (let i = 0; i <= maxRetries; i++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;
            if (i === maxRetries) break;

            const delay = baseDelay * Math.pow(2, i);
            console.warn(`Retry ${i + 1}/${maxRetries} after ${delay}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }

    throw lastError;
}

/**
 * Batch multiple async operations
 * @param {Array} items - Items to process
 * @param {Function} processor - Async processor function
 * @param {number} batchSize - Batch size
 * @returns {Promise<Array>} Processed results
 */
export async function batchProcess(items, processor, batchSize = 10) {
    const results = [];

    for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        const batchResults = await Promise.all(
            batch.map(item => processor(item).catch(err => {
                console.error(`Batch processing error:`, err);
                return null;
            }))
        );
        results.push(...batchResults);
    }

    return results.filter(result => result !== null);
}

/**
 * Deep clone object
 * @param {any} obj - Object to clone
 * @returns {any} Cloned object
 */
export function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (obj instanceof Date) return new Date(obj);
    if (obj instanceof Array) return obj.map(item => deepClone(item));
    if (obj instanceof Object) {
        const cloned = {};
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                cloned[key] = deepClone(obj[key]);
            }
        }
        return cloned;
    }
    return obj;
}

/**
 * Compare two arrays for equality
 * @param {Array} a - First array
 * @param {Array} b - Second array
 * @returns {boolean}
 */
export function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((val, index) => val === b[index]);
}

/**
 * Get difference between two arrays
 * @param {Array} oldArray - Old array
 * @param {Array} newArray - New array
 * @returns {Object} Added and removed items
 */
export function arrayDiff(oldArray, newArray) {
    const oldSet = new Set(oldArray);
    const newSet = new Set(newArray);

    return {
        added: newArray.filter(item => !oldSet.has(item)),
        removed: oldArray.filter(item => !newSet.has(item))
    };
}

/**
 * Sleep/delay function
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise<void>}
 */
export function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Safe JSON parse
 * @param {string} jsonString - JSON string to parse
 * @param {any} defaultValue - Default value if parse fails
 * @returns {any}
 */
export function safeJsonParse(jsonString, defaultValue = null) {
    try {
        return JSON.parse(jsonString);
    } catch {
        return defaultValue;
    }
}

/**
 * Generate unique ID
 * @returns {string} Unique ID
 */
export function generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Memoize function results
 * @param {Function} fn - Function to memoize
 * @returns {Function} Memoized function
 */
export function memoize(fn) {
    const cache = new Map();

    return function(...args) {
        const key = JSON.stringify(args);
        if (cache.has(key)) {
            return cache.get(key);
        }
        const result = fn.apply(this, args);
        cache.set(key, result);
        return result;
    };
}
