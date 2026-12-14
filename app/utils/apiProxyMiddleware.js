/**
 * The /api proxy middleware used by nextServer.js
 *
 * Forwards the site's requests to the Bible Brain API and adds the API key
 * server-side, so the key is never sent to the browser. Only the routes and
 * methods listed in apiEndpointConfig.js are forwarded; every other request is
 * answered with a 404 here and never reaches the API.
 *
 * The signed-in user's token lives in an HttpOnly cookie (userSession.js).
 * The proxy keeps it from the sign-in and sign-up answers, sends it as a
 * Bearer token on the user's own calls, and revokes it at sign-out. The page's
 * scripts never see it.
 */

const { Buffer } = require('buffer');
const Busboy = require('busboy');
const FormData = require('form-data');
const {
	isForwardableParam,
	resolveApiRequest,
} = require('./apiEndpointConfig.js');
const { isM3U8Content } = require('./parseM3U8.js');
const { endSession, readUserToken, startSession } = require('./userSession.js');

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const HTTP_BAD_GATEWAY = 502;

// Multipart limits: the largest form the site sends is the profile picture
const MULTIPART_LIMITS = {
	fields: 50,
	fieldSize: 100 * 1024,
	files: 1,
	fileSize: 5 * 1024 * 1024,
};

const SIGN_IN_AGAIN = {
	error: { message: 'Please sign in again.', code: HTTP_UNAUTHORIZED },
};

const defaultApiConfig = () => ({
	apiKey: process.env.DBP_API_KEY,
	baseUrl: process.env.BASE_API_ROUTE,
});

const BODY_TOO_LARGE = 'BODY_TOO_LARGE';

/**
 * The body fields the browser may send on to the API. Field names follow the
 * same rule as query names (isForwardableParam): plain names only, never a
 * reserved one. The API's PHP rewrites other names (for example 'api[token'
 * or 'api.token' becomes 'api_token', and '_method' changes the HTTP method),
 * so a name that is not plain is dropped, not read the way PHP would read it.
 * @param {object} fields - top-level body fields
 * @returns {object}
 */
function withoutReservedFields(fields) {
	const copy = {};
	Object.entries(fields || {}).forEach(([name, value]) => {
		if (isForwardableParam(name)) {
			copy[name] = value;
		}
	});
	return copy;
}

function isPlainObject(value) {
	return (
		!!value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		!Buffer.isBuffer(value) &&
		Object.prototype.toString.call(value) === '[object Object]'
	);
}

/**
 * Reads a multipart body into a new form, files held in memory within the limits
 * @param {object} req - Express request (a readable stream)
 * @returns {Promise<FormData>}
 */
function readMultipart(req) {
	return new Promise((resolve, reject) => {
		const fields = {};
		const files = [];
		let tooLarge = false;
		const busboy = Busboy({ headers: req.headers, limits: MULTIPART_LIMITS });

		busboy.on('field', (name, value, info) => {
			if (info && (info.nameTruncated || info.valueTruncated)) {
				tooLarge = true;
			}
			fields[name] = value;
		});
		busboy.on('file', (name, stream, info) => {
			// File fields follow the same naming rule as the other fields
			if (!isForwardableParam(name)) {
				stream.resume();
				return;
			}
			const chunks = [];
			stream.on('data', (chunk) => chunks.push(chunk));
			stream.on('limit', () => {
				tooLarge = true;
			});
			stream.on('end', () => {
				files.push({ name, info, buffer: Buffer.concat(chunks) });
			});
		});
		busboy.on('fieldsLimit', () => {
			tooLarge = true;
		});
		busboy.on('filesLimit', () => {
			tooLarge = true;
		});
		busboy.on('error', reject);
		busboy.on('close', () => {
			if (tooLarge) {
				const error = new Error('Request body too large');
				error.code = BODY_TOO_LARGE;
				reject(error);
				return;
			}
			const formData = new FormData();
			Object.entries(withoutReservedFields(fields)).forEach(([name, value]) =>
				formData.append(name, value),
			);
			files.forEach(({ name, info, buffer }) =>
				formData.append(name, buffer, {
					filename: info.filename,
					contentType: info.mimeType,
				}),
			);
			resolve(formData);
		});
		req.pipe(busboy);
	});
}

