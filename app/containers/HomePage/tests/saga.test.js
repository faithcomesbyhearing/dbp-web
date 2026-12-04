import { call } from 'redux-saga/effects';
import Router from 'next/router';
import apiProxy from '../../../utils/apiProxy';
import { createSocialUser } from '../saga';

describe('HomePage saga: createSocialUser', () => {
	// The test setup's next/router mock has no replace: the saga's Router is
	// that same object, so a stand-in is put on it here
	beforeEach(() => {
		Router.replace = jest.fn();
		document.cookie =
			'bible_is_provider=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
	});

	afterAll(() => {
		delete Router.replace;
	});

	it.each(['github', 'bitbucket', 'Google', 'google/../x', '', undefined])(
		'refuses provider %p before any request',
		(provider) => {
			const gen = createSocialUser({ provider });

			expect(gen.next().done).toBe(true);
			expect(Router.replace).not.toHaveBeenCalled();
		},
	);

	it.each(['google', 'facebook'])(
		'starts a %s sign-in and opens the provider page',
		(provider) => {
			const gen = createSocialUser({ provider });
			const effect = gen.next().value;

			expect(effect).toEqual(
				call(apiProxy.get, `/login/${provider}`, expect.any(Object)),
			);
			gen.next({
				data: {
					provider_id: provider,
					redirect_url: 'https://accounts.example.com/o/oauth2/auth?x=1',
				},
			});

			expect(Router.replace).toHaveBeenCalledWith(
				'https://accounts.example.com/o/oauth2/auth?x=1',
			);
		},
	);

	it('no longer keeps the provider in a cookie the browser could change', () => {
		const gen = createSocialUser({ provider: 'google' });
		gen.next();
		gen.next({
			data: {
				provider_id: 'google',
				redirect_url: 'https://accounts.example.com/o/oauth2/auth',
			},
		});

		expect(document.cookie).not.toContain('bible_is_provider');
	});
});
