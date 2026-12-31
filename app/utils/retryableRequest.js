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

const REQUEST_TIMEOUT_MS = 60000;

let pooledAgent;
let singleUseAgent;

/**
 * The connection agent for a request. Both agents are made once: a new agent
 * for each request would leave one open connection behind every time.
 * - The first try of a read (GET or HEAD) reuses open connections.
 * - Writes and retries use a new connection, which closes after the answer. A
 *   reused one may already be dead, and a form body can be sent only once.
 * @param {string} method - The HTTP method, in any case
 * @param {number} attempt - 1 for the first try
 * @returns {object|undefined} - The https agent (undefined without require)
 */
function getHttpsAgent(method, attempt) {
	if (typeof require === 'undefined') {
		return undefined;
	}

	if (attempt === 1 && ['GET', 'HEAD'].includes(method.toUpperCase())) {
		if (!pooledAgent) {
			pooledAgent = new (require('https').Agent)({
				keepAlive: true,
				timeout: IDLE_CONNECTION_MS,
				maxFreeSockets: MAX_IDLE_CONNECTIONS,
				family: 4, // Force IPv4
			});
		}
		return pooledAgent;
	}

	if (!singleUseAgent) {
		singleUseAgent = new (require('https').Agent)({
			keepAlive: false,
			timeout: REQUEST_TIMEOUT_MS,
			family: 4, // Force IPv4
		});
	}
	return singleUseAgent;
}

/**
 * Shared axios configuration for all requests
 * @param {object} options - Additional axios options
 * @param {number} attempt - 1 for the first try, higher for a retry
 * @returns {object} - Complete axios config
 */
function getAxiosConfig(options = {}, attempt = 1) {
	const method = options.method || 'GET';

	return {
		...options,
		method,
		timeout: REQUEST_TIMEOUT_MS,
		headers: {
			'User-Agent': 'Mozilla/5.0 (compatible; Node.js)',
			'Accept': 'application/json, text/plain, */*',
			'Accept-Encoding': 'gzip, deflate, br',
			'Connection': 'keep-alive',
			...options?.headers,
		},
		httpsAgent: getHttpsAgent(method, attempt),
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
			const axiosConfig = getAxiosConfig(options, attempt);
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