/**
 * Adds the request body to the upstream call, without the server-only fields
 * @param {object} req - Express request (JSON and URL-encoded bodies already parsed)
 * @param {object} axiosConfig
 */
async function addRequestBody(req, axiosConfig) {
	const contentType = (req.headers && req.headers['content-type']) || '';

	if (contentType.includes('multipart/form-data')) {
		const formData = await readMultipart(req);
		axiosConfig.data = formData;
		Object.assign(axiosConfig.headers, formData.getHeaders());
	} else if (contentType.includes('application/x-www-form-urlencoded')) {
		axiosConfig.data = new URLSearchParams(
			withoutReservedFields(req.body),
		).toString();
		axiosConfig.headers['Content-Type'] = 'application/x-www-form-urlencoded';
	} else if (contentType.includes('application/json')) {
		axiosConfig.data = withoutReservedFields(req.body);
		axiosConfig.headers['Content-Type'] = 'application/json';
	}
}

/**
 * Takes the user token out of a sign-in or sign-up answer
 * (POST /login answers with the user, POST /users with { data: user })
 * @param {*} data - the API's answer
 * @returns {{ token: string, body: * }} - the token ('' if none) and the answer without it
 */
function takeUserToken(data) {
	if (!data || typeof data !== 'object') {
		return { token: '', body: data };
	}
	const body = { ...data };
	let token = '';
	if (typeof body.api_token === 'string') {
		token = body.api_token;
	}
	delete body.api_token;
	if (body.data && typeof body.data === 'object' && !Array.isArray(body.data)) {
		body.data = { ...body.data };
		if (!token && typeof body.data.api_token === 'string') {
			token = body.data.api_token;
		}
		delete body.data.api_token;
	}
	return { token, body };
}

// Limits on the API's error message passed on to a sign-in or sign-up form
const USER_MESSAGE_MAX_LENGTH = 300;
const USER_MESSAGE_MAX_FIELDS = 10;
const USER_MESSAGE_MAX_PER_FIELD = 5;
const USER_MESSAGE_FIELD_NAME = /^[A-Za-z0-9_.]{1,64}$/;

function capText(text) {
	return text.trim().slice(0, USER_MESSAGE_MAX_LENGTH);
}

/**
 * The API's message for the user from an error answer, text only: a string,
 * or field names each with a list of strings (the API's form validation).
 * Anything else in the answer is left out.
 * @param {*} data - the API's error answer, e.g. { error: { message, status_code } }
 * @returns {string|object|undefined}
 */
function userErrorMessage(data) {
	if (!isPlainObject(data)) {
		return undefined;
	}
	const message = isPlainObject(data.error) ? data.error.message : data.message;

	if (typeof message === 'string') {
		return capText(message) || undefined;
	}
	if (!isPlainObject(message)) {
		return undefined;
	}
	const fields = {};
	Object.entries(message)
		.slice(0, USER_MESSAGE_MAX_FIELDS)
		.forEach(([field, texts]) => {
			if (!USER_MESSAGE_FIELD_NAME.test(field) || !Array.isArray(texts)) {
				return;
			}
			const list = texts
				.filter((text) => typeof text === 'string')
				.map(capText)
				.filter(Boolean)
				.slice(0, USER_MESSAGE_MAX_PER_FIELD);
			if (list.length) {
				fields[field] = list;
			}
		});
	return Object.keys(fields).length ? fields : undefined;
}

/**
 * Only the listed top-level fields of a successful answer, each only when it
 * has the listed type (a number must be finite)
 * @param {*} data - the API's answer
 * @param {object} fields - field name to 'number' or 'string'
 * @returns {object}
 */
