// src/app.js - Main Application Entry
// Assigned to: Benjamin Koimett

import {
    fetchTopStories,
    fetchNewStories,
    fetchJobStories,
    fetchAskStories,
    fetchShowStories,
    fetchItemsBatch,
    fetchPollParts,
    fetchMaxItem
} from './api.js';
import { getCached, setCached, cachedFetch } from './cache.js';
import {
    renderPosts,
    renderPollOptions,
    showLoading,
    hideLoading,
    showError,
    showEmptyState,
    clearSkeletons,
    showSkeleton,
    showToast,
    updateLiveIndicator
} from './ui.js';
import { throttle, retryWithBackoff } from './utils.js';

// Application state
let currentFeed = 'top';
let currentPage = 0;
let isLoading = false;
let hasMore = true;
let allFeedIds = [];
let loadedPosts = new Map(); // Track loaded post IDs
let pollPartsCache = new Map(); // Cache poll options

// Live data state
let lastMaxItemId = 0;
let newItemsCount = 0;
let liveUpdateInterval = null;

// Feed configuration
const feedConfig = {
    top: {
        fetcher: fetchTopStories,
        title: 'Top Stories',
        cacheKey: 'feed_top',
        pageSize: 20
    },
    new: {
        fetcher: fetchNewStories,
        title: 'New Stories',
        cacheKey: 'feed_new',
        pageSize: 20
    },
    jobs: {
        fetcher: fetchJobStories,
        title: 'Job Postings',
        cacheKey: 'feed_jobs',
        pageSize: 20
    },
    ask: {
        fetcher: fetchAskStories,
        title: 'Ask HN',
        cacheKey: 'feed_ask',
        pageSize: 20
    },
    show: {
        fetcher: fetchShowStories,
        title: 'Show HN',
        cacheKey: 'feed_show',
        pageSize: 20
    }
};

/**
 * Load feed IDs for current feed type with caching
 */
async function loadFeedIds() {
    const config = feedConfig[currentFeed];
    if (!config) throw new Error(`Unknown feed: ${currentFeed}`);

    // Try cache first
    let ids = getCached(config.cacheKey);

    if (!ids) {
        ids = await retryWithBackoff(config.fetcher, 3, 1000);
        setCached(config.cacheKey, ids, 5 * 60 * 1000); // Cache for 5 minutes
    }

    return ids;
}

/**
 * Load poll parts with caching
 */
async function loadPollParts(pollId) {
    if (pollPartsCache.has(pollId)) {
        return pollPartsCache.get(pollId);
    }

    const parts = await fetchPollParts(pollId);
    pollPartsCache.set(pollId, parts);
    return parts;
}

/**
 * Load and render poll options for a post
 */
export async function renderPollForPost(postId) {
    const pollContainer = document.querySelector(`.poll-options[data-poll-id="${postId}"]`);
    if (!pollContainer) return;

    const parts = await loadPollParts(postId);
    if (parts.length > 0) {
        pollContainer.innerHTML = renderPollOptions({ id: postId, parts }, parts);
    }
}

/**
 * Load more posts
 */
export async function loadMorePosts() {
    if (isLoading || !hasMore) return;

    isLoading = true;

    // Show skeleton for first load
    if (currentPage === 0) {
        showSkeleton(feedConfig[currentFeed].pageSize);
    } else {
        showLoading();
    }

    try {
        const config = feedConfig[currentFeed];
        const start = currentPage * config.pageSize;
        const end = start + config.pageSize;
        const pageIds = allFeedIds.slice(start, end);

        if (pageIds.length === 0) {
            hasMore = false;
            if (currentPage === 0) {
                showEmptyState();
            }
            return;
        }

        // Filter out already loaded posts
        const newIds = pageIds.filter(id => !loadedPosts.has(id));

        if (newIds.length > 0) {
            const posts = await fetchItemsBatch(newIds, 10);

            // Store loaded posts
            posts.forEach(post => {
                if (post) loadedPosts.set(post.id, post);
            });

            // Sort by time (newest first)
            const sortedPosts = posts
                .filter(p => p)
                .sort((a, b) => (b.time || 0) - (a.time || 0));

            // Render posts
            renderPosts(sortedPosts, currentPage === 0);

            // Load poll options for poll posts
            for (const post of sortedPosts) {
                if (post.type === 'poll') {
                    renderPollForPost(post.id);
                }
            }
        }

        currentPage++;
        hasMore = end < allFeedIds.length;

    } catch (error) {
        console.error('Error loading posts:', error);
        showError('Failed to load posts. Please try again.', () => loadMorePosts());
    } finally {
        isLoading = false;
        hideLoading();
        clearSkeletons();
    }
}

/**
 * Switch feed type
 */
