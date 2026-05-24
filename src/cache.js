// src/cache.js - Caching Layer with Request Deduplication
// Assigned to: Daniel Keya

// Memory cache with expiration
const memoryCache = new Map();
const pendingRequests = new Map(); // For request deduplication
const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes
const LONG_TTL = 30 * 60 * 1000; // 30 minutes for stable data

/**
 * Cache item structure
 */
class CacheItem {
    constructor(data, ttl) {
        this.data = data;
        this.timestamp = Date.now();
        this.ttl = ttl;
    }

    isExpired() {
        return Date.now() - this.timestamp > this.ttl;
    }
}

/**
 * Get item from cache
 * @param {string} key - Cache key
 * @returns {any|null} Cached data or null
 */
export function getCached(key) {
    const cached = memoryCache.get(key);
    if (cached && !cached.isExpired()) {
        console.debug(`Cache hit: ${key}`);
        return cached.data;
    }
    if (cached && cached.isExpired()) {
        console.debug(`Cache expired: ${key}`);
        memoryCache.delete(key);
    }
    return null;
}

/**
 * Set item in cache
 * @param {string} key - Cache key
 * @param {any} data - Data to cache
 * @param {number} ttl - Time to live in milliseconds
 */
export function setCached(key, data, ttl = DEFAULT_TTL) {
    memoryCache.set(key, new CacheItem(data, ttl));
    console.debug(`Cache set: ${key} (TTL: ${ttl}ms)`);
}

/**
 * Check if key exists and is valid
 * @param {string} key - Cache key
 * @returns {boolean}
 */
export function isCached(key) {
    const cached = memoryCache.get(key);
    return cached && !cached.isExpired();
}

/**
 * Get cache stats
 * @returns {Object} Cache statistics
 */
export function getCacheStats() {
    let valid = 0;
    let expired = 0;

    for (const [key, item] of memoryCache.entries()) {
        if (item.isExpired()) {
            expired++;
        } else {
            valid++;
        }
    }

    return {
        total: memoryCache.size,
        valid,
        expired,
        keys: Array.from(memoryCache.keys())
    };
}

/**
 * Clear entire cache
 */
export function clearCache() {
    memoryCache.clear();
    console.debug('Cache cleared');
}

/**
 * Clear specific cache entry
 * @param {string} key - Cache key
 */
export function clearCacheKey(key) {
    memoryCache.delete(key);
    console.debug(`Cache cleared: ${key}`);
}

/**
 * Clear expired entries
 * @returns {number} Number of cleared entries
 */
export function clearExpiredCache() {
    let cleared = 0;
    for (const [key, item] of memoryCache.entries()) {
        if (item.isExpired()) {
            memoryCache.delete(key);
            cleared++;
        }
    }
    console.debug(`Cleared ${cleared} expired cache entries`);
    return cleared;
}

/**
 * Deduplicate concurrent requests for same resource
 * @param {string} key - Request key
 * @param {Function} fetcher - Async function that makes the actual request
 * @returns {Promise<any>}
 */
export async function dedupeRequest(key, fetcher) {
    // Check if request is already in flight
    if (pendingRequests.has(key)) {
        console.debug(`Deduplicating request: ${key}`);
        return pendingRequests.get(key);
    }

    // Create new request promise
    const promise = fetcher().finally(() => {
        pendingRequests.delete(key);
    });

    pendingRequests.set(key, promise);
    return promise;
}

/**
 * Cache-aware fetch wrapper
 * @param {string} key - Cache key
 * @param {Function} fetcher - Function that returns a promise
 * @param {number} ttl - Cache TTL
 * @param {boolean} bypassCache - Bypass cache and force fetch
 * @returns {Promise<any>}
 */
export async function cachedFetch(key, fetcher, ttl = DEFAULT_TTL, bypassCache = false) {
    // Try cache first
    if (!bypassCache) {
        const cached = getCached(key);
        if (cached) {
            return cached;
        }
    }

    // Deduplicate concurrent requests
    return dedupeRequest(key, async () => {
        const data = await fetcher();
        setCached(key, data, ttl);
        return data;
    });
}

/**
 * Prefetch items into cache
 * @param {string[]} keys - Keys to prefetch
 * @param {Function} fetcher - Function that takes a key and returns data
 * @param {number} ttl - Cache TTL
 */
export async function prefetchCache(keys, fetcher, ttl = DEFAULT_TTL) {
    const uncachedKeys = keys.filter(key => !isCached(key));

    if (uncachedKeys.length === 0) return;

    console.debug(`Prefetching ${uncachedKeys.length} items`);

    // Batch prefetch with concurrency limit
    const batchSize = 5;
    for (let i = 0; i < uncachedKeys.length; i += batchSize) {
        const batch = uncachedKeys.slice(i, i + batchSize);
        await Promise.all(
            batch.map(async key => {
                try {
                    const data = await fetcher(key);
                    setCached(key, data, ttl);
                } catch (error) {
                    console.error(`Prefetch failed for ${key}:`, error);
                }
            })
        );
    }
}

// Periodic cache cleanup (every 10 minutes)
if (typeof window !== 'undefined') {
    setInterval(() => {
        clearExpiredCache();
    }, 10 * 60 * 1000);
}
