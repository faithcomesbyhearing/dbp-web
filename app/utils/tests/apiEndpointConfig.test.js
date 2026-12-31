import {
	ENDPOINT_CONFIG,
	findAllowedEndpoint,
	isEndpointNoCache,
	matchesPattern,
	resolveApiRequest,
} from '../apiEndpointConfig';

// The content requests the reader makes through /api, as the browser sends
// them (the URL below the /api mount, as Express passes it to the proxy)
const ALLOWED_REQUESTS = [
	['/bibles?language_code=6414', '/bibles'],
	['/bibles/ENGESV?include_font=false', '/bibles/:bible_id'],
	['/bibles/ENGESV', '/bibles/:bible_id'],
	['/bibles/ENGESV/book', '/bibles/:bible_id/book'],
	[
		'/bibles/filesets/ENGESVN2DA?book_id=MAT&chapter_id=1&type=audio',
		'/bibles/filesets/:fileset_id',
	],
	[
		'/bibles/filesets/ENGESVP2DV?type=video_stream&book_id=MRK',
		'/bibles/filesets/:fileset_id',
	],
	[
		'/bibles/filesets/ENGESVN2DV/books?fileset_type=video_stream',
		'/bibles/filesets/:fileset_id/books',
	],
	[
		'/bibles/filesets/ENGESVN2DA/copyright?type=audio',
		'/bibles/filesets/:fileset_id/copyright',
	],
	[
		'/bibles/filesets/ENGESV/MAT/1?book_id=MAT&chapter_id=1',
		'/bibles/filesets/:fileset_id/:book_id/:chapter',
	],
	[
		'/bibles/filesets/ENGESVO2ET-json/1CO/13',
		'/bibles/filesets/:fileset_id/:book_id/:chapter',
	],
	[
		'/bible/filesets/ENGESVP2DV/MRK-1-1-17/playlist.m3u8',
		'/bible/filesets/:fileset_id/:file_id/playlist.m3u8',
	],
	[
		'/bible/filesets/ENGESVN2SA/MAT-1-1-25/playlist.m3u8?v=4',
		'/bible/filesets/:fileset_id/:file_id/playlist.m3u8',
	],
	[
		'/bible/filesets/ENGESVP2DV/MRK-1-1-17/ENGESVP2DV_MRK_1-1-17_720p.m3u8?asset_id=dbp-vid&v=4',
		'/bible/filesets/:fileset_id/:file_id/:stream_file',
	],
	[
		'/bible/filesets/BFBCOVS2DV/C01-1-1-1/COVENANT_SEGMENT%2001_Bareli_Maharashtra_Pauri_av360p.m3u8?verse_end=1&verse_start=1',
		'/bible/filesets/:fileset_id/:file_id/:stream_file',
	],
	[
		'/countries?has_filesets=true&include_languages=true',
		'/countries',
	],
	[
		'/countries?has_filesets=true&include_languages=true&page=3',
		'/countries',
	],
	['/languages?has_filesets=true', '/languages'],
	[
		'/languages?has_filesets=true&include_alt_names=true&page=2',
		'/languages',
	],
	[
		'/search?fileset_id=ENGESV&dam_id=ENGESV&query=love&limit=50',
		'/search',
	],
	['/arclight/jesus-film/languages?iso=eng', '/arclight/jesus-film/languages'],
	[
		'/arclight/jesus-film/chapters?arclight_id=20538',
		'/arclight/jesus-film/chapters',
	],
	['/arclight/jesus-film?arclight_id=20538', '/arclight/jesus-film'],
];

