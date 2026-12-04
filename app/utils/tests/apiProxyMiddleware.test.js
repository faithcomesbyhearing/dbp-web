import { Buffer } from 'buffer';
import { Readable } from 'stream';
import FormData from 'form-data';
import {
	createApiProxyMiddleware,
	takeUserToken,
} from '../apiProxyMiddleware';

const API_CONFIG = { apiKey: 'test-key', baseUrl: 'http://api.test' };
// A made-up token in the API's form (60 letters and digits)
const USER_TOKEN = `${'T'.repeat(30)}${'0123456789'.repeat(3)}`;
const TOKEN_COOKIE = `bible_is_theme=paper; dbp_user_token=${USER_TOKEN}; bible_is_signed_in=1`;

function createResponse() {
	const res = {
		statusCode: null,
		body: undefined,
		sent: undefined,
		headers: {},
		cookies: {},
		cleared: {},
	};
	res.status = jest.fn((code) => {
		res.statusCode = code;
		return res;
	});
	res.json = jest.fn((body) => {
		res.body = body;
		return res;
	});
	res.send = jest.fn((body) => {
		res.sent = body;
		return res;
	});
	res.setHeader = jest.fn((name, value) => {
		res.headers[name] = value;
	});
	res.cookie = jest.fn((name, value, options) => {
		res.cookies[name] = { value, options };
		return res;
	});
	res.clearCookie = jest.fn((name, options) => {
		res.cleared[name] = options;
		return res;
	});
	return res;
}

function upstreamAnswer(data, status = 200) {
	return jest.fn().mockResolvedValue({
		status,
		headers: { 'content-type': 'application/json' },
		data,
	});
}

function createProxy(overrides = {}) {
	const fetchUpstream =
		overrides.fetchUpstream || upstreamAnswer({ data: [{ abbr: 'ENGESV' }] });
	const middleware = createApiProxyMiddleware({
		getCacheTTL: () => 300000,
		getApiConfig: () => API_CONFIG,
		...overrides,
		fetchUpstream,
	});
	return { middleware, fetchUpstream };
}

async function send(middleware, url, method = 'GET', extra = {}) {
	const res = createResponse();
	await middleware({ url, method, headers: {}, ...extra }, res);
	return res;
}

function multipartRequest(url, method, formData, cookie = TOKEN_COOKIE) {
	const req = Readable.from([formData.getBuffer()]);
	req.url = url;
	req.method = method;
	req.headers = { ...formData.getHeaders(), cookie };
	return req;
}

