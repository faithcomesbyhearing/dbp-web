/**
 * API Endpoint Configuration
 *
 * The routes the site may request through the /api proxy, with their methods,
 * and how each one is handled. Anything not listed here is answered with a 404
 * by the proxy and never reaches the Bible Brain API.
 *
 * Pattern syntax:
 *   - Literal segment: '/languages'
 *   - Parameter segment: '/bibles/:bible_id' (matches /bibles/ENGESV)
 *   - Each parameter has a format (see PARAMETER_FORMATS); a parameter not
 *     listed there must be a plain id (letters, digits, '_' and '-')
 *   - Stream filenames may also contain URL-encoded spaces (%20)
 *
 * Settings per route:
 *   - cacheable: false turns off the server cache and the Cache-Control header
 *     for that route; allowed GET routes are cached unless they say otherwise,
 *     and other methods are never cached
 *   - userToken: 'required' - the call works on the signed-in user's own data:
 *     the proxy sends the user's token, and answers 401 itself without one
 *   - session: 'start' - a successful answer carries the user's token: the
 *     proxy keeps it in an HttpOnly cookie and takes it out of the answer
 *   - session: 'end' - signs the user out: the proxy revokes the token at the
 *     API and clears the session cookies
 *   - errorMessages: 'user' - on a 4xx answer the proxy passes on the API's
 *     message for the user (text only, capped: see apiProxyMiddleware.js), so
 *     the form can say why it failed; other routes answer a generic error
 *   - answerFields: { name: 'number' | 'string' } - a successful answer
 *     carries only these top-level fields, each only when it has that type;
 *     nothing else from the API's answer is passed on
 */

const ENDPOINT_CONFIG = [
	// Bible content (read only)
	{
		pattern: '/bibles',
		method: 'GET',
		description: 'Bibles for a language (version list)',
	},
	{
		pattern: '/bibles/:bible_id',
		method: 'GET',
		description: 'One Bible with its books and filesets',
	},
	{
		pattern: '/bibles/:bible_id/book',
		method: 'GET',
		description: 'Book metadata for a Bible',
	},
	{
		pattern: '/bibles/filesets/:fileset_id',
		method: 'GET',
		description: 'Fileset content for a book and chapter (text, audio, video)',
	},
	{
		pattern: '/bibles/filesets/:fileset_id/books',
		method: 'GET',
		description: 'Books in a fileset',
	},
	{
		pattern: '/bibles/filesets/:fileset_id/copyright',
		method: 'GET',
		description: 'Copyright for a fileset',
	},
	{
		pattern: '/bibles/filesets/:fileset_id/:book_id/:chapter',
		method: 'GET',
		description: 'Plain text for a chapter',
	},
	{
		pattern: '/bible/filesets/:fileset_id/:file_id/playlist.m3u8',
		method: 'GET',
		description: 'Audio and video stream playlist',
	},
	{
		pattern: '/bible/filesets/:fileset_id/:file_id/:stream_file',
		method: 'GET',
		description: 'Audio and video stream, named in a playlist',
	},
	{
		pattern: '/countries',
		method: 'GET',
		description: 'Countries (country picker)',
	},
	{
		pattern: '/languages',
		method: 'GET',
		description: 'Languages (language picker)',
	},
	{
		pattern: '/search',
		method: 'GET',
		description: 'Search the text of a Bible',
	},
	{
		pattern: '/arclight/jesus-film/languages',
		method: 'GET',
		description: 'Jesus Film languages',
	},
	{
		pattern: '/arclight/jesus-film/chapters',
		method: 'GET',
		// The page reads only the film's length; the rest of the answer
		// (chapter links built for direct API use) is not passed on
		answerFields: { duration_in_milliseconds: 'number' },
		description: 'Jesus Film chapters',
	},
	{
		pattern: '/arclight/jesus-film',
		method: 'GET',
		description: 'Jesus Film stream',
	},

	// Sign-in, sign-up, sign-out and password reset (no user token yet)
	{
		pattern: '/login',
		method: 'POST',
		cacheable: false,
		session: 'start',
		errorMessages: 'user',
		description: 'Sign in with email and password',
	},
	{
		pattern: '/users',
		method: 'POST',
		cacheable: false,
		session: 'start',
		errorMessages: 'user',
		description: 'Sign up',
	},
	{
		pattern: '/logout',
		method: 'POST',
		cacheable: false,
		session: 'end',
		description: 'Sign out',
	},
	{
		pattern: '/users/password/email',
		method: 'POST',
		cacheable: false,
		errorMessages: 'user',
		description: 'Send a password reset email',
	},
	{
		pattern: '/users/password/reset',
		method: 'POST',
		cacheable: false,
		errorMessages: 'user',
		description: 'Set a new password with a reset token',
	},

	// The signed-in user's own data: notes, bookmarks, highlights and profile
	{
		pattern: '/users/:user_id/notes',
		method: 'GET',
		cacheable: false,
		userToken: 'required',
		description: 'Get user notes',
	},
	{
		pattern: '/users/:user_id/notes',
		method: 'POST',
		cacheable: false,
		userToken: 'required',
		description: 'Add a note',
	},
	{
		pattern: '/users/:user_id/notes/:note_id',
		method: 'PUT',
		cacheable: false,
		userToken: 'required',
		description: 'Change a note',
	},
	{
		pattern: '/users/:user_id/notes/:note_id',
		method: 'DELETE',
		cacheable: false,
		userToken: 'required',
		description: 'Delete a note',
	},
	{
		pattern: '/users/:user_id/bookmarks',
		method: 'GET',
		cacheable: false,
		userToken: 'required',
		description: 'Get user bookmarks',
	},
	{
		pattern: '/users/:user_id/bookmarks',
		method: 'POST',
		cacheable: false,
		userToken: 'required',
		description: 'Add a bookmark',
	},
	{
		pattern: '/users/:user_id/bookmarks/:bookmark_id',
		method: 'DELETE',
		cacheable: false,
		userToken: 'required',
		description: 'Delete a bookmark',
	},
	{
		pattern: '/users/:user_id/highlights',
		method: 'GET',
		cacheable: false,
		userToken: 'required',
		description: 'Get user highlights',
	},
	{
		pattern: '/users/:user_id/highlights',
		method: 'POST',
		cacheable: false,
		userToken: 'required',
		description: 'Add a highlight',
	},
	{
		pattern: '/users/:user_id/highlights/:highlight_id',
		method: 'PUT',
		cacheable: false,
		userToken: 'required',
		description: 'Change a highlight colour',
	},
	{
		pattern: '/users/:user_id/highlights/:highlight_id',
		method: 'DELETE',
		cacheable: false,
		userToken: 'required',
		description: 'Delete a highlight',
	},
	{
		pattern: '/users/:user_id',
		method: 'PUT',
		cacheable: false,
		userToken: 'required',
		description: 'Change the profile (email, name, password)',
	},
	{
		pattern: '/users/:user_id',
		method: 'POST',
		cacheable: false,
		userToken: 'required',
		methodOverride: 'PUT',
		description: 'Change the profile picture (multipart, sent on as _method=PUT)',
	},
	{
		pattern: '/users/:user_id',
		method: 'DELETE',
		cacheable: false,
		userToken: 'required',
		description: 'Delete the account',
	},
];