// The sign-in and user-data requests the site makes, as the sagas send them:
// [method, url, pattern, needs the user token, session]
const USER_REQUESTS = [
	['POST', '/login?pretty=true&project_id=1', '/login', false, 'start'],
	[
		'POST',
		'/login?pretty=true&project_id=1&stay_signed_in=true',
		'/login',
		false,
		'start',
	],
	['POST', '/users?pretty=true&project_id=1', '/users', false, 'start'],
	['POST', '/logout', '/logout', false, 'end'],
	[
		'POST',
		'/users/password/email?project_id=1',
		'/users/password/email',
		false,
		undefined,
	],
	[
		'POST',
		'/users/password/reset?project_id=1',
		'/users/password/reset',
		false,
		undefined,
	],
	[
		'GET',
		'/users/5f2a9cAbc/notes?pretty=true&project_id=1&bible_id=ENGESV&limit=150&page=1',
		'/users/:user_id/notes',
		true,
		undefined,
	],
	[
		'POST',
		'/users/5f2a9cAbc/notes?pretty=true&project_id=1',
		'/users/:user_id/notes',
		true,
		undefined,
	],
	[
		'PUT',
		'/users/5f2a9cAbc/notes/42?pretty=true&notes=text',
		'/users/:user_id/notes/:note_id',
		true,
		undefined,
	],
	[
		'DELETE',
		'/users/5f2a9cAbc/notes/42?pretty=true&project_id=1',
		'/users/:user_id/notes/:note_id',
		true,
		undefined,
	],
	[
		'GET',
		'/users/5f2a9cAbc/bookmarks?limit=150',
		'/users/:user_id/bookmarks',
		true,
		undefined,
	],
	[
		'POST',
		'/users/5f2a9cAbc/bookmarks?pretty=true&project_id=1',
		'/users/:user_id/bookmarks',
		true,
		undefined,
	],
	[
		'DELETE',
		'/users/5f2a9cAbc/bookmarks/42?pretty=true&note_id=42',
		'/users/:user_id/bookmarks/:bookmark_id',
		true,
		undefined,
	],
	[
		'GET',
		'/users/no_user_id/highlights?bible_id=ENGESV',
		'/users/:user_id/highlights',
		true,
		undefined,
	],
	[
		'POST',
		'/users/5f2a9cAbc/highlights?bible_id=ENGESV&limit=1000',
		'/users/:user_id/highlights',
		true,
		undefined,
	],
	[
		'PUT',
		'/users/5f2a9cAbc/highlights/42?highlighted_color=1,2,3,0.5',
		'/users/:user_id/highlights/:highlight_id',
		true,
		undefined,
	],
	[
		'DELETE',
		'/users/5f2a9cAbc/highlights/42?pretty=true',
		'/users/:user_id/highlights/:highlight_id',
		true,
		undefined,
	],
	['PUT', '/users/5f2a9cAbc?project_id=1', '/users/:user_id', true, undefined],
	['POST', '/users/5f2a9cAbc', '/users/:user_id', true, undefined],
	['DELETE', '/users/5f2a9cAbc?project_id=1', '/users/:user_id', true, undefined],
];

// Account and personal-data routes of the API the site doesn't use, and
// methods the site doesn't use on its user routes: never forwarded
const REFUSED_USER_REQUESTS = [
	['GET', '/users'],
	['GET', '/users?email=reader@example.com'],
	['GET', '/users/123'],
	['DELETE', '/users'],
	['GET', '/users/123/notes/9'],
	['PUT', '/users/123/notes'],
	['DELETE', '/users/123/notes'],
	['PUT', '/users/123/bookmarks/9'],
	['GET', '/users/123/bookmarks/9'],
	['GET', '/users/123/highlights/9'],
	['PATCH', '/users/123'],
	['PATCH', '/users/123/notes/9'],
	['GET', '/users/123/annotations/ENGESV/MAT/1'],
	['GET', '/users/highlights/colors'],
	['POST', '/users/password'],
	['PUT', '/users/password'],
	['POST', '/users/notes/notes'],
	['GET', '/users/password/email'],
	['POST', '/users/password/reset/abc123'],
	['GET', '/users/123/accounts'],
	['GET', '/login'],
	// Social sign-in is off: the provider pages are not forwarded
	['GET', '/login/google'],
	['GET', '/login/google?project_id=1'],
	['GET', '/login/facebook'],
	['GET', '/login/facebook?project_id=1&alt_url=true'],
	['POST', '/login/google'],
	['GET', '/login/github'],
	['GET', '/login/bitbucket'],
	['GET', '/login/Google'],
	['GET', '/login/google/callback?code=abc'],
	['GET', '/login/callback'],
	['GET', '/logout'],
	['DELETE', '/logout'],
	['POST', '/token/validate'],
	['GET', '/accounts'],
	['POST', '/accounts'],
	['GET', '/accounts/1'],
	['GET', '/notes'],
	['GET', '/bookmarks'],
	['GET', '/highlights'],
	['GET', '/profile'],
	['GET', '/profiles/1'],
	['POST', '/password/reset'],
	['POST', '/password/email'],
	['GET', '/reset/password/abc123'],
	['GET', '/oauth?code=abc'],
	['GET', '/push_notifications'],
	['GET', '/plans'],
	['GET', '/playlists'],
];

