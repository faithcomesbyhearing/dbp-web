import {
	SOCIAL_PROVIDERS,
	STAY_SIGNED_IN_MS,
	endSession,
	hasSignedInMarker,
	isSocialProvider,
	readCookie,
	readUserToken,
	sessionCookieOptions,
	startSession,
} from '../userSession';

// A made-up token in the API's form (60 letters and digits)
const USER_TOKEN = `${'a'.repeat(50)}0123456789`;

function createResponse() {
	return { cookie: jest.fn(), clearCookie: jest.fn() };
}

describe('userSession', () => {
	describe('readCookie', () => {
		it('reads one cookie by its exact name', () => {
			const header = 'bible_is_theme=paper; dbp_user_token=abc; x_dbp_user_token=no';
			expect(readCookie(header, 'dbp_user_token')).toBe('abc');
			expect(readCookie(header, 'bible_is_theme')).toBe('paper');
			expect(readCookie(header, 'missing')).toBe('');
		});

		it('reads nothing from an empty or missing header', () => {
			expect(readCookie('', 'dbp_user_token')).toBe('');
			expect(readCookie(undefined, 'dbp_user_token')).toBe('');
		});
	});

	describe('readUserToken', () => {
		it('reads a token in the API form', () => {
			expect(readUserToken(`dbp_user_token=${USER_TOKEN}`)).toBe(USER_TOKEN);
		});

		it.each([
			'dbp_user_token=',
			'dbp_user_token=short',
			'dbp_user_token=has space in it and is long enough',
			'dbp_user_token=has%20encoding%20and%20is%20long%20enough',
			`dbp_user_token=${'a'.repeat(256)}`,
			`bible_is_user_token=${USER_TOKEN}`,
		])('ignores %s', (header) => {
			expect(readUserToken(header)).toBe('');
		});
	});

	describe('hasSignedInMarker', () => {
		it('is true only for the marker set to 1', () => {
			expect(hasSignedInMarker('bible_is_signed_in=1')).toBe(true);
			expect(hasSignedInMarker('a=b; bible_is_signed_in=1; c=d')).toBe(true);
			expect(hasSignedInMarker('bible_is_signed_in=0')).toBe(false);
			expect(hasSignedInMarker('bible_is_user_id=123')).toBe(false);
			expect(hasSignedInMarker('')).toBe(false);
		});
	});

	describe('isSocialProvider', () => {
		it('accepts no provider while social sign-in is off', () => {
			expect(SOCIAL_PROVIDERS).toEqual([]);
			[
				'google',
				'facebook',
				'github',
				'bitbucket',
				'Google',
				'google/../x',
				'',
				undefined,
				null,
				1,
			].forEach(
				(provider) => expect(isSocialProvider(provider)).toBe(false),
			);
		});
	});

	describe('session cookies', () => {
		it('sets the token HttpOnly and the marker readable, both Lax and site-wide', () => {
			const res = createResponse();
			expect(startSession(res, USER_TOKEN, { secure: true })).toBe(true);

			expect(res.cookie).toHaveBeenCalledWith('dbp_user_token', USER_TOKEN, {
				httpOnly: true,
				secure: true,
				sameSite: 'lax',
				path: '/',
			});
			expect(res.cookie).toHaveBeenCalledWith('bible_is_signed_in', '1', {
				httpOnly: false,
				secure: true,
				sameSite: 'lax',
				path: '/',
			});
		});

		it('keeps a "stay signed in" session for 90 days', () => {
			expect(
				sessionCookieOptions({ httpOnly: true, secure: true, persistent: true })
					.maxAge,
			).toBe(90 * 24 * 60 * 60 * 1000);
			expect(STAY_SIGNED_IN_MS).toBe(7776000000);
		});

		it('refuses a token not in the API form', () => {
			const res = createResponse();
			expect(startSession(res, 'x; Path=/', { secure: true })).toBe(false);
			expect(startSession(res, undefined, { secure: true })).toBe(false);
			expect(res.cookie).not.toHaveBeenCalled();
		});

		it('clears both cookies on the same path', () => {
			const res = createResponse();
			endSession(res, { secure: true });
			expect(res.clearCookie).toHaveBeenCalledWith(
				'dbp_user_token',
				expect.objectContaining({ httpOnly: true, path: '/' }),
			);
			expect(res.clearCookie).toHaveBeenCalledWith(
				'bible_is_signed_in',
				expect.objectContaining({ httpOnly: false, path: '/' }),
			);
		});
	});
});
