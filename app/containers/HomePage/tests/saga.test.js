import Router from 'next/router';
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

	// Social sign-in is off: Google and Facebook are refused too
	it.each(['google', 'facebook'])(
		'refuses %s while social sign-in is off, with no request and no cookie',
		(provider) => {
			const gen = createSocialUser({ provider });
			const first = gen.next();

			expect(first.done).toBe(true);
			expect(first.value).toBeUndefined();
			expect(Router.replace).not.toHaveBeenCalled();
			expect(document.cookie).not.toContain('bible_is_provider');
		},
	);
});