// Content-looking routes the reader doesn't call, and near misses
const OTHER_REFUSED_REQUESTS = [
	'',
	'/',
	'/api',
	'/status',
	'/bibles/',
	'/bibles/ENGESV/',
	'/bibles/ENGESV/chapter',
	'/bibles/ENGESV/copyright',
	'/bibles/ENGESV/MAT/1',
	'/bibles/filesets/bulk/ENGESV/MAT',
	'/bibles/filesets/bulk/ENGESV/1',
	'/bibles/filesets/ENGESV/MAT/1/extra',
	'/bibles/filesets/ENGESV/MAT/one',
	'/bibles/filesets/ENGESV/MATTHEW-1/1',
	'/bibles/filesets/media/types',
	'/bibles/search',
	'/bibles/links',
	'/bibles/defaults/types',
	'/bibles/filesets/filesets/books',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/a/b',
	'/timestamps',
	'/countries/US',
	'/languages/6414',
	'/search/library',
	'/arclight/jesus-film/other',
	'/Bibles/ENGESV',
	'/BIBLES',
];

// Ways of writing a path that try to reach another route
const TRICK_REQUESTS = [
	'/bibles/../users/123/notes',
	'/bibles/ENGESV/../../users/123/notes',
	'/bibles/./ENGESV',
	'/./bibles',
	'/bibles/ENGESV/book/.',
	'/bibles/ENGESV/..',
	'/bibles/%2e%2e/users/123/notes',
	'/bibles/%2E%2E/users',
	'/bibles/.%2e/users/123',
	'/bibles/ENGESV%2F..%2F..%2Fusers%2F123%2Fnotes',
	'/bibles%2fENGESV',
	'/bibles%2FENGESV',
	'/bibles/filesets/..%2f..%2fusers/MAT/1',
	'/bibles/ENGESV%00',
	'/bibles/%45NGESV',
	'/bibles/ENGESV%3Fx=1',
	'/bibles\\..\\users\\123\\notes',
	'/bibles/ENGESV\\..\\..\\users',
	'//users/123/notes',
	'//bibles',
	'/bibles//ENGESV',
	'/bibles/filesets//ENGESV',
	'/bibles;/../users/123',
	'/bibles/ENGESV;x=1',
	'/bibles/ENG ESV',
	'/bibles/ENGESV\t',
	'/bibles/ENGESV#x',
	'/bibles/ENGÉSV',
	'/api/../users/123',
	'/api//bibles',
	'http://example.com/bibles',
	'//example.com/bibles',
	'bibles/ENGESV',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/.m3u8',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/..m3u8',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/x..m3u8',
	'/bible/filesets/ENGESVP2DV/../../users/1',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/%2e%2e%2fplaylist.m3u8',
	'/bible/filesets/ENGESVP2DV/MRK%201/playlist.m3u8',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/name%2Fpart.m3u8',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/name%2520part.m3u8',
	'/bible/filesets/ENGESVP2DV/MRK-1-1-17/name%20..m3u8',
	'/bibles/ENG%20ESV',
];

// User-route tricks, tried with every method
const USER_TRICK_REQUESTS = [
	'/users/123/notes/../../456/notes',
	'/users/123/../456/notes',
	'/users/%31%32%33/notes',
	'/users/123%2Fnotes',
	'/users//notes',
	'/users/123/notes/',
	'/users/123/notes/9/extra',
	'/users/123/notes/9.json',
	'/users/1.2/notes',
	'/users/password/notes',
	'/users/notes/notes',
	'/users/123/highlights/colors',
	'/users/12345678901234567890123456789012345678901234567890123456789012345/notes',
	'/login/google%2F..%2Fgithub',
	'/login/google/../github',
	'/login/google.com',
	'/login/..',
	'/logout/123',
];

const ALL_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

