import { Buffer } from 'buffer';
import { Readable } from 'stream';
import FormData from 'form-data';
import {
	createApiProxyMiddleware,
	pickAnswerFields,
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

		it('forwards a Covenant stream filename with its encoded space intact', async () => {
			const { middleware, fetchUpstream } = createProxy();
			const res = await send(
				middleware,
				'/bible/filesets/BFBCOVS2DV/C01-1-1-1/COVENANT_SEGMENT%2001_Bareli_Maharashtra_Pauri_av360p.m3u8?verse_end=1&verse_start=1',
			);

			expect(fetchUpstream.mock.calls[0][0].url).toBe(
				'http://api.test/bible/filesets/BFBCOVS2DV/C01-1-1-1/COVENANT_SEGMENT%2001_Bareli_Maharashtra_Pauri_av360p.m3u8?verse_end=1&verse_start=1&key=test-key&v=4',
			);
			expect(res.statusCode).toBe(200);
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

		it('forwards the profile picture as a file, with the method override from the allow-list', async () => {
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

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.method).toBe('post');
			const sent = axiosConfig.data.getBuffer().toString();
			expect(sent).toContain('name="avatar"; filename="me.png"');
			expect(sent).toContain('Content-Type: image/png');
			expect(sent).toContain('picture-bytes');
			// The browser's _method is not forwarded in the body; the proxy
			// adds the one override the allow-list names, once, in the URL
			expect(sent).not.toContain('name="_method"');
			expect(axiosConfig.url).toBe(
				'http://api.test/users/123?_method=PUT&key=test-key&v=4',
			);
			expect(axiosConfig.url.match(/_method=/g)).toHaveLength(1);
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

		it('keeps the session for 90 days when the user stays signed in', async () => {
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
			const ninetyDays = 90 * 24 * 60 * 60 * 1000;
			expect(res.cookies.dbp_user_token.options.maxAge).toBe(ninetyDays);
			expect(res.cookies.bible_is_signed_in.options.maxAge).toBe(ninetyDays);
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

	describe('reserved parameters on sign-in and sign-up', () => {
		const RESERVED = {
			social_provider_id: 'google',
			social_provider_user_id: 'someone-else',
			autocreate: '1',
			format: 'xml',
			reply: 'xml',
			callback: 'steal',
			jsonp: 'steal',
		};
		const RESERVED_NAMES = Object.keys(RESERVED);
		const PATHS = ['/login', '/users'];

		const expectNoReserved = (text) => {
			RESERVED_NAMES.forEach((name) => expect(text).not.toContain(name));
			['someone-else', 'steal', 'xml'].forEach((value) =>
				expect(text).not.toContain(value),
			);
		};

		PATHS.forEach((path) => {
			it(`drops them from the query of POST ${path}, keeping pretty and project_id`, async () => {
				const { middleware, fetchUpstream } = createProxy({
					fetchUpstream: upstreamAnswer({ id: 'abc123' }),
				});
				const query = new URLSearchParams({
					...RESERVED,
					pretty: '1',
					project_id: 'p1',
				}).toString();
				await send(middleware, `${path}?${query}`, 'POST', {
					headers: { 'content-type': 'application/json' },
					body: { email: 'reader@example.com', password: 'not-a-real-password' },
				});

				const [axiosConfig] = fetchUpstream.mock.calls[0];
				expectNoReserved(axiosConfig.url);
				expect(axiosConfig.url).toBe(
					`http://api.test${path}?pretty=1&project_id=p1&key=test-key&v=4`,
				);
			});

			it(`drops them from a JSON body of POST ${path}`, async () => {
				const { middleware, fetchUpstream } = createProxy({
					fetchUpstream: upstreamAnswer({ id: 'abc123' }),
				});
				await send(middleware, path, 'POST', {
					headers: { 'content-type': 'application/json' },
					body: {
						email: 'reader@example.com',
						password: 'not-a-real-password',
						...RESERVED,
					},
				});

				const [axiosConfig] = fetchUpstream.mock.calls[0];
				expect(axiosConfig.data).toEqual({
					email: 'reader@example.com',
					password: 'not-a-real-password',
				});
			});

			it(`drops them from a URL-encoded body of POST ${path}`, async () => {
				const { middleware, fetchUpstream } = createProxy({
					fetchUpstream: upstreamAnswer({ id: 'abc123' }),
				});
				await send(middleware, path, 'POST', {
					headers: { 'content-type': 'application/x-www-form-urlencoded' },
					body: {
						email: 'reader@example.com',
						password: 'not-a-real-password',
						...RESERVED,
					},
				});

				const [axiosConfig] = fetchUpstream.mock.calls[0];
				expect(axiosConfig.data).toBe(
					'email=reader%40example.com&password=not-a-real-password',
				);
			});

			it(`drops them from a multipart body of POST ${path}`, async () => {
				const { middleware, fetchUpstream } = createProxy({
					fetchUpstream: upstreamAnswer({ id: 'abc123' }),
				});
				const form = new FormData();
				form.append('email', 'reader@example.com');
				form.append('password', 'not-a-real-password');
				Object.entries(RESERVED).forEach(([name, value]) =>
					form.append(name, value),
				);
				await middleware(
					multipartRequest(path, 'POST', form, ''),
					createResponse(),
				);

				const sent = fetchUpstream.mock.calls[0][0].data.getBuffer().toString();
				expect(sent).toContain('name="email"');
				expect(sent).toContain('name="password"');
				expectNoReserved(sent);
			});
		});

		it('drops names written the way PHP reads them (case, dots, spaces, brackets)', async () => {
			const { middleware, fetchUpstream } = createProxy({
				fetchUpstream: upstreamAnswer({ id: 'abc123' }),
			});
			await send(
				middleware,
				'/login?Format=xml&social.provider.id=x&autocreate%5B%5D=1&%20reply=xml&email=a',
				'POST',
				{
					headers: { 'content-type': 'application/json' },
					body: {
						'social provider user id': 'x',
						'CALLBACK': 'x',
						'format[0]': 'xml',
						email: 'reader@example.com',
					},
				},
			);

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.url).toBe('http://api.test/login?email=a&key=test-key&v=4');
			expect(axiosConfig.data).toEqual({ email: 'reader@example.com' });
		});

		it('answers 502 and passes on no token when a sign-up answer is a string', async () => {
			const xml = `<user><api_token>${USER_TOKEN}</api_token></user>`;
			const fetchUpstream = jest.fn().mockResolvedValue({
				status: 200,
				headers: { 'content-type': 'text/xml' },
				data: xml,
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users', 'POST', {
				headers: { 'content-type': 'application/json' },
				body: { email: 'reader@example.com' },
			});

			expect(res.statusCode).toBe(502);
			expect(JSON.stringify(res.body)).not.toContain(USER_TOKEN);
			expect(res.sent).toBeUndefined();
			expect(res.cookie).not.toHaveBeenCalled();
			expect(res.headers['Cache-Control']).toBe('no-store');
			// no session existed: the cookies are cleared
			expect(res.clearCookie).toHaveBeenCalled();
		});

		it('answers 502 for a Buffer, an array or an empty answer, keeping an existing session', async () => {
			const answers = [Buffer.from(USER_TOKEN), [{ api_token: USER_TOKEN }], null];
			for (const data of answers) {
				const fetchUpstream = upstreamAnswer(data);
				const { middleware } = createProxy({ fetchUpstream });
				const res = await send(middleware, '/login', 'POST', {
					headers: {
						'content-type': 'application/json',
						cookie: TOKEN_COOKIE,
					},
					body: { email: 'reader@example.com' },
				});

				expect(res.statusCode).toBe(502);
				expect(JSON.stringify(res.body)).not.toContain(USER_TOKEN);
				expect(res.cookie).not.toHaveBeenCalled();
				// a session existed: it is left as it was
				expect(res.clearCookie).not.toHaveBeenCalled();
			}
		});
	});

	describe('body field names: plain and not reserved only', () => {
		const KINDS = ['json', 'urlencoded', 'multipart'];
		const SIGN_IN = {
			email: 'reader@example.com',
			password: 'not-a-real-password',
		};
		// Names that would change the API's method, in the forms PHP reads
		const METHOD_FIELDS = {
			_method: 'GET',
			_METHOD: 'GET',
			'_method[]': 'GET',
			' _method': 'GET',
			echo: '1',
		};

		// Sends the fields as a JSON, URL-encoded or multipart POST and returns
		// the call the proxy made upstream
		async function postFields(kind, url, fields, cookie = '') {
			const { middleware, fetchUpstream } = createProxy({
				fetchUpstream: upstreamAnswer({ id: 'abc123' }),
			});
			const res = createResponse();
			if (kind === 'multipart') {
				const form = new FormData();
				Object.entries(fields).forEach(([name, value]) =>
					form.append(name, value),
				);
				await middleware(multipartRequest(url, 'POST', form, cookie), res);
			} else {
				await middleware(
					{
						url,
						method: 'POST',
						headers: {
							'content-type':
								kind === 'json'
									? 'application/json'
									: 'application/x-www-form-urlencoded',
							cookie,
						},
						body: { ...fields },
					},
					res,
				);
			}
			expect(fetchUpstream).toHaveBeenCalledTimes(1);
			return fetchUpstream.mock.calls[0][0];
		}

		// The forwarded body as text, and its field names
		function sentBody(kind, data) {
			if (kind === 'json') {
				return { text: JSON.stringify(data), names: Object.keys(data) };
			}
			if (kind === 'urlencoded') {
				return { text: data, names: [...new URLSearchParams(data).keys()] };
			}
			const text = data.getBuffer().toString();
			return {
				text,
				names: [...text.matchAll(/name="([^"]*)"/g)].map((match) => match[1]),
			};
		}

		describe.each(KINDS)('in a %s body', (kind) => {
			it.each(['/login', '/users'])(
				'forwards no method override on POST %s',
				async (path) => {
					const axiosConfig = await postFields(kind, path, {
						...SIGN_IN,
						...METHOD_FIELDS,
					});

					expect(axiosConfig.method).toBe('post');
					expect(sentBody(kind, axiosConfig.data).names).toEqual([
						'email',
						'password',
					]);
					expect(axiosConfig.url).toBe(
						`http://api.test${path}?key=test-key&v=4`,
					);
				},
			);

			it('forwards only the allow-list override on POST /users/123', async () => {
				const axiosConfig = await postFields(
					kind,
					'/users/123?_method=GET',
					{ name: 'Reader', ...METHOD_FIELDS },
					TOKEN_COOKIE,
				);

				expect(axiosConfig.method).toBe('post');
				expect(sentBody(kind, axiosConfig.data).names).toEqual(['name']);
				expect(axiosConfig.url).toBe(
					'http://api.test/users/123?_method=PUT&key=test-key&v=4',
				);
				expect(axiosConfig.url.match(/_method=/g)).toHaveLength(1);
			});

			it('forwards no social sign-in identity on POST /login', async () => {
				const axiosConfig = await postFields(kind, '/login', {
					...SIGN_IN,
					'social[provider_id': 'synthetic-provider',
					'social[provider_user_id': 'synthetic-provider-user',
					'social.provider_id': 'synthetic-provider',
					'social provider_id': 'synthetic-provider',
					social_provider_id: 'synthetic-provider',
					'social_provider_user_id[]': 'synthetic-provider-user',
				});

				const { text, names } = sentBody(kind, axiosConfig.data);
				expect(names).toEqual(['email', 'password']);
				expect(text).not.toContain('synthetic-provider');
			});

			it('forwards no browser token on a user route, and keeps the cookie token', async () => {
				const axiosConfig = await postFields(
					kind,
					'/users/123/notes',
					{
						notes: 'text',
						'api.token': 'synthetic-token-a',
						'api token': 'synthetic-token-b',
						'api[token': 'synthetic-token-c',
						'api_token[]': 'synthetic-token-d',
						API_TOKEN: 'synthetic-token-e',
					},
					TOKEN_COOKIE,
				);

				const { text, names } = sentBody(kind, axiosConfig.data);
				expect(names).toEqual(['notes']);
				expect(text).not.toContain('synthetic-token');
				expect(axiosConfig.headers.Authorization).toBe(`Bearer ${USER_TOKEN}`);
			});
		});

		it.each(['api[token', '_method', 'api_token', 'echo'])(
			'drops a multipart file whose field name is %p',
			async (fieldName) => {
				const form = new FormData();
				form.append('notes', 'text');
				form.append(fieldName, Buffer.from('synthetic-file-bytes'), {
					filename: 'x.png',
					contentType: 'image/png',
				});
				const { middleware, fetchUpstream } = createProxy();
				const res = createResponse();
				await middleware(
					multipartRequest('/users/123/notes', 'POST', form),
					res,
				);

				const [axiosConfig] = fetchUpstream.mock.calls[0];
				const sent = axiosConfig.data.getBuffer().toString();
				expect(sent).toContain('name="notes"');
				expect(sent).not.toContain(`name="${fieldName}"`);
				expect(sent).not.toContain('synthetic-file-bytes');
				expect(res.statusCode).toBe(200);
			},
		);

		it('drops a _method file on the profile picture route and keeps one override', async () => {
			const form = new FormData();
			form.append('_method', Buffer.from('GET'), {
				filename: 'm.txt',
				contentType: 'text/plain',
			});
			const { middleware, fetchUpstream } = createProxy();
			await middleware(
				multipartRequest('/users/123', 'POST', form),
				createResponse(),
			);

			const [axiosConfig] = fetchUpstream.mock.calls[0];
			expect(axiosConfig.data.getBuffer().toString()).not.toContain(
				'name="_method"',
			);
			expect(axiosConfig.url.match(/_method=/g)).toHaveLength(1);
			expect(axiosConfig.url).toContain('_method=PUT');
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

	describe('Jesus Film chapters: the film length only', () => {
		const UPSTREAM = 'https://upstream.example';
		const chapterLink = (chapter) =>
			`${UPSTREAM}/arclight/jesus-film?chapter_id=${chapter}&arclight_id=529&v=4&key=TESTKEY`;
		const CHAPTERS_ANSWER = {
			verses: { MAT: { 1: ['1_jf6101-0-0'] } },
			meta: {
				'1_jf6101-0-0': {
					thumbnail: 'https://images.example/1.jpg',
					title: 'Chapter 1',
					file_name: chapterLink('1_jf6101-0-0'),
				},
				'1_jf6102-0-0': {
					title: 'Chapter 2',
					file_name: chapterLink('1_jf6102-0-0'),
				},
			},
			duration_in_milliseconds: 7673792,
			file_name: chapterLink('1_jf-0-0'),
		};

		it('answers with duration_in_milliseconds alone: no links, no key, no API host', async () => {
			const { middleware, fetchUpstream } = createProxy({
				fetchUpstream: upstreamAnswer(CHAPTERS_ANSWER),
			});
			const res = await send(
				middleware,
				'/arclight/jesus-film/chapters?arclight_id=529',
			);

			expect(fetchUpstream).toHaveBeenCalledTimes(1);
			expect(res.statusCode).toBe(200);
			expect(res.body).toEqual({ duration_in_milliseconds: 7673792 });
			const sent = JSON.stringify(res.body);
			expect(sent).not.toContain('key=');
			expect(sent).not.toContain('TESTKEY');
			expect(sent).not.toContain('upstream.example');
			expect(res.headers['Content-Type']).toBe('application/json');
			expect(res.headers['Cache-Control']).toBe('public, max-age=300');
		});

		it('leaves the length out when it is not a number', async () => {
			const { middleware } = createProxy({
				fetchUpstream: upstreamAnswer({
					...CHAPTERS_ANSWER,
					duration_in_milliseconds: `7673792 ${chapterLink('x')}`,
				}),
			});
			const res = await send(
				middleware,
				'/arclight/jesus-film/chapters?arclight_id=529',
			);

			expect(res.body).toEqual({});
		});

		it('answers an empty object when the answer is not a JSON object', async () => {
			const fetchUpstream = jest.fn().mockResolvedValue({
				status: 200,
				headers: { 'content-type': 'text/plain' },
				data: chapterLink('1_jf-0-0'),
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(
				middleware,
				'/arclight/jesus-film/chapters?arclight_id=529',
			);

			expect(res.body).toEqual({});
			expect(res.sent).toBeUndefined();
			expect(res.headers['Content-Type']).toBe('application/json');
		});

		it('leaves the other Jesus Film routes as they were', async () => {
			const languages = { eng: 529, spa: 21028 };
			const { middleware } = createProxy({
				fetchUpstream: upstreamAnswer(languages),
			});
			const res = await send(middleware, '/arclight/jesus-film/languages');

			expect(res.body).toEqual(languages);
		});

		it('keeps only listed fields of the listed type', () => {
			const fields = { length: 'number', title: 'string' };

			expect(
				pickAnswerFields(
					{ length: 5, title: 'A', other: 'x', nested: { length: 1 } },
					fields,
				),
			).toEqual({ length: 5, title: 'A' });
			expect(
				pickAnswerFields({ length: Infinity, title: 3 }, fields),
			).toEqual({});
			expect(pickAnswerFields(['a'], fields)).toEqual({});
			expect(pickAnswerFields(null, fields)).toEqual({});
			expect(pickAnswerFields(Object.create({ length: 5 }), fields)).toEqual(
				{},
			);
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

	describe('error messages on sign-in, sign-up and password reset', () => {
		function refusal(status, data, headers = {}) {
			const error = new Error(`Request failed with status code ${status}`);
			error.response = { status, data, headers };
			return jest.fn().mockRejectedValue(error);
		}

		it("passes on a refused sign-up's field messages", async () => {
			const fetchUpstream = refusal(422, {
				error: {
					message: {
						email: ['The email has already been taken.'],
						password: ['The password must be at least 8 characters.'],
					},
					status_code: 422,
					action: '',
				},
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users?pretty=true', 'POST');

			expect(res.statusCode).toBe(422);
			expect(res.body).toEqual({
				error: 'API proxy error',
				message: 'Request failed with status code 422',
				apiMessage: {
					email: ['The email has already been taken.'],
					password: ['The password must be at least 8 characters.'],
				},
			});
			expect(res.cookie).not.toHaveBeenCalled();
		});

		it.each([
			['/login', 401, 'These credentials do not match our records.'],
			['/users/password/email', 404, 'No user found.'],
			['/users/password/reset', 401, 'The token is not valid.'],
		])(
			'passes on the string message from POST %s',
			async (url, status, text) => {
				const fetchUpstream = refusal(status, {
					error: { message: text, status_code: status },
				});
				const { middleware } = createProxy({ fetchUpstream });
				const res = await send(middleware, url, 'POST');

				expect(res.statusCode).toBe(status);
				expect(res.body.apiMessage).toBe(text);
			},
		);

		it('keeps only strings, under named fields, and caps their length', async () => {
			const fetchUpstream = refusal(422, {
				error: {
					message: {
						email: ['The email has already been taken.', 5, { a: 'b' }, ['x']],
						password: 'not a list',
						'bad name!': ['Dropped.'],
						first_name: [null, ''],
						name: ['x'.repeat(1000)],
					},
					status_code: 422,
				},
				api_token: USER_TOKEN,
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users', 'POST');

			expect(res.body.apiMessage).toEqual({
				email: ['The email has already been taken.'],
				name: ['x'.repeat(300)],
			});
			expect(JSON.stringify(res.body)).not.toContain(USER_TOKEN);
		});

		it('passes nothing from headers or other parts of the answer', async () => {
			const fetchUpstream = refusal(
				401,
				{
					error: { message: 'Invalid', status_code: 401, action: 'reset' },
					data: { api_token: USER_TOKEN },
				},
				{ authorization: `Bearer ${USER_TOKEN}`, 'set-cookie': 'a=b' },
			);
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/login', 'POST');

			expect(Object.keys(res.body).sort()).toEqual([
				'apiMessage',
				'error',
				'message',
			]);
			expect(res.body.apiMessage).toBe('Invalid');
			expect(JSON.stringify(res.body)).not.toContain(USER_TOKEN);
			expect(res.setHeader).not.toHaveBeenCalledWith(
				'set-cookie',
				expect.anything(),
			);
		});

		it('adds nothing when the message is not text', async () => {
			const fetchUpstream = refusal(422, {
				error: { message: { email: [7] }, status_code: 422 },
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users', 'POST');

			expect(res.body).toEqual({
				error: 'API proxy error',
				message: 'Request failed with status code 422',
			});
		});

		it('adds nothing on a server error', async () => {
			const fetchUpstream = refusal(500, {
				error: { message: 'SQLSTATE[HY000] details', status_code: 500 },
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/login', 'POST');

			expect(res.statusCode).toBe(500);
			expect(res.body.apiMessage).toBeUndefined();
		});

		it('keeps the generic body on every other route', async () => {
			const fetchUpstream = refusal(422, {
				error: { message: { note: ['Too long.'] }, status_code: 422 },
			});
			const { middleware } = createProxy({ fetchUpstream });
			const res = await send(middleware, '/users/abc123/notes', 'POST', {
				headers: { cookie: TOKEN_COOKIE },
			});

			expect(res.statusCode).toBe(422);
			expect(res.body).toEqual({
				error: 'API proxy error',
				message: 'Request failed with status code 422',
			});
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
