import { call, put, takeLatest } from 'redux-saga/effects';
import apiProxy from '../../../utils/apiProxy';
import defaultSaga, {
	resetPassword,
	sendLoginForm,
	sendResetPassword,
	sendSignUpForm,
	signOut,
	socialMediaLogin,
} from '../saga';
import {
	LOG_OUT,
	LOGIN_ERROR,
	RESET_PASSWORD_ERROR,
	SIGNUP_ERROR,
	USER_LOGGED_IN,
} from '../constants';
import {
	GENERAL_ERROR_MESSAGE,
	NETWORK_ERROR_MESSAGE,
} from '../../../utils/authErrorMessage';

// What apiProxy throws: axios rejects every 4xx and 5xx answer
function refused(status, apiMessage) {
	const error = new Error(`Request failed with status code ${status}`);
	error.request = {};
	error.response = {
		status,
		data: {
			error: 'API proxy error',
			message: error.message,
			...(apiMessage ? { apiMessage } : {}),
		},
	};
	return error;
}

function unreachable() {
	const error = new Error('Network Error');
	error.request = {};
	return error;
}

describe('Profile saga: the forms say why a request failed', () => {
	const signUp = () =>
		sendSignUpForm({
			email: 'reader@example.com',
			password: 'short',
			firstName: 'A',
			lastName: 'B',
			wantsUpdates: false,
		});
	const signIn = () =>
		sendLoginForm({ email: 'reader@example.com', password: 'x', stay: false });
	const resetRequest = () => resetPassword({ email: 'reader@example.com' });
	const newPassword = () =>
		sendResetPassword({
			email: 'reader@example.com',
			password: 'not-a-real-password',
			userAccessToken: 'not-a-real-reset-token',
		});

	it.each([
		['sign-up', signUp, SIGNUP_ERROR, '/users'],
		['sign-in', signIn, LOGIN_ERROR, '/login'],
		[
			'password reset request',
			resetRequest,
			RESET_PASSWORD_ERROR,
			'/users/password/email',
		],
		[
			'new password',
			newPassword,
			RESET_PASSWORD_ERROR,
			'/users/password/reset',
		],
	])(
		'%s: shows the API field messages on a 422',
		(label, start, type, endpoint) => {
			const gen = start();
			expect(gen.next().value.payload.args[0]).toBe(endpoint);

			const error = refused(422, {
				email: ['The email has already been taken.'],
				password: ['The password must be at least 8 characters.'],
			});
			expect(gen.throw(error).value).toEqual(
				put({
					type,
					message:
						'The email has already been taken. The password must be at least 8 characters.',
				}),
			);
		},
	);

	it.each([
		['sign-up', signUp, SIGNUP_ERROR],
		['sign-in', signIn, LOGIN_ERROR],
		['password reset request', resetRequest, RESET_PASSWORD_ERROR],
		['new password', newPassword, RESET_PASSWORD_ERROR],
	])('%s: shows the API string message', (label, start, type) => {
		const gen = start();
		gen.next();

		expect(
			gen.throw(refused(401, 'These credentials do not match.')).value,
		).toEqual(put({ type, message: 'These credentials do not match.' }));
	});

	it.each([
		['sign-up', signUp, SIGNUP_ERROR],
		['sign-in', signIn, LOGIN_ERROR],
		['password reset request', resetRequest, RESET_PASSWORD_ERROR],
		['new password', newPassword, RESET_PASSWORD_ERROR],
	])(
		'%s: says the server could not be reached on a network error',
		(label, start, type) => {
			const gen = start();
			gen.next();

			expect(gen.throw(unreachable()).value).toEqual(
				put({ type, message: NETWORK_ERROR_MESSAGE }),
			);
		},
	);

	it.each([
		['sign-up', signUp, SIGNUP_ERROR],
		['sign-in', signIn, LOGIN_ERROR],
		['password reset request', resetRequest, RESET_PASSWORD_ERROR],
		['new password', newPassword, RESET_PASSWORD_ERROR],
	])('%s: says something went wrong on a 500', (label, start, type) => {
		const gen = start();
		gen.next();

		expect(gen.throw(refused(500)).value).toEqual(
			put({ type, message: GENERAL_ERROR_MESSAGE }),
		);
	});
});

