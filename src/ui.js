// src/ui.js - UI Rendering Functions
// Assigned to: Francis Otieno

let currentPostsContainer = null;

/**
 * Format Unix timestamp to readable date
 */
export function formatTime(timestamp) {
    if (!timestamp) return 'Unknown date';
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const diff = Math.floor((now - date) / 1000);

    if (diff < 60) return `${diff} seconds ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)} minutes ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} days ago`;
    return date.toLocaleDateString();
}

/**
 * Get domain from URL
 */
export function getDomain(url) {
    if (!url) return '';
    try {
        const domain = new URL(url).hostname;
        return domain.replace('www.', '');
    } catch {
        return '';
    }
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Render a single post card
 */
export function renderPost(post) {
    if (!post || post.deleted) return '';

    const type = post.type || 'story';
    const timeAgo = formatTime(post.time);
    const domain = getDomain(post.url);

    let typeLabel = '';
    let typeIcon = '';
    switch(type) {
        case 'story':
            typeLabel = 'Story';
            typeIcon = '📖';
            break;
        case 'job':
            typeLabel = 'Job';
            typeIcon = '💼';
            break;
        case 'poll':
            typeLabel = 'Poll';
            typeIcon = '📊';
            break;
        default:
            typeLabel = type.charAt(0).toUpperCase() + type.slice(1);
            typeIcon = '📄';
    }

    let html = `
        <article class="post-card" data-id="${post.id}" data-type="${type}">
            <div class="post-header">
                <span class="post-type-badge type-${type}">${typeIcon} ${typeLabel}</span>
                ${post.score ? `<span class="post-score">${post.score} points</span>` : ''}
            </div>
            <div class="post-title">
                ${post.url ?
                    `<a href="${post.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.title)}</a>
                     <span class="domain">(${domain})</span>` :
                    `<span class="no-link">${escapeHtml(post.title)}</span>`
                }
            </div>
    `;

    // Add text content for stories without URL
    if (post.text && type === 'story') {
        html += `<div class="post-text">${escapeHtml(post.text)}</div>`;
    }

    // Add job-specific content
    if (type === 'job' && post.text) {
        html += `<div class="post-text">${escapeHtml(post.text)}</div>`;
    }

    // Add poll options placeholder
    if (type === 'poll' && post.parts) {
        html += `<div class="poll-options" data-poll-id="${post.id}"></div>`;
    }

    // Metadata
    html += `
            <div class="post-meta">
                <span class="meta-item">
                    <span class="emoji">👤</span>
                    <a href="https://news.ycombinator.com/user?id=${escapeHtml(post.by || '')}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.by || 'anonymous')}</a>
                </span>
                <span class="meta-item">
                    <span class="emoji">🕐</span> ${timeAgo}
                </span>
                ${post.descendants !== undefined ?
                    `<span class="meta-item comment-count" data-id="${post.id}">
                        <span class="emoji">💬</span> ${post.descendants} comments
                    </span>` : ''
                }
            </div>
            ${post.descendants > 0 ? `
            <div class="comments-section">
                <button class="comments-toggle" data-id="${post.id}">💬 Show comments</button>
                <div class="comments-container" data-id="${post.id}"></div>
            </div>
            ` : ''}
        </article>
    `;

    return html;
}

/**
 * Render poll options
 */
export function renderPollOptions(poll, parts) {
    if (!poll.parts || !parts) return '';

    const totalVotes = parts.reduce((sum, part) => sum + (part.score || 0), 0);

    let html = '<div class="poll-options-list">';
    for (const part of parts) {
        const percentage = totalVotes > 0 ? ((part.score || 0) / totalVotes) * 100 : 0;
        html += `
            <div class="poll-option">
                <div class="poll-option-text">${escapeHtml(part.text || 'Option')}</div>
                <div class="poll-option-score">${part.score || 0} votes (${percentage.toFixed(1)}%)</div>
                <div class="poll-option-bar" style="width: ${percentage}%"></div>
            </div>
        `;
    }
    html += '</div>';
    return html;
}

/**
 * Render multiple posts
 */
export function renderPosts(posts, clearExisting = false) {
    const container = document.getElementById('posts-container');
    if (!container) return;

    if (clearExisting) {
        container.innerHTML = '';
    }

    for (const post of posts) {
        if (post) {
            container.insertAdjacentHTML('beforeend', renderPost(post));
        }
    }

    // Attach comment toggle listeners
    attachCommentListeners();
}

/**
 * Render a single comment
 */
export function renderComment(comment, level = 0) {
    if (!comment || comment.deleted) {
        return `<div class="comment deleted-comment" style="margin-left: ${level * 1.5}rem">[deleted]</div>`;
    }

    const timeAgo = formatTime(comment.time);

    return `
        <div class="comment" style="margin-left: ${level * 1.5}rem">
            <div class="comment-meta">
                <span class="comment-author">${escapeHtml(comment.by || 'anonymous')}</span>
                <span> • ${timeAgo}</span>
            </div>
            <div class="comment-text">${comment.text || '[no text]'}</div>
        </div>
    `;
}

/**
 * Render multiple comments
 */
export function renderComments(comments, containerId, level = 0) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = '';
    for (const comment of comments) {
        if (comment) {
            container.insertAdjacentHTML('beforeend', renderComment(comment, level));
        }
    }
}