function pickAnswerFields(data, fields) {
	const picked = {};
	if (!isPlainObject(data)) {
		return picked;
	}
	Object.entries(fields).forEach(([name, type]) => {
		if (!Object.prototype.hasOwnProperty.call(data, name)) {
			return;
		}
		const value = data[name];
		if (
			typeof value === type &&
			(type !== 'number' || Number.isFinite(value))
		) {
			picked[name] = value;
		}
	});
	return picked;
}

/**
 * @param {object} options
 * @param {function} options.fetchUpstream - (axiosConfig, useCache) => response; serverCachedFetch in the server
 * @param {function} options.getCacheTTL - cache time in milliseconds
 * @param {function} [options.getApiConfig] - () => ({ apiKey, baseUrl })
 * @param {boolean} [options.secureCookies] - mark the session cookies Secure (false only for local http)
 * @param {boolean} [options.logRequests] - log each forwarded path (development)
 * @param {boolean} [options.logErrors] - log upstream errors (development and staging)
 * @returns {function} Express middleware (req, res)
 */
function createApiProxyMiddleware({
	fetchUpstream,
	getCacheTTL,
	getApiConfig = defaultApiConfig,
	secureCookies = true,
	logRequests = false,
	logErrors = false,
}) {
	return async function apiProxyMiddleware(req, res) {
		// Only the routes and methods the site uses are forwarded
		const target = resolveApiRequest(req.url, req.method);
		if (!target) {
			return res.status(HTTP_NOT_FOUND).json({ error: 'Not found' });
		}
		const { endpoint } = target;
		const userToken = readUserToken(req.headers && req.headers.cookie);
		const cookieOptions = { secure: secureCookies };

		// The user's own data needs the user's token: without one, sign in again
		if (endpoint.userToken === 'required' && !userToken) {
			endSession(res, cookieOptions);
			return res.status(HTTP_UNAUTHORIZED).json(SIGN_IN_AGAIN);
		}

		// Signing out without a session: nothing to revoke
		if (endpoint.session === 'end' && !userToken) {
			endSession(res, cookieOptions);
			return res.status(200).json({ message: 'Signed out' });
		}

		try {
			const { apiKey, baseUrl } = getApiConfig();

			if (!apiKey || !baseUrl) {
				return res.status(HTTP_INTERNAL_SERVER_ERROR).json({
					error: 'Server configuration error',
					message: 'Missing API credentials',
				});
			}

			// Append API key and version (v=4) server-side only. target.search is
			// already filtered by resolveApiRequest (isForwardableParam), and any
			// method override it adds comes from the allow-list, so it is used as is.
			const { search } = target;
			const separator = search ? '&' : '?';
			const fullUrl = `${baseUrl}${target.path}${search}${separator}key=${apiKey}&v=4`;

			if (logRequests) {
				// eslint-disable-next-line no-console
				console.log(
					'[API Proxy] Forwarding:',
					endpoint.method,
					`${target.path}${search}`,
				);
			}

			// Use normalized headers to ensure consistent API responses for both SSR and client-side requests
			const axiosConfig = {
				method: endpoint.method.toLowerCase(),
				url: fullUrl,
				headers: {
					'User-Agent': 'Mozilla/5.0 (compatible; Node.js)',
					Accept: 'application/json, text/plain, */*',
					'Accept-Encoding': 'gzip, deflate, br',
					Connection: 'keep-alive',
				},
			};

			if (endpoint.session === 'end') {
				// The API's sign-out reads the token from the request input to
				// revoke it, and the guard from the Bearer header
				axiosConfig.headers.Authorization = `Bearer ${userToken}`;
				axiosConfig.headers['Content-Type'] = 'application/x-www-form-urlencoded';
				axiosConfig.data = new URLSearchParams({
					api_token: userToken,
				}).toString();
			} else {
				if (endpoint.userToken === 'required') {
					axiosConfig.headers.Authorization = `Bearer ${userToken}`;
				}
				if (['POST', 'PUT', 'PATCH'].includes(endpoint.method)) {
					await addRequestBody(req, axiosConfig);
				}
			}

			const useCache = endpoint.method === 'GET' && endpoint.cacheable !== false;

			let response;
			try {
				response = await fetchUpstream(axiosConfig, useCache);
			} catch (error) {
				if (endpoint.session === 'end') {
					// Signed out here whatever the API says (the token may have expired)
					endSession(res, cookieOptions);
					return res.status(200).json({ message: 'Signed out' });
				}
				if (
					endpoint.userToken === 'required' &&
					error.response?.status === HTTP_UNAUTHORIZED
				) {
					// The API no longer accepts the token: end the session here too
					endSession(res, cookieOptions);
				}
				throw error;
			}

			let responseData = response.data;
			if (endpoint.session === 'start') {
				// A sign-in or sign-up answer is a JSON object. Anything else
				// (a string, a Buffer, an array) is not passed on, as it could
				// carry the token in a form that is not taken out.
				if (!isPlainObject(responseData)) {
					if (!userToken) {
						endSession(res, cookieOptions);
					}
					res.setHeader('Cache-Control', 'no-store');
					return res.status(HTTP_BAD_GATEWAY).json({
						error: 'API proxy error',
						message: 'Unexpected answer',
					});
				}
				const { token, body } = takeUserToken(responseData);
				responseData = body;
				if (token && response.status >= 200 && response.status < 300) {
					startSession(res, token, {
						...cookieOptions,
						persistent: target.staySignedIn,
					});
				}
			} else if (endpoint.session === 'end') {
				endSession(res, cookieOptions);
			}

			if (useCache) {
				const cacheTime = Math.floor(getCacheTTL() / 1000); // Convert milliseconds to seconds for Cache-Control
				res.setHeader('Cache-Control', `public, max-age=${cacheTime}`);
			} else {
				res.setHeader('Cache-Control', 'no-store');
			}

			// Routes that pass on only some fields answer with those fields alone
			if (endpoint.answerFields) {
				res.setHeader('Content-Type', 'application/json');
				return res
					.status(response.status)
					.json(pickAnswerFields(responseData, endpoint.answerFields));
			}

			// Forward appropriate headers from the API response
			const contentType = response.headers['content-type'] || 'application/json';
			const contentDisposition = response.headers['content-disposition'] || '';

			res.setHeader('Content-Type', contentType);
			res.setHeader('Content-Disposition', contentDisposition);

			// Check if this is M3U8 playlist content
			if (isM3U8Content(contentType)) {
				// Return M3U8 as plain text, properly decoding escaped newlines
				let m3u8Content = responseData;
				// Convert escaped newlines to actual newlines if needed
				if (typeof m3u8Content === 'string') {
					m3u8Content = m3u8Content.replace(/\\n/g, '\n');
				}
				return res.status(response.status).send(m3u8Content);
			}
			// Return the response data as JSON
			return res.status(response.status).json(responseData);
		} catch (error) {
			if (error.code === BODY_TOO_LARGE) {
				return res
					.status(HTTP_PAYLOAD_TOO_LARGE)
					.json({ error: 'Request body too large' });
			}

			if (logErrors) {
				// eslint-disable-next-line no-console
				console.error('[API Proxy Error]', error.message);
			}

			// Return appropriate error status
			const statusCode = error.response?.status || HTTP_INTERNAL_SERVER_ERROR;
			const errorMessage =
				error.response?.data?.message || error.message || 'API request failed';

			const body = { error: 'API proxy error', message: errorMessage };

			// Sign-in, sign-up and password reset: say why the API refused, from
			// its answer's text only (never a header or any other part of the body)
			if (
				endpoint.errorMessages === 'user' &&
				statusCode >= 400 &&
				statusCode < 500
			) {
				const apiMessage = userErrorMessage(error.response?.data);
				if (apiMessage) {
					body.apiMessage = apiMessage;
				}
			}

			return res.status(statusCode).json(body);
		}
	};
}

module.exports = {
	createApiProxyMiddleware,
	pickAnswerFields,
	takeUserToken,
	userErrorMessage,
};