describe('apiEndpointConfig', () => {
	describe('allowed content requests', () => {
		it.each(ALLOWED_REQUESTS)('forwards GET %s', (url, pattern) => {
			const target = resolveApiRequest(url, 'GET');
			expect(target).not.toBeNull();
			expect(target.endpoint.pattern).toBe(pattern);
			expect(target.path).toBe(url.split('?')[0]);
			expect(target.endpoint.userToken).toBeUndefined();
			expect(target.endpoint.session).toBeUndefined();
		});

		it('keeps every allowed content route cacheable, as before', () => {
			ALLOWED_REQUESTS.forEach(([url]) => {
				expect(resolveApiRequest(url, 'GET').endpoint.cacheable).not.toBe(
					false,
				);
			});
		});

		it('accepts the method in any case', () => {
			expect(resolveApiRequest('/bibles', 'get')).not.toBeNull();
			expect(
				resolveApiRequest('/users/123/notes/9', 'delete'),
			).not.toBeNull();
		});
	});

	describe('allowed sign-in and user requests', () => {
		it.each(USER_REQUESTS)(
			'forwards %s %s',
			(method, url, pattern, needsToken, session) => {
				const target = resolveApiRequest(url, method);
				expect(target).not.toBeNull();
				expect(target.endpoint.pattern).toBe(pattern);
				expect(target.endpoint.method).toBe(method);
				expect(target.path).toBe(url.split('?')[0]);
				expect(target.endpoint.userToken === 'required').toBe(needsToken);
				expect(target.endpoint.session).toBe(session);
			},
		);

		it('never caches a sign-in or user route', () => {
			USER_REQUESTS.forEach(([method, url]) => {
				expect(resolveApiRequest(url, method).endpoint.cacheable).toBe(false);
			});
		});

		it('needs the user token on every notes, bookmarks, highlights and profile route', () => {
			ENDPOINT_CONFIG.filter((endpoint) =>
				/^\/users\/:user_id/.test(endpoint.pattern),
			).forEach((endpoint) => {
				expect(endpoint.userToken).toBe('required');
			});
		});

		it('only uses the methods the site sends', () => {
			ENDPOINT_CONFIG.forEach((endpoint) => {
				expect(['GET', 'POST', 'PUT', 'DELETE']).toContain(endpoint.method);
			});
		});

		it('lists each route and method once', () => {
			const keys = ENDPOINT_CONFIG.map((e) => `${e.method} ${e.pattern}`);
			expect(new Set(keys).size).toBe(keys.length);
		});
	});

	describe('query strings', () => {
		it('keeps the query and drops the client v parameter', () => {
			expect(
				resolveApiRequest(
					'/bibles/filesets/ENGESVN2DA?book_id=MAT&v=4&chapter_id=1',
					'GET',
				),
			).toMatchObject({
				path: '/bibles/filesets/ENGESVN2DA',
				search: '?book_id=MAT&chapter_id=1',
			});
		});

		it('drops a key or user token the browser sends', () => {
			expect(
				resolveApiRequest(
					'/users/123/notes?api_token=abc&key=other&limit=5&KEY=x',
					'GET',
				).search,
			).toBe('?limit=5');
			expect(
				resolveApiRequest('/bibles?key=other&api_token=abc', 'GET').search,
			).toBe('');
		});

		it('drops the API debug parameter in any form', () => {
			[
				'/bibles?echo=1&language_code=6414',
				'/bibles?echo[]=1&language_code=6414',
				'/bibles?echo[x]=1&language_code=6414',
				'/bibles?Echo=1&language_code=6414',
				'/bibles?ECHO=1&language_code=6414',
			].forEach((url) => {
				const { search } = resolveApiRequest(url, 'GET');
				expect(search).toBe('?language_code=6414');
				expect(search.toLowerCase()).not.toContain('echo');
			});
		});

		it('never forwards a method override the browser sends', () => {
			[
				'/login?_method=GET&pretty=true',
				'/login?.method=GET&pretty=true',
				'/login?%20method=GET&pretty=true',
				'/login?[method=GET&pretty=true',
				'/login?_METHOD=GET&pretty=true',
				'/login?_method[]=GET&pretty=true',
			].forEach((url) => {
				const { search } = resolveApiRequest(url, 'POST');
				expect(search).toBe('?pretty=true');
				expect(search).not.toContain('method');
			});
		});

		it('sends the profile picture with exactly one _method=PUT from the allow-list', () => {
			['/users/123', '/users/123?_method=GET', '/users/123?_method=DELETE&_method=GET'].forEach(
				(url) => {
					const { search, endpoint } = resolveApiRequest(url, 'POST');
					expect(endpoint.methodOverride).toBe('PUT');
					expect(search).toBe('?_method=PUT');
					expect(search.match(/_method=/g)).toHaveLength(1);
				},
			);
			// No other route gets a method override
			expect(resolveApiRequest('/users/123?_method=PUT', 'PUT').search).toBe('');
			expect(
				resolveApiRequest('/users/123/notes?_method=PUT', 'POST').search,
			).toBe('');
		});

		it('drops names PHP would read as api_token', () => {
			expect(
				resolveApiRequest(
					'/users/123/notes?api.token=a&api%20token=b&api[token=c&api_token[]=d&limit=5',
					'GET',
				).search,
			).toBe('?limit=5');
		});

		it('reads stay_signed_in on a sign-in and never sends it on', () => {
			const stay = resolveApiRequest(
				'/login?pretty=true&stay_signed_in=true',
				'POST',
			);
			expect(stay.staySignedIn).toBe(true);
			expect(stay.search).toBe('?pretty=true');

			const noStay = resolveApiRequest('/login?pretty=true', 'POST');
			expect(noStay.staySignedIn).toBe(false);

			const other = resolveApiRequest(
				'/users/123/notes?stay_signed_in=true',
				'GET',
			);
			expect(other.staySignedIn).toBe(false);
			expect(other.search).toBe('');

			expect(
				resolveApiRequest('/login?stay_signed_in=1', 'POST').staySignedIn,
			).toBe(false);
		});

		it('returns an empty search when there is no query left', () => {
			expect(resolveApiRequest('/languages?v=4', 'GET').search).toBe('');
			expect(resolveApiRequest('/languages', 'GET').search).toBe('');
			expect(resolveApiRequest('/languages?', 'GET').search).toBe('');
		});

		it('re-encodes the query so it cannot change the path', () => {
			const target = resolveApiRequest('/search?query=a/../b#c', 'GET');
			expect(target.path).toBe('/search');
			expect(target.search).toBe('?query=a%2F..%2Fb%23c');
		});

		it('reads a path that still starts with /api below it', () => {
			expect(resolveApiRequest('/api/bibles/ENGESV', 'GET')).toMatchObject({
				path: '/bibles/ENGESV',
			});
			expect(resolveApiRequest('/api/users/123/notes', 'GET')).toMatchObject({
				path: '/users/123/notes',
			});
		});
	});

	describe('refused requests', () => {
		it.each(REFUSED_USER_REQUESTS)('refuses %s %s', (method, url) => {
			expect(resolveApiRequest(url, method)).toBeNull();
		});

		it.each(OTHER_REFUSED_REQUESTS)('refuses unlisted route %s', (url) => {
			expect(resolveApiRequest(url, 'GET')).toBeNull();
		});

		it.each(TRICK_REQUESTS)('refuses %s', (url) => {
			ALL_METHODS.forEach((method) => {
				expect(resolveApiRequest(url, method)).toBeNull();
			});
		});

		it.each(USER_TRICK_REQUESTS)('refuses %s with every method', (url) => {
			ALL_METHODS.forEach((method) => {
				expect(resolveApiRequest(url, method)).toBeNull();
			});
		});

		it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'TRACE', ''])(
			'refuses %s on every allowed content route',
			(method) => {
				ALLOWED_REQUESTS.forEach(([url]) => {
					expect(resolveApiRequest(url, method)).toBeNull();
				});
			},
		);

		it.each(['PATCH', 'HEAD', 'OPTIONS', 'TRACE', 'CONNECT', ''])(
			'refuses %s on every sign-in and user route',
			(method) => {
				USER_REQUESTS.forEach(([, url]) => {
					expect(resolveApiRequest(url, method)).toBeNull();
				});
			},
		);

		it('refuses a missing method or URL', () => {
			expect(resolveApiRequest('/bibles', undefined)).toBeNull();
			expect(resolveApiRequest(undefined, 'GET')).toBeNull();
			expect(resolveApiRequest(null, 'GET')).toBeNull();
		});
	});

	describe('helpers', () => {
		it('matchesPattern matches whole segments only', () => {
			expect(matchesPattern('/bibles/:bible_id', '/bibles/ENGESV')).toBe(true);
			expect(matchesPattern('/bibles/:bible_id', '/bibles/ENGESV/book')).toBe(
				false,
			);
			expect(matchesPattern('/bibles/:bible_id', '/bibles')).toBe(false);
			expect(matchesPattern('/bibles/:bible_id', '/bibles/..')).toBe(false);
			expect(
				matchesPattern(
					'/bibles/filesets/:fileset_id/:book_id/:chapter',
					'/bibles/filesets/ENGESV/MAT/1',
				),
			).toBe(true);
			expect(
				matchesPattern(
					'/bibles/filesets/:fileset_id/:book_id/:chapter',
					'/bibles/filesets/ENGESV/MAT/one',
				),
			).toBe(false);
		});

		it('findAllowedEndpoint and isEndpointNoCache agree', () => {
			expect(findAllowedEndpoint('/countries', 'GET')).toBe(
				isEndpointNoCache('/countries', 'GET'),
			);
			expect(findAllowedEndpoint('/users/1/notes', 'GET')).toBe(
				isEndpointNoCache('/users/1/notes', 'GET'),
			);
			expect(findAllowedEndpoint('/users/1/notes', 'PATCH')).toBeNull();
			expect(isEndpointNoCache('/accounts', 'GET')).toBeNull();
		});
	});
});
