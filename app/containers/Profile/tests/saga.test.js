import { call, put, takeLatest } from 'redux-saga/effects';
import apiProxy from '../../../utils/apiProxy';
import defaultSaga, {
	sendLoginForm,
	sendResetPassword,
	signOut,
	socialMediaLogin,
} from '../saga';
import { LOG_OUT, LOGIN_ERROR, USER_LOGGED_IN } from '../constants';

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
});
