// src/api.js - Core API Client Module
// Assigned to: Benjamin Koimett

const BASE_URL = 'https://hacker-news.firebaseio.com/v0';

/**
 * Generic fetch function with retry logic and exponential backoff
 * @param {string} endpoint - API endpoint
 * @param {number} retries - Number of retry attempts
 * @returns {Promise<any>}
 */
async function fetchWithRetry(endpoint, retries = 3) {
    for (let i = 0; i < retries; i++) {
        try {
            const response = await fetch(`${BASE_URL}${endpoint}`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (error) {
            if (i === retries - 1) throw error;
            // Exponential backoff: 1s, 2s, 3s...
            const delay = 1000 * (i + 1);
            console.warn(`Retry ${i + 1}/${retries} for ${endpoint} after ${delay}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}

/**
 * Fetch a single item by ID
 * @param {number} id - Item ID
 * @returns {Promise<Object>} Item data
 */
export async function fetchItem(id) {
    try {
        return await fetchWithRetry(`/item/${id}.json`);
    } catch (error) {
        console.error(`Error fetching item ${id}:`, error);
        throw error;
    }
}

/**
 * Fetch new stories IDs
 * @returns {Promise<number[]>} Array of new story IDs
 */
export async function fetchNewStories() {
    try {
        return await fetchWithRetry('/newstories.json');
    } catch (error) {
        console.error('Error fetching new stories:', error);
        throw error;
    }
}

/**
 * Fetch top stories IDs
 * @returns {Promise<number[]>} Array of top story IDs
 */
export async function fetchTopStories() {
    try {
        return await fetchWithRetry('/topstories.json');
    } catch (error) {
        console.error('Error fetching top stories:', error);
        throw error;
    }
}

/**
 * Fetch job stories IDs
 * @returns {Promise<number[]>} Array of job story IDs
 */
export async function fetchJobStories() {
    try {
        return await fetchWithRetry('/jobstories.json');
    } catch (error) {
        console.error('Error fetching job stories:', error);
        throw error;
    }
}

/**
 * Fetch best stories IDs
 * @returns {Promise<number[]>} Array of best story IDs
 */
export async function fetchBestStories() {
    try {
        return await fetchWithRetry('/beststories.json');
    } catch (error) {
        console.error('Error fetching best stories:', error);
        throw error;
    }
}

/**
 * Fetch current maximum item ID (crucial for live updates)
 * @returns {Promise<number>} Max item ID
 */
export async function fetchMaxItem() {
    try {
        return await fetchWithRetry('/maxitem.json');
    } catch (error) {
        console.error('Error fetching max item:', error);
        throw error;
    }
}

/**
 * Fetch ask stories IDs
 * @returns {Promise<number[]>} Array of ask story IDs
 */
export async function fetchAskStories() {
    try {
        return await fetchWithRetry('/askstories.json');
    } catch (error) {
        console.error('Error fetching ask stories:', error);
        throw error;
    }
}

/**
 * Fetch show stories IDs
 * @returns {Promise<number[]>} Array of show story IDs
 */
export async function fetchShowStories() {
    try {
        return await fetchWithRetry('/showstories.json');
    } catch (error) {
        console.error('Error fetching show stories:', error);
        throw error;
    }
}

/**
 * Fetch poll parts (options)
 * @param {number} pollId - Poll ID
 * @returns {Promise<Array>} Poll parts
 */
export async function fetchPollParts(pollId) {
    try {
        const poll = await fetchItem(pollId);
        if (poll && poll.parts && poll.parts.length) {
            return await fetchItemsBatch(poll.parts);
        }
        return [];
    } catch (error) {
        console.error(`Error fetching poll parts for ${pollId}:`, error);
        return [];
    }
}

/**
 * Fetch user profile
 * @param {string} username - Username
 * @returns {Promise<Object>} User data
 */
export async function fetchUser(username) {
    try {
        return await fetchWithRetry(`/user/${username}.json`);
    } catch (error) {
        console.error(`Error fetching user ${username}:`, error);
        throw error;
    }
}

/**
 * Fetch updates (new items and profiles)
 * @returns {Promise<Object>} Updates object
 */
export async function fetchUpdates() {
    try {
        return await fetchWithRetry('/updates.json');
    } catch (error) {
        console.error('Error fetching updates:', error);
        throw error;
    }
}

/**
 * Fetch multiple items in parallel with batching
 * @param {number[]} ids - Array of item IDs
 * @param {number} batchSize - Batch size for concurrent requests
 * @returns {Promise<Object[]>} Array of item data
 */
export async function fetchItemsBatch(ids, batchSize = 10) {
    const results = [];
    for (let i = 0; i < ids.length; i += batchSize) {
        const batch = ids.slice(i, i + batchSize);
        const batchResults = await Promise.all(
            batch.map(id => fetchItem(id).catch(err => {
                console.error(`Failed to fetch ${id}:`, err);
                return null;
            }))
        );
        results.push(...batchResults.filter(item => item !== null));
    }
    return results;
}