// Words the API uses as fixed route names next to an id (for example
// /bibles/filesets/bulk/... or /users/password/...). An id parameter never
// takes one of them, so a pattern with an id can only reach the route it was
// written for.
const ROUTE_WORDS = new Set([
	'accounts',
	'annotations',
	'book',
	'books',
	'bookmarks',
	'bulk',
	'callback',
	'check',
	'chapter',
	'colors',
	'copyright',
	'defaults',
	'email',
	'filesets',
	'highlights',
	'links',
	'media',
	'notes',
	'password',
	'reset',
	'search',
	'types',
]);

const ID = /^[A-Za-z0-9_-]{1,64}$/;

const PARAMETER_FORMATS = {
	book_id: /^[A-Za-z0-9]{1,8}$/,
	chapter: /^[0-9]{1,4}$/,
	// a stream file named in a playlist, for example ENGESVN2DA_MAT_001-64kbps.m3u8
	stream_file: /^(?:[A-Za-z0-9_-]|%20){1,128}(\.(?:[A-Za-z0-9_-]|%20){1,16})*$/,
};

// Names the browser may send as query parameters or body fields: letters,
// digits and '_' only. PHP rewrites other characters in a name (for example
// 'api.token' becomes 'api_token', and 'echo[]' becomes an array), so a name
// that is not plain is never forwarded.
const SAFE_PARAM_NAME = /^[A-Za-z0-9_]+$/;
// Names the browser may not choose even when they are plain: the proxy adds the
// API key and version itself, the user token only ever comes from the session
// cookie, and the API reads the rest as instructions ('_method' changes the
// HTTP method, 'echo' reflects the request including the key, the social
// sign-in ones create or sign in users). 'pretty' stays: the sign-in and
// sign-up requests send it.
const RESERVED_PARAMS = new Set([
	'v',
	'key',
	'api_token',
	'_method',
	'echo',
	'format',
	'reply',
	'callback',
	'jsonp',
	'social_provider_id',
	'social_provider_user_id',
	'autocreate',
]);
/**
 * Whether the browser may send a query parameter or body field of this name on
 * to the API
 * @param {string} name - The parameter name
 * @returns {boolean}
 */
function isForwardableParam(name) {
	return (
		typeof name === 'string' &&
		SAFE_PARAM_NAME.test(name) &&
		!RESERVED_PARAMS.has(name.toLowerCase())
	);
}

// A parameter for the proxy itself, never sent to the API: "stay signed in"
// on a sign-in (session: 'start') request.
const STAY_SIGNED_IN_PARAM = 'stay_signed_in';