describe('apiProxyMiddleware', () => {
	describe('content routes', () => {
		it('forwards an allowed GET with the key and version added server-side', async () => {
			const { middleware, fetchUpstream } = createProxy();
			const res = await send(middleware, '/bibles?language_code=6414&v=4');

			expect(fetchUpstream).toHaveBeenCalledTimes(1);
			const [axiosConfig, useCache] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe('get');
			expect(axiosConfig.url).toBe(
				'http://api.test/bibles?language_code=6414&key=test-key&v=4',
			);
			expect(axiosConfig.data).toBeUndefined();
			expect(axiosConfig.headers.Authorization).toBeUndefined();
			expect(useCache).toBe(true);
			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({ data: [{ abbr: 'ENGESV' }] });
			expect(res.headers['Cache-Control']).toBe('public, max-age=300');
			expect(res.headers['Content-Type']).toBe('application/json');
		});

		it('adds the key with ? when the request has no query', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(middleware, '/bibles/ENGESV/book');

			expect(fetchUpstream.mock.calls[0][0].url).toBe(
				'http://api.test/bibles/ENGESV/book?key=test-key&v=4',
			);
		});

		it('never sends the user token on a content route', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(middleware, '/bibles/ENGESV', 'GET', {
				headers: { cookie: TOKEN_COOKIE },
			});

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.headers.Authorization).toBeUndefined();
			expect(axiosConfig.url).not.toContain(USER_TOKEN);
		});

		it('sends stream playlists as text', async () => {
			const fetchUpstream = jest.fn().mockResolvedValue({
				status: 200,
				headers: {
					'content-type': 'application/x-mpegURL',
					'content-disposition': 'attachment; filename="MRK.m3u8"',
				},
				data: '#EXTM3U\\n#EXT-X-STREAM-INF:PROGRAM-ID=1',
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(
				middleware,
				'/bible/filesets/ENGESVP2DV/MRK-1-1-17/playlist.m3u8',
			);

			expect(fetchUpstream.mock.calls[0][0].url).toBe(
				'http://api.test/bible/filesets/ENGESVP2DV/MRK-1-1-17/playlist.m3u8?key=test-key&v=4',
			);
			expect(res.statusCode).toBe(200);
			expect(res.sent).toBe('#EXTM3U\n#EXT-X-STREAM-INF:PROGRAM-ID=1');
			expect(res.headers['Content-Disposition']).toBe(
				'attachment; filename="MRK.m3u8"',
			);
		});
	});

	describe('refused requests', () => {
		it.each([
			['GET', '/users'],
			['GET', '/users/123'],
			['DELETE', '/users'],
			['GET', '/users/123/annotations/ENGESV/MAT/1'],
			['PATCH', '/users/123/notes/9'],
			['GET', '/login/github'],
			['GET', '/login/google/callback?code=abc'],
			['GET', '/logout'],
			['POST', '/token/validate'],
			['GET', '/accounts'],
			['GET', '/profile'],
			['POST', '/bibles'],
			['PUT', '/bibles/ENGESV'],
			['DELETE', '/bibles/filesets/ENGESVN2DA'],
			['HEAD', '/bibles'],
			['GET', '/bibles/../users/123/notes'],
			['GET', '/bibles/%2e%2e/users/123/notes'],
			['GET', '/bibles/ENGESV%2F..%2Fusers'],
			['GET', '//users/123/notes'],
			['DELETE', '/users/123/notes/../../456/notes/9'],
			['GET', '/'],
		])(
			'answers %s %s with a 404 and never calls the API',
			async (method, url) => {
				const { middleware, fetchUpstream } = createProxy();
				const res = await send(middleware, url, method, {
					headers: { cookie: TOKEN_COOKIE },
				});

				expect(fetchUpstream).not.toHaveBeenCalled();
				expect(res.statusCode).toBe(404);
				expect(res.body).toEqual({ error: 'Not found' });
				expect(res.headers['Cache-Control']).toBeUndefined();
			},
		);

		it('refuses before looking at the API settings', async () => {
			const getApiConfig = jest.fn(() => API_CONFIG);
			const { middleware, fetchUpstream } = createProxy({ getApiConfig });
			const res = await send(middleware, '/accounts');

			expect(res.statusCode).toBe(404);
			expect(getApiConfig).not.toHaveBeenCalled();
			expect(fetchUpstream).not.toHaveBeenCalled();
		});

		it('returns a 500 when the API settings are missing', async () => {
			const { middleware, fetchUpstream } = createProxy({
				getApiConfig: () => ({ apiKey: '', baseUrl: '' }),
			});
			const res = await send(middleware, '/languages');

			expect(fetchUpstream).not.toHaveBeenCalled();
			expect(res.statusCode).toBe(500);
			expect(res.body).toEqual({
				error: 'Server configuration error',
				message: 'Missing API credentials',
			});
		});
	});

	describe('the user token on user routes', () => {
		it.each([
			['GET', '/users/123/notes?limit=150'],
			['GET', '/users/123/bookmarks'],
			['GET', '/users/123/highlights'],
			['DELETE', '/users/123/notes/9'],
			['DELETE', '/users/123/bookmarks/9'],
			['DELETE', '/users/123/highlights/9'],
			['DELETE', '/users/123'],
		])('sends %s %s with the Bearer token', async (method, url) => {
			const { middleware, fetchUpstream } = createProxy();
			const res = await send(middleware, url, method, {
				headers: { cookie: TOKEN_COOKIE },
			});

			expect(fetchUpstream).toHaveBeenCalledTimes(1);
			const [axiosConfig, useCache] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe(method.toLowerCase());
			expect(axiosConfig.headers.Authorization).toBe(`Bearer ${USER_TOKEN}`);
			// The token goes in the header only, never in the URL
			expect(axiosConfig.url).not.toContain(USER_TOKEN);
			expect(axiosConfig.url).not.toContain('api_token');
			expect(useCache).toBe(false);
			expect(res.statusCode).toBe(200);
			expect(res.headers['Cache-Control']).toBe('no-store');
		});

		it.each([
			['GET', '/users/123/notes'],
			['POST', '/users/123/notes'],
			['PUT', '/users/123/notes/9'],
			['DELETE', '/users/123/highlights/9'],
			['PUT', '/users/123'],
			['POST', '/users/123'],
		])(
			'answers %s %s with 401 and never calls the API without a token',
			async (method, url) => {
				const { middleware, fetchUpstream } = createProxy();
				const res = await send(middleware, url, method, {
					headers: { cookie: 'bible_is_signed_in=1; bible_is_user_id=123' },
				});

				expect(fetchUpstream).not.toHaveBeenCalled();
				expect(res.statusCode).toBe(401);
				expect(res.body).toEqual({
					error: { message: 'Please sign in again.', code: 401 },
				});
				// The page's marker goes too, so the page signs out
				expect(Object.keys(res.cleared).sort()).toEqual([
					'bible_is_signed_in',
					'dbp_user_token',
				]);
			},
		);

		it.each([
			'dbp_user_token=short',
			'dbp_user_token=abc%20def%20ghi%20jkl%20mno%20pqr',
			`dbp_user_token=${USER_TOKEN}\r\nX-Other: 1`,
			`dbp_user_token=${'a'.repeat(256)}`,
			`xdbp_user_token=${USER_TOKEN}`,
		])('ignores a token cookie not in the API form: %s', async (cookie) => {
			const { middleware, fetchUpstream } = createProxy();
			const res = await send(middleware, '/users/123/notes', 'GET', {
				headers: { cookie },
			});

			expect(fetchUpstream).not.toHaveBeenCalled();
			expect(res.statusCode).toBe(401);
		});

		it('drops an api_token or key the browser puts in the query', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(
				middleware,
				'/users/123/notes?api_token=someone-elses&key=other-key&limit=5',
				'GET',
				{ headers: { cookie: TOKEN_COOKIE } },
			);

			expect(fetchUpstream.mock.calls[0][0].url).toBe(
				'http://api.test/users/123/notes?limit=5&key=test-key&v=4',
			);
		});

		it('ends the session when the API refuses the token', async () => {
			const error = new Error('Request failed');
			error.response = { status: 401, data: { message: 'Unauthorized' } };
			const fetchUpstream = jest.fn().mockRejectedValue(error);
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users/123/notes', 'GET', {
				headers: { cookie: TOKEN_COOKIE },
			});

			expect(res.statusCode).toBe(401);
			expect(Object.keys(res.cleared).sort()).toEqual([
				'bible_is_signed_in',
				'dbp_user_token',
			]);
		});

		it('keeps the session when the API refuses for another reason', async () => {
			const error = new Error('Request failed');
			error.response = { status: 403, data: { message: 'Forbidden' } };
			const fetchUpstream = jest.fn().mockRejectedValue(error);
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users/123/notes', 'GET', {
				headers: { cookie: TOKEN_COOKIE },
			});

			expect(res.statusCode).toBe(403);
			expect(res.clearCookie).not.toHaveBeenCalled();
		});
	});

	describe('request bodies', () => {
		it('forwards a JSON body without api_token or key fields', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(middleware, '/users/123/notes/9?pretty=true', 'PUT', {
				headers: { cookie: TOKEN_COOKIE, 'content-type': 'application/json' },
				body: { notes: 'text', api_token: 'other', key: 'other' },
			});

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe('put');
			expect(axiosConfig.data).toEqual({ notes: 'text' });
			expect(axiosConfig.headers['Content-Type']).toBe('application/json');
			expect(axiosConfig.headers.Authorization).toBe(`Bearer ${USER_TOKEN}`);
		});

		it('forwards a URL-encoded body without api_token or key fields', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(middleware, '/users/password/email', 'POST', {
				headers: {
					'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
				},
				body: { email: 'reader@example.com', api_token: 'x' },
			});

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.data).toBe('email=reader%40example.com');
			expect(axiosConfig.headers['Content-Type']).toBe(
				'application/x-www-form-urlencoded',
			);
			expect(axiosConfig.headers.Authorization).toBeUndefined();
		});

		it('forwards a multipart form with its fields, without api_token', async () => {
			const form = new FormData();
			form.append('book_id', 'MAT');
			form.append('user_id', '123');
			form.append('api_token', 'someone-elses');
			const { middleware, fetchUpstream } = createProxy();
			const res = createResponse();
			await middleware(
				multipartRequest('/users/123/highlights?limit=1000', 'POST', form),
				res,
			);

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe('post');
			expect(axiosConfig.headers['content-type']).toMatch(
				/^multipart\/form-data; boundary=/,
			);
			const sent = axiosConfig.data.getBuffer().toString();
			expect(sent).toContain('name="book_id"');
			expect(sent).toContain('name="user_id"');
			expect(sent).not.toContain('api_token');
			expect(sent).not.toContain('someone-elses');
			expect(axiosConfig.headers.Authorization).toBe(`Bearer ${USER_TOKEN}`);
			expect(res.statusCode).toBe(200);
		});

		it('forwards the profile picture as a file', async () => {
			const form = new FormData();
			form.append('avatar', Buffer.from('picture-bytes'), {
				filename: 'me.png',
				contentType: 'image/png',
			});
			form.append('_method', 'PUT');
			const { middleware, fetchUpstream } = createProxy();
			await middleware(
				multipartRequest('/users/123', 'POST', form),
				createResponse(),
			);

			const sent = fetchUpstream.mock.calls[0][0].data.getBuffer().toString();
			expect(sent).toContain('name="avatar"; filename="me.png"');
			expect(sent).toContain('Content-Type: image/png');
			expect(sent).toContain('picture-bytes');
			expect(sent).toContain('name="_method"');
		});

		it('answers 413 to a file over the limit and never calls the API', async () => {
			const form = new FormData();
			form.append('avatar', Buffer.alloc(5 * 1024 * 1024 + 1), {
				filename: 'big.png',
				contentType: 'image/png',
			});
			const { middleware, fetchUpstream } = createProxy();
			const res = createResponse();
			await middleware(multipartRequest('/users/123', 'POST', form), res);

			expect(fetchUpstream).not.toHaveBeenCalled();
			expect(res.statusCode).toBe(413);
		});

		it('sends no body on a DELETE', async () => {
			const { middleware, fetchUpstream } = createProxy();
			await send(middleware, '/users/123/notes/9', 'DELETE', {
				headers: { cookie: TOKEN_COOKIE, 'content-type': 'application/json' },
				body: { notes: 'x' },
			});

			expect(fetchUpstream.mock.calls[0][0].data).toBeUndefined();
		});
	});

	describe('sign-in and sign-up keep the token', () => {
		const signInForm = () => {
			const form = new FormData();
			form.append('email', 'reader@example.com');
			form.append('password', 'not-a-real-password');
			return form;
		};

		it('keeps the token from a sign-in in an HttpOnly cookie and takes it out of the answer', async () => {
			const fetchUpstream = upstreamAnswer({
				id: 'abc123',
				email: 'reader@example.com',
				api_token: USER_TOKEN,
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(
				multipartRequest('/login?pretty=true&project_id=1', 'POST', signInForm(), ''),
				res,
			);

			const [axiosConfig, useCache] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.url).toBe(
				'http://api.test/login?pretty=true&project_id=1&key=test-key&v=4',
			);
			expect(axiosConfig.headers.Authorization).toBeUndefined();
			expect(useCache).toBe(false);

			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({ id: 'abc123', email: 'reader@example.com' });
			expect(JSON.stringify(res.body)).not.toContain(USER_TOKEN);

			expect(res.cookies.dbp_user_token).toEqual({
				value: USER_TOKEN,
				options: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
			});
			expect(res.cookies.bible_is_signed_in).toEqual({
				value: '1',
				options: { httpOnly: false, secure: true, sameSite: 'lax', path: '/' },
			});
		});

		it('keeps the session for 30 days when the user stays signed in', async () => {
			const fetchUpstream = upstreamAnswer({ id: 'abc123', api_token: USER_TOKEN });
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(
				multipartRequest('/login?stay_signed_in=true', 'POST', signInForm(), ''),
				res,
			);

			expect(fetchUpstream.mock.calls[0][0].url).toBe(
				'http://api.test/login?key=test-key&v=4',
			);
			const thirtyDays = 30 * 24 * 60 * 60 * 1000;
			expect(res.cookies.dbp_user_token.options.maxAge).toBe(thirtyDays);
			expect(res.cookies.bible_is_signed_in.options.maxAge).toBe(thirtyDays);
		});

		it('keeps the token from a sign-up (the user is in data)', async () => {
			const fetchUpstream = upstreamAnswer({
				data: { id: 'abc123', email: 'reader@example.com', api_token: USER_TOKEN },
				meta: { success: 'User created' },
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(
				multipartRequest('/users?pretty=true', 'POST', signInForm(), ''),
				res,
			);

			expect(res.body).toEqual({
				data: { id: 'abc123', email: 'reader@example.com' },
				meta: { success: 'User created' },
			});
			expect(res.cookies.dbp_user_token.value).toBe(USER_TOKEN);
			expect(res.cookies.dbp_user_token.options.maxAge).toBeUndefined();
		});

		it('sets no cookie when the sign-in answer has no token', async () => {
			const fetchUpstream = upstreamAnswer({ id: 'abc123' });
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(multipartRequest('/login', 'POST', signInForm(), ''), res);

			expect(res.cookie).not.toHaveBeenCalled();
			expect(res.body).toEqual({ id: 'abc123' });
		});

		it('sets no cookie when the token is not in the API form, and never passes it on', async () => {
			const fetchUpstream = upstreamAnswer({
				id: 'abc123',
				api_token: 'bad token; Path=/',
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(multipartRequest('/login', 'POST', signInForm(), ''), res);

			expect(res.cookie).not.toHaveBeenCalled();
			expect(res.body).toEqual({ id: 'abc123' });
		});

		it('sets no cookie on a failed sign-in', async () => {
			const error = new Error('Request failed');
			error.response = { status: 401, data: { message: 'Invalid credentials' } };
			const fetchUpstream = jest.fn().mockRejectedValue(error);
			const { middleware } = createProxy({ fetchUpstream });
			const res = createResponse();
			await middleware(multipartRequest('/login', 'POST', signInForm(), ''), res);

			expect(res.cookie).not.toHaveBeenCalled();
			expect(res.statusCode).toBe(401);
		});

		it('leaves Secure off only when told to (local http development)', async () => {
			const fetchUpstream = upstreamAnswer({ id: 'abc123', api_token: USER_TOKEN });
			const { middleware } = createProxy({ fetchUpstream, secureCookies: false });
			const res = createResponse();
			await middleware(multipartRequest('/login', 'POST', signInForm(), ''), res);

			expect(res.cookies.dbp_user_token.options.secure).toBe(false);
			expect(res.cookies.dbp_user_token.options.httpOnly).toBe(true);
		});
	});

	describe('sign-out', () => {
		it('revokes the token at the API and clears the cookies', async () => {
			const fetchUpstream = upstreamAnswer('User logged out');
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/logout', 'POST', {
				headers: { cookie: TOKEN_COOKIE },
				body: { api_token: 'someone-elses' },
			});

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe('post');
			expect(axiosConfig.url).toBe('http://api.test/logout?key=test-key&v=4');
			expect(axiosConfig.headers.Authorization).toBe(`Bearer ${USER_TOKEN}`);
			expect(axiosConfig.data).toBe(`api_token=${USER_TOKEN}`);
			expect(res.statusCode).toBe(200);
			expect(Object.keys(res.cleared).sort()).toEqual([
				'bible_is_signed_in',
				'dbp_user_token',
			]);
			expect(res.cleared.dbp_user_token).toMatchObject({
				httpOnly: true,
				path: '/',
			});
		});

		it('clears the cookies without calling the API when there is no token', async () => {
			const { middleware, fetchUpstream } = createProxy();
			const res = await send(middleware, '/logout', 'POST', {
				headers: { cookie: 'bible_is_signed_in=1' },
			});

			expect(fetchUpstream).not.toHaveBeenCalled();
			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({ message: 'Signed out' });
			expect(Object.keys(res.cleared).sort()).toEqual([
				'bible_is_signed_in',
				'dbp_user_token',
			]);
		});

		it('signs out here even when the API refuses', async () => {
			const error = new Error('Request failed');
			error.response = { status: 401, data: { message: 'Unauthorized' } };
			const fetchUpstream = jest.fn().mockRejectedValue(error);
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/logout', 'POST', {
				headers: { cookie: TOKEN_COOKIE },
			});

			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({ message: 'Signed out' });
			expect(Object.keys(res.cleared)).toHaveLength(2);
		});
	});

	describe('errors', () => {
		it('passes on the API error status and message', async () => {
			const error = new Error('Request failed');
			error.response = { status: 404, data: { message: 'Bible not found' } };
			const fetchUpstream = jest.fn().mockRejectedValue(error);
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/bibles/XXXXXX');

			expect(res.statusCode).toBe(404);
			expect(res.body).toEqual({
				error: 'API proxy error',
				message: 'Bible not found',
			});
		});

		it('returns a 500 when the API cannot be reached', async () => {
			const fetchUpstream = jest.fn().mockRejectedValue(new Error('timeout'));
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/countries');

			expect(res.statusCode).toBe(500);
			expect(res.body).toEqual({ error: 'API proxy error', message: 'timeout' });
		});
	});

	describe('takeUserToken', () => {
		it('takes the token from the top level or from data', () => {
			expect(takeUserToken({ id: 1, api_token: 'a' })).toEqual({
				token: 'a',
				body: { id: 1 },
			});
			expect(takeUserToken({ data: { id: 1, api_token: 'b' } })).toEqual({
				token: 'b',
				body: { data: { id: 1 } },
			});
		});

		it('leaves other answers as they are', () => {
			expect(takeUserToken('text')).toEqual({ token: '', body: 'text' });
			expect(takeUserToken(null)).toEqual({ token: '', body: null });
			expect(takeUserToken({ data: [1, 2] })).toEqual({
				token: '',
				body: { data: [1, 2] },
			});
		});

		it('does not change the answer it was given', () => {
			const answer = { data: { id: 1, api_token: 'b' } };
			takeUserToken(answer);
			expect(answer.data.api_token).toBe('b');
		});
	});
});