/**
 * Show skeleton loading cards
 */
export function showSkeleton(count = 5) {
    const container = document.getElementById('posts-container');
    if (!container) return;

    for (let i = 0; i < count; i++) {
        container.insertAdjacentHTML('beforeend', `
            <div class="skeleton-card">
                <div class="skeleton-header">
                    <div class="skeleton-badge"></div>
                    <div class="skeleton-score"></div>
                </div>
                <div class="skeleton-title"></div>
                <div class="skeleton-meta"></div>
            </div>
        `);
    }
}

/**
 * Clear skeletons
 */
export function clearSkeletons() {
    const skeletons = document.querySelectorAll('.skeleton-card');
    skeletons.forEach(s => s.remove());
}

/**
 * Show/hide loading indicator
 */
export function showLoading() {
    const loader = document.getElementById('loading-indicator');
    if (loader) loader.classList.remove('hidden');
}

export function hideLoading() {
    const loader = document.getElementById('loading-indicator');
    if (loader) loader.classList.add('hidden');
}

/**
 * Show error message
 */
export function showError(message, retryFn = null) {
    const errorDiv = document.getElementById('error-message');
    if (!errorDiv) return;

    errorDiv.innerHTML = `
        <span>⚠️ ${escapeHtml(message)}</span>
        ${retryFn ? '<button class="error-retry-btn">Retry</button>' : ''}
    `;
    errorDiv.classList.remove('hidden');

    if (retryFn) {
        errorDiv.querySelector('.error-retry-btn')?.addEventListener('click', retryFn);
    }

    // Auto-hide after 5 seconds
    setTimeout(() => {
        errorDiv.classList.add('hidden');
    }, 5000);
}

export function hideError() {
    const errorDiv = document.getElementById('error-message');
    if (errorDiv) errorDiv.classList.add('hidden');
}

/**
 * Show empty state
 */
export function showEmptyState() {
    const container = document.getElementById('posts-container');
    if (!container) return;

    container.innerHTML = `
        <div class="empty-state">
            <div class="emoji">📭</div>
            <p>No posts found</p>
            <p class="text-muted">Try switching to a different feed</p>
        </div>
    `;
}

/**
 * Show toast notification
 */
export function showToast(message, type = 'info', duration = 5000) {
    const toastContainer = document.getElementById('toast-notification');
    if (!toastContainer) return;

    toastContainer.className = `toast toast-${type}`;
    toastContainer.innerHTML = `
        <span>${message}</span>
        <button class="toast-close">×</button>
    `;
    toastContainer.classList.remove('hidden');

    const closeBtn = toastContainer.querySelector('.toast-close');
    closeBtn?.addEventListener('click', () => {
        toastContainer.classList.add('hide');
        setTimeout(() => {
            toastContainer.classList.add('hidden');
            toastContainer.classList.remove('hide');
        }, 300);
    });

    setTimeout(() => {
        if (!toastContainer.classList.contains('hidden')) {
            toastContainer.classList.add('hide');
            setTimeout(() => {
                toastContainer.classList.add('hidden');
                toastContainer.classList.remove('hide');
            }, 300);
        }
    }, duration);
}

/**
 * Update live indicator
 */
export function updateLiveIndicator(newCount) {
    const indicator = document.getElementById('live-indicator');
    if (!indicator) return;

    if (newCount > 0) {
        indicator.innerHTML = `
            <div class="live-dot"></div>
            <span class="live-text">${newCount} new ${newCount === 1 ? 'item' : 'items'}</span>
        `;
        indicator.style.cursor = 'pointer';
        indicator.title = 'Click to load new items';
    } else {
        indicator.innerHTML = `
            <div class="live-dot"></div>
            <span class="live-text">Live</span>
        `;
        indicator.style.cursor = 'default';
        indicator.title = '';
    }
}

/**
 * Attach comment toggle listeners
 */
function attachCommentListeners() {
    document.querySelectorAll('.comments-toggle').forEach(btn => {
        btn.removeEventListener('click', handleCommentToggle);
        btn.addEventListener('click', handleCommentToggle);
    });
}

function handleCommentToggle(e) {
    const btn = e.currentTarget;
    const container = btn.parentElement?.querySelector('.comments-container');
    if (!container) return;

    if (container.classList.contains('open')) {
        container.classList.remove('open');
        btn.textContent = '💬 Show comments';
    } else {
        container.classList.add('open');
        btn.textContent = '💬 Hide comments';
        // Dispatch custom event for comment loading
        const postId = btn.dataset.id;
        if (postId && container.children.length === 0) {
            const event = new CustomEvent('load-comments', { detail: { postId, container } });
            document.dispatchEvent(event);
        }
    }
}
