/**
 * The signed-in user's session on the website
 *
 * The Bible Brain API gives a user token (api_token) at sign-in and sign-up.
 * The /api proxy keeps it in an HttpOnly cookie, so the page's scripts never
 * see it, and sends it to the API on the user's own calls (notes, bookmarks,
 * highlights and profile). A second, readable cookie only says that a session
 * exists, so the page knows whether the user is signed in; it holds no token.
 *
 * Used by the server (apiProxyMiddleware.js, nextServer.js) and the browser
 * (pages/app.js, the sagas), so it is plain CommonJS with no dependencies.
 */

// HttpOnly: the user token. The name leaves out "bible_is" on purpose, so
// parseCookie (which reads every bible_is cookie for the page) never reads it.
const USER_TOKEN_COOKIE = 'dbp_user_token';
// Readable by the page: "1" while a session exists. Never holds the token.
const SIGNED_IN_COOKIE = 'bible_is_signed_in';

// "Stay signed in" keeps the session for 90 days; otherwise it ends when the
// browser closes. The API's tokens last a year, so the cookie ends first.
const STAY_SIGNED_IN_MS = 90 * 24 * 60 * 60 * 1000;

// The API's user tokens are 60 letters and digits (Str::random(60)); anything
// else in the cookie is ignored, so it can never change the header's form.
const USER_TOKEN_FORMAT = /^[A-Za-z0-9]{20,255}$/;

// The social sign-in providers the website offers. None for now: the API's
// social sign-in gives the website no user token, so Google and Facebook
// sign-in are turned off and their buttons hidden. The /api proxy
// does not forward /login/{provider} either. Any value not listed here is
// refused before it reaches a URL.
const SOCIAL_PROVIDERS = [];

/**
 * The value of one cookie in a Cookie header or document.cookie, or ''
 * @param {string} cookieHeader
 * @param {string} name
 * @returns {string}
 */
function readCookie(cookieHeader, name) {
	if (typeof cookieHeader !== 'string' || !cookieHeader) {
		return '';
	}
	const prefix = `${name}=`;
	const found = cookieHeader
		.split(';')
		.map((part) => part.trim())
		.find((part) => part.startsWith(prefix));
	return found ? found.slice(prefix.length) : '';
}

/**
 * The user token from a request's Cookie header, or '' when there is none or
 * it is not in the API's token form
 * @param {string} cookieHeader
 * @returns {string}
 */
function readUserToken(cookieHeader) {
	const token = readCookie(cookieHeader, USER_TOKEN_COOKIE);
	return USER_TOKEN_FORMAT.test(token) ? token : '';
}

/**
 * Whether the page has a session (the readable marker cookie is set)
 * @param {string} cookieString - document.cookie or a Cookie header
 * @returns {boolean}
 */
function hasSignedInMarker(cookieString) {
	return readCookie(cookieString, SIGNED_IN_COOKIE) === '1';
}

function isSocialProvider(provider) {
	return typeof provider === 'string' && SOCIAL_PROVIDERS.includes(provider);
}

/**
 * Cookie options for the session cookies (Express res.cookie options)
 * @param {object} options
 * @param {boolean} options.httpOnly
 * @param {boolean} options.secure - false only for local development over http
 * @param {boolean} [options.persistent] - "stay signed in"
 * @returns {object}
 */
function sessionCookieOptions({ httpOnly, secure, persistent = false }) {
	const options = {
		httpOnly,
		secure,
		sameSite: 'lax',
		path: '/',
	};
	if (persistent) {
		options.maxAge = STAY_SIGNED_IN_MS;
	}
	return options;
}

/**
 * Starts a session: the token in an HttpOnly cookie and the readable marker
 * @param {object} res - Express response
 * @param {string} token - the API's user token
 * @param {object} options
 * @param {boolean} options.secure
 * @param {boolean} [options.persistent]
 * @returns {boolean} - false when the token is not in the API's form (no cookie set)
 */
function startSession(res, token, { secure, persistent = false }) {
	if (!USER_TOKEN_FORMAT.test(token || '')) {
		return false;
	}
	res.cookie(
		USER_TOKEN_COOKIE,
		token,
		sessionCookieOptions({ httpOnly: true, secure, persistent }),
	);
	res.cookie(
		SIGNED_IN_COOKIE,
		'1',
		sessionCookieOptions({ httpOnly: false, secure, persistent }),
	);
	return true;
}

/**
 * Ends a session: clears both cookies
 * @param {object} res - Express response
 * @param {object} options
 * @param {boolean} options.secure
 */
function endSession(res, { secure }) {
	res.clearCookie(
		USER_TOKEN_COOKIE,
		sessionCookieOptions({ httpOnly: true, secure }),
	);
	res.clearCookie(
		SIGNED_IN_COOKIE,
		sessionCookieOptions({ httpOnly: false, secure }),
	);
}

module.exports = {
	SIGNED_IN_COOKIE,
	SOCIAL_PROVIDERS,
	STAY_SIGNED_IN_MS,
	USER_TOKEN_COOKIE,
	endSession,
	hasSignedInMarker,
	isSocialProvider,
	readCookie,
	readUserToken,
	sessionCookieOptions,
	startSession,
};