// Percent signs are checked per segment below; only %20 in a stream filename
// is allowed by the matching route.
const PATH_CHARACTERS = /^[A-Za-z0-9/._%-]+$/;
// One path segment: a name, optionally with dot-separated parts. Rules out
// empty segments ('//', a trailing '/'), '.' and '..', and leading or doubled dots.
const SEGMENT = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;
const STREAM_SEGMENT = /^(?:[A-Za-z0-9_-]|%20)+(\.(?:[A-Za-z0-9_-]|%20)+)*$/;

function segmentMatches(patternSegment, segment) {
	if (!patternSegment.startsWith(':')) {
		return patternSegment === segment;
	}
	const name = patternSegment.slice(1);
	const format = PARAMETER_FORMATS[name] || ID;
	return format.test(segment) && !ROUTE_WORDS.has(segment.toLowerCase());
}

/**
 * Splits a path into its segments if it is a clean, absolute path, or returns
 * null. A clean path is normalised: only the final segment may contain encoded
 * spaces, and there are no '.' or '..' segments, empty segments or backslashes.
 * Route matching restricts encoded spaces to stream filenames.
 * @param {string} path - The API path (e.g., '/bibles/ENGESV')
 * @returns {string[]|null}
 */
function cleanSegments(path) {
	if (typeof path !== 'string' || !path.startsWith('/')) {
		return null;
	}
	if (!PATH_CHARACTERS.test(path)) {
		return null;
	}
	const segments = path.split('/').slice(1);
	if (
		!segments.every(
			(segment, index) =>
				SEGMENT.test(segment) ||
				(index === segments.length - 1 && STREAM_SEGMENT.test(segment)),
		)
	) {
		return null;
	}
	// The same path after URL normalisation; with the rules above they are
	// always equal, and this keeps it that way if the rules change
	if (new URL(path, 'http://localhost').pathname !== path) {
		return null;
	}
	return segments;
}

/**
 * Check if an endpoint path matches a pattern
 * Pattern format: /bibles/:bible_id/book -> matches /bibles/ENGESV/book
 * @param {string} pattern - Pattern with :placeholder segments
 * @param {string} path - Actual path to match
 * @returns {boolean} - True if path matches pattern
 */
function matchesPattern(pattern, path) {
	const segments = cleanSegments(path);
	const patternSegments = pattern.split('/').slice(1);
	return (
		!!segments &&
		segments.length === patternSegments.length &&
		patternSegments.every((p, index) => segmentMatches(p, segments[index]))
	);
}

/**
 * Finds the allowed endpoint for a path and method
 * @param {string} path - The API path (e.g., '/languages', '/bibles/ENGESV')
 * @param {string} method - HTTP method
 * @returns {object|null} - Endpoint config if allowed, null if not
 */
function findAllowedEndpoint(path, method) {
	const upperMethod = typeof method === 'string' ? method.toUpperCase() : '';

	return (
		ENDPOINT_CONFIG.find(
			(endpoint) =>
				endpoint.method === upperMethod && matchesPattern(endpoint.pattern, path),
		) || null
	);
}

/**
 * Kept for callers of the earlier name: the allowed endpoint's config, or null
 * @param {string} path - The API path
 * @param {string} method - HTTP method
 * @returns {object|null}
 */
function isEndpointNoCache(path, method) {
	return findAllowedEndpoint(path, method);
}

/**
 * Works out what an /api request may ask the Bible Brain API for.
 * @param {string} url - The request URL below /api (e.g., '/bibles?language_code=6414')
 * @param {string} method - HTTP method
 * @returns {{ path: string, search: string, endpoint: object, staySignedIn: boolean }|null}
 *   The upstream path and query string (without the server-only parameters),
 *   or null when the request is not one the site makes
 */
function resolveApiRequest(url, method) {
	if (typeof url !== 'string') {
		return null;
	}
	const queryStart = url.indexOf('?');
	let path = queryStart === -1 ? url : url.slice(0, queryStart);
	const query = queryStart === -1 ? '' : url.slice(queryStart + 1);

	// A path that still starts with /api (from /api/api/...) is read below it
	if (path === '/api' || path.startsWith('/api/')) {
		path = path.slice('/api'.length);
	}

	const endpoint = findAllowedEndpoint(path, method);
	if (!endpoint) {
		return null;
	}

	const params = new URLSearchParams(query);
	const refused = [...new Set([...params.keys()])].filter(
		(name) => !isForwardableParam(name),
	);
	refused.forEach((name) => params.delete(name));
	const staySignedIn =
		endpoint.session === 'start' && params.get(STAY_SIGNED_IN_PARAM) === 'true';
	params.delete(STAY_SIGNED_IN_PARAM);
	// The one request that needs the API's method override (the profile
	// picture) gets it from the allow-list, never from the browser
	if (endpoint.methodOverride) {
		params.append('_method', endpoint.methodOverride);
	}
	const queryString = params.toString();

	return {
		path,
		search: queryString ? `?${queryString}` : '',
		endpoint,
		staySignedIn,
	};
}

module.exports = {
	ENDPOINT_CONFIG,
	RESERVED_PARAMS,
	STAY_SIGNED_IN_PARAM,
	findAllowedEndpoint,
	isEndpointNoCache,
	isForwardableParam,
	matchesPattern,
	resolveApiRequest,
};
