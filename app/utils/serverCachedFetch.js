/**
 * Server-side cached fetch with retry logic
 * Designed for use in nextServer.js API proxy middleware
 * Returns the response's status, headers and data
 * Uses shared retry logic from retryableRequest.js
 */

const { LRUCache } = require('lru-cache');
const { retryAxiosCall } = require('./retryableRequest.js');
const { getCacheTTL, ENV } = require('./environmentConfig.js');
const { redactUrl } = require('./redactUrl.js');

// Limit for all cached answers together, in characters of JSON. An answer larger
// than this is not cached.
const CACHE_MAX_SIZE = 50 * 1024 * 1024;

// Server-side cache with 5 minutes TTL in prod, 1 second for development/newdata environments
const cache = new LRUCache({
	max: 500,
	maxSize: CACHE_MAX_SIZE,
	sizeCalculation: (answer, url) =>
		String(url).length + (JSON.stringify(answer.data) || '').length + 1,
	ttl: getCacheTTL(),
});

/**
 * Server-side cached fetch that returns the parts of the response the site uses
 * @param {string} url - The URL to fetch
 * @param {object} options - Axios options
 * @param {boolean} useCache - Whether to use caching (default: true)
 * @returns {Promise<object>} - { status, statusText, headers, data }
 */
async function serverCachedFetch(options = {}, useCache = true) {
	const url = options.url;

	if (useCache) {
		const cachedResponse = cache.get(url);
		if (cachedResponse) {
			return cachedResponse;
		}
	}

	try {
		// Not the whole axios response: it also holds the request and its connection,
		// which would stay in memory as long as the cached answer
		const { status, statusText, headers, data } = await retryAxiosCall(options);
		const answer = { status, statusText, headers, data };
		if (useCache) {
			cache.set(url, answer);
		}
		return answer;
	} catch (error) {
		// If request fails, throw error
		if (process.env.APP_ENV === ENV.DEVELOPMENT || process.env.APP_ENV === ENV.NEWDATA) {
			// eslint-disable-next-line no-console
			console.error('[API Error]', redactUrl(url), error.message);
		}
		throw error;
	}
}

/**
 * Clear cache for a specific URL
 * @param {string} url - The URL cache key to clear
 */
function clearCache(url) {
	if (url) {
		cache.delete(url);
	} else {
		cache.clear();
	}
}

module.exports = {
	CACHE_MAX_SIZE,
	serverCachedFetch,
	clearCache,
};
