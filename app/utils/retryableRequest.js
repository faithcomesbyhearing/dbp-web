/**
 * Shared retry logic for axios calls with exponential backoff
 * Used by both server-side and client-side caching utilities
 */

const axios = require('axios');
const { redactUrl } = require('./redactUrl.js');

// Retry-able error codes
const RETRYABLE_ERROR_CODES = ['ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND'];

// How long an unused connection stays open. Shorter than the usual 60 seconds
// at the other end, so that we don't reuse one the API is about to close.
const IDLE_CONNECTION_MS = 15000;
const MAX_IDLE_CONNECTIONS = 100;

let httpsAgent;

/**
 * The one connection agent for all requests. An agent keeps its connections
 * open for reuse, so a new agent for each request would never reuse any and
 * would leave one open connection behind every time.
 * @returns {object|undefined} - The shared https agent (undefined without require)
 */
function getHttpsAgent() {
	if (!httpsAgent && typeof require !== 'undefined') {
		httpsAgent = new (require('https').Agent)({
			keepAlive: true,
			timeout: IDLE_CONNECTION_MS,
			maxFreeSockets: MAX_IDLE_CONNECTIONS,
			family: 4, // Force IPv4
		});
	}
	return httpsAgent;
}

/**
 * Shared axios configuration for all requests
 * @param {object} options - Additional axios options
 * @returns {object} - Complete axios config
 */
function getAxiosConfig(options = {}) {
	return {
		...options,
		method: options.method || 'GET',
		timeout: 60000,
		headers: {
			'User-Agent': 'Mozilla/5.0 (compatible; Node.js)',
			'Accept': 'application/json, text/plain, */*',
			'Accept-Encoding': 'gzip, deflate, br',
			'Connection': 'keep-alive',
			...options?.headers,
		},
		httpsAgent: getHttpsAgent(),
	};
}

/**
 * Determines if an error should trigger a retry
 * @param {Error} error - The axios error
 * @returns {boolean} - True if error is transient
 */
function isRetryableError(error) {
	return RETRYABLE_ERROR_CODES.includes(error.code);
}

/**
 * Retry axios GET request with exponential backoff
 * Retries on transient errors only
 * @param {object} options - Axios options with url, method, data, headers, etc.
 * @param {number} maxRetries - Maximum retry attempts (default: 3)
 * @returns {Promise<object>} - Full axios response object or throws error
 */
async function retryAxiosCall(options = {}, maxRetries = 3) {
	const url = options.url || 'unknown';

	for (let attempt = 1; attempt <= maxRetries; attempt++) {
		try {
			const axiosConfig = getAxiosConfig(options);
			return await axios(axiosConfig);
		} catch (error) {
			const isTransient = isRetryableError(error);

			if (process.env.NODE_ENV === 'development') {
				// eslint-disable-next-line no-console
				console.error(
					`[retryableRequest] Attempt ${attempt} failed for URL: ${redactUrl(url)}`,
					'code:',
					error.code,
					'message:',
					error.message,
				);
			}

			// If max retries reached or not a transient error, throw
			if (attempt === maxRetries || !isTransient) {
				if (process.env.NODE_ENV === 'development') {
					// eslint-disable-next-line no-console
					console.error(
						`[retryableRequest] Final error for URL: ${redactUrl(url)}`,
						'code:',
						error.code,
						'message:',
						error.message,
					);
				}
				throw error;
			}

			// Exponential backoff: wait 2s, 4s, 8s
			await new Promise((resolve) =>
				setTimeout(resolve, 2000 * Math.pow(2, attempt - 1)),
			);
		}
	}
}

module.exports = {
	getAxiosConfig,
	isRetryableError,
	retryAxiosCall,
};