export async function switchFeed(feedType) {
    if (!feedConfig[feedType]) {
        console.error(`Unknown feed type: ${feedType}`);
        return;
    }

    // Update active button UI
    document.querySelectorAll('.nav-btn').forEach(btn => {
        if (btn.dataset.feed === feedType) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Reset state
    currentFeed = feedType;
    currentPage = 0;
    hasMore = true;
    isLoading = false;
    loadedPosts.clear();

    // Clear container
    const container = document.getElementById('posts-container');
    if (container) container.innerHTML = '';

    try {
        // Load new feed IDs
        allFeedIds = await loadFeedIds();

        // Update page title
        document.title = `${feedConfig[feedType].title} | Clonernews`;

        // Load first batch
        await loadMorePosts();

    } catch (error) {
        console.error('Error switching feed:', error);
        showError(`Failed to load ${feedConfig[feedType].title}. Please try again.`, () => switchFeed(feedType));
    }
}

/**
 * Refresh current feed (manual refresh)
 */
export async function refreshCurrentFeed() {
    // Clear cache for current feed
    const config = feedConfig[currentFeed];
    setCached(config.cacheKey, null, 0); // Invalidate cache

    // Reset and reload
    currentPage = 0;
    hasMore = true;
    loadedPosts.clear();

    const container = document.getElementById('posts-container');
    if (container) container.innerHTML = '';

    try {
        allFeedIds = await loadFeedIds();
        await loadMorePosts();
    } catch (error) {
        console.error('Error refreshing feed:', error);
        showError('Failed to refresh. Please try again.', () => refreshCurrentFeed());
    }
}

/**
 * Load new items from live updates
 */
export async function loadNewItems() {
    if (newItemsCount === 0) return;

    try {
        const newIds = allFeedIds.slice(0, newItemsCount);
        const posts = await fetchItemsBatch(newIds, 10);

        // Sort by time (newest first)
        const sortedPosts = posts
            .filter(p => p)
            .sort((a, b) => (b.time || 0) - (a.time || 0));

        // Prepend to existing posts
        const container = document.getElementById('posts-container');
        if (container && sortedPosts.length > 0) {
            // Remove empty state if present
            const emptyState = container.querySelector('.empty-state');
            if (emptyState) emptyState.remove();

            // Insert new posts at the top
            for (const post of sortedPosts) {
                if (post) {
                    container.insertAdjacentHTML('afterbegin', renderPost(post));
                    loadedPosts.set(post.id, post);
                }
            }

            // Load poll options for poll posts
            for (const post of sortedPosts) {
                if (post.type === 'poll') {
                    renderPollForPost(post.id);
                }
            }
        }

        // Update feed IDs
        allFeedIds = allFeedIds.slice(newItemsCount);
        newItemsCount = 0;
        updateLiveIndicator(0);

        showToast(`Loaded ${sortedPosts.length} new items!`, 'success');

    } catch (error) {
        console.error('Error loading new items:', error);
        showError('Failed to load new items.');
    }
}

/**
 * Start live data polling
 */
function startLiveUpdates() {
    // Initial check
    checkForNewItems();

    // Poll every 5 seconds
    liveUpdateInterval = setInterval(checkForNewItems, 5000);
}

/**
 * Check for new items
 */
async function checkForNewItems() {
    try {
        const currentMaxId = await fetchMaxItem();

        if (lastMaxItemId === 0) {
            lastMaxItemId = currentMaxId;
            return;
        }

        if (currentMaxId > lastMaxItemId) {
            const diff = currentMaxId - lastMaxItemId;
            newItemsCount += diff;
            lastMaxItemId = currentMaxId;
            updateLiveIndicator(newItemsCount);
        }
    } catch (error) {
        console.error('Error checking for new items:', error);
    }
}

/**
 * Stop live updates
 */
function stopLiveUpdates() {
    if (liveUpdateInterval) {
        clearInterval(liveUpdateInterval);
        liveUpdateInterval = null;
    }
}

// Throttled scroll handler
const throttledScrollHandler = throttle(() => {
    const scrollPosition = window.innerHeight + window.scrollY;
    const threshold = document.body.offsetHeight - 800;

    if (scrollPosition >= threshold && !isLoading && hasMore) {
        loadMorePosts();
    }
}, 200);

/**
 * Initialize application
 */
async function init() {
    // Set up navigation
    const navButtons = document.querySelectorAll('.nav-btn');
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const feedType = btn.dataset.feed;
            if (feedType && feedConfig[feedType]) {
                switchFeed(feedType);
            }
        });
    });

    // Set up scroll listener
    window.addEventListener('scroll', throttledScrollHandler);

    // Set up live indicator click handler
    const liveIndicator = document.getElementById('live-indicator');
    liveIndicator?.addEventListener('click', () => {
        if (newItemsCount > 0) {
            loadNewItems();
        }
    });

    // Set up keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // 'r' to refresh
        if (e.key === 'r' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            refreshCurrentFeed();
        }
        // '1' for top, '2' for new, '3' for jobs
        if (e.key === '1') switchFeed('top');
        if (e.key === '2') switchFeed('new');
        if (e.key === '3') switchFeed('jobs');
        if (e.key === '4') switchFeed('ask');
        if (e.key === '5') switchFeed('show');
    });

    // Start live updates
    startLiveUpdates();

    // Start with top stories
    await switchFeed('top');
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