describe('Profile saga: sign-in and sign-out', () => {
	beforeEach(() => {
		localStorage.clear();
		sessionStorage.clear();
	});

	describe('sendLoginForm', () => {
		it('asks the proxy to keep the session when the user stays signed in', () => {
			const gen = sendLoginForm({
				email: 'reader@example.com',
				password: 'not-a-real-password',
				stay: true,
			});
			const effect = gen.next().value;

			expect(effect.payload.fn).toBe(apiProxy.post);
			const [endpoint, options, params] = effect.payload.args;
			expect(endpoint).toBe('/login');
			expect(options.body.get('email')).toBe('reader@example.com');
			expect(params.stay_signed_in).toBe('true');
		});

		it('sends no stay_signed_in otherwise', () => {
			const gen = sendLoginForm({
				email: 'reader@example.com',
				password: 'not-a-real-password',
				stay: false,
			});
			const [, , params] = gen.next().value.payload.args;

			expect(params.stay_signed_in).toBeUndefined();
		});

		it('keeps only the profile fields in the browser, never a token', () => {
			const gen = sendLoginForm({
				email: 'reader@example.com',
				password: 'not-a-real-password',
				stay: true,
			});
			gen.next();
			// The proxy has already taken the token out of the answer
			const answer = {
				id: 'abc123',
				email: 'reader@example.com',
				name: 'Reader',
				nickname: 'R',
			};
			expect(gen.next(answer).value).toEqual(
				put({ type: USER_LOGGED_IN, userId: 'abc123', userProfile: answer }),
			);
			gen.next();

			expect(localStorage.getItem('bible_is_user_id')).toBe('abc123');
			const stored = JSON.stringify({ ...localStorage, ...sessionStorage });
			expect(stored).not.toContain('api_token');
		});

		it('reports a failed sign-in', () => {
			const gen = sendLoginForm({ email: 'a', password: 'b', stay: false });
			gen.next();

			expect(gen.next({ error: { message: 'Invalid' } }).value).toEqual(
				put({ type: LOGIN_ERROR, message: 'Invalid' }),
			);
		});

		it('says whether the sign-in succeeded', () => {
			const ok = sendLoginForm({ email: 'a', password: 'b', stay: false });
			ok.next();
			ok.next({ id: 'abc123', email: 'a' });
			expect(ok.next()).toEqual({ done: true, value: true });

			const refusedAnswer = sendLoginForm({
				email: 'a',
				password: 'b',
				stay: false,
			});
			refusedAnswer.next();
			refusedAnswer.next({ error: { message: 'Invalid' } });
			expect(refusedAnswer.next()).toEqual({ done: true, value: false });

			const thrown = sendLoginForm({ email: 'a', password: 'b', stay: false });
			thrown.next();
			thrown.throw(refused(401, 'Invalid'));
			expect(thrown.next()).toEqual({ done: true, value: false });
		});
	});

	describe('signOut', () => {
		it('asks the proxy to revoke the token and clear the cookies', () => {
			const gen = signOut();

			expect(gen.next().value).toEqual(call(apiProxy.post, '/logout'));
			expect(gen.next().done).toBe(true);
		});

		it('does not fail when the request fails', () => {
			const gen = signOut();
			gen.next();

			expect(gen.throw(new Error('offline')).done).toBe(true);
		});

		it('runs on every LOG_OUT', () => {
			const effects = defaultSaga().next().value.payload;

			expect(effects).toContainEqual(takeLatest(LOG_OUT, signOut));
		});
	});
});

describe('Profile saga: socialMediaLogin', () => {
	it.each(['github', 'bitbucket', 'Facebook', '../users', '', undefined])(
		'refuses provider %p before any request',
		(driver) => {
			expect(socialMediaLogin({ driver }).next().done).toBe(true);
		},
	);

	// Social sign-in is off: Google and Facebook are refused too
	it.each(['google', 'facebook'])(
		'refuses %s while social sign-in is off, before any request',
		(driver) => {
			const first = socialMediaLogin({ driver }).next();

			expect(first.done).toBe(true);
			expect(first.value).toBeUndefined();
		},
	);
});

describe('Profile saga: sendResetPassword', () => {
	it('signs in with the new password, so the session gets a user token', () => {
		const gen = sendResetPassword({
			email: 'reader@example.com',
			password: 'not-a-real-password',
			userAccessToken: 'reset-id',
		});
		const effect = gen.next().value;
		expect(effect.payload.fn).toBe(apiProxy.post);
		expect(effect.payload.args[0]).toBe('/users/password/reset');

		// The API's answer to a reset: the user, without a token
		expect(
			gen.next({ id: 'abc123', email: 'reader@example.com', name: 'R' }).value,
		).toEqual(
			call(sendLoginForm, {
				email: 'reader@example.com',
				password: 'not-a-real-password',
				stay: false,
			}),
		);
	});

	it('no longer marks the user signed in from the reset answer', () => {
		const gen = sendResetPassword({
			email: 'reader@example.com',
			password: 'not-a-real-password',
			userAccessToken: 'reset-id',
		});
		gen.next();
		const next = gen.next({ id: 'abc123', email: 'reader@example.com' }).value;

		expect(next).not.toEqual(
			put({
				type: USER_LOGGED_IN,
				userId: 'abc123',
				userProfile: { id: 'abc123', email: 'reader@example.com' },
			}),
		);
	});

	it('asks the user to sign in, and writes no cookies, when that sign-in fails', () => {
		document.cookie = 'bible_is_email=;path=/;max-age=0';
		const gen = sendResetPassword({
			email: 'reader@example.com',
			password: 'not-a-real-password',
			userAccessToken: 'reset-id',
		});
		gen.next();
		gen.next({ id: 'abc123', email: 'reader@example.com', name: 'R' });

		expect(gen.next(false).value).toEqual(
			put({
				type: RESET_PASSWORD_ERROR,
				message: 'Your password was changed. Please sign in.',
			}),
		);
		expect(gen.next().done).toBe(true);
		expect(document.cookie).not.toContain('bible_is_email=reader');
	});

	it('writes the profile cookies after the sign-in succeeds', () => {
		const gen = sendResetPassword({
			email: 'reader@example.com',
			password: 'not-a-real-password',
			userAccessToken: 'reset-id',
		});
		gen.next();
		gen.next({ id: 'abc123', email: 'reader@example.com', name: 'R' });

		expect(gen.next(true).done).toBe(true);
		expect(document.cookie).toContain('bible_is_email=reader@example.com');
	});
});
