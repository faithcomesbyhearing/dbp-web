import { Buffer } from 'buffer';
import {
	DEFAULT_READING_PATH,
	createSocialCallbackHandler,
} from '../socialSignIn';

// What the API's social callback appends today: base64 of "id,email,name"
const forgedCode = Buffer.from('victim-id,victim@example.com,Some One').toString(
	'base64',
);

function redirectOf(handler, query) {
	const res = { redirect: jest.fn() };
	handler({ query, url: '/oauth' }, res);
	expect(res.redirect).toHaveBeenCalledTimes(1);
	return res.redirect.mock.calls[0];
}

describe('socialSignIn', () => {
	it('opens the reader without signing anyone in from the code', () => {
		const [status, location] = redirectOf(createSocialCallbackHandler(), {
			code: forgedCode,
		});

		expect(status).toBe(302);
		expect(location).toBe(DEFAULT_READING_PATH);
		expect(location).not.toMatch(/user_id|user_email|user_name|victim/);
	});

	it.each([{}, { code: '' }, { code: '%%%' }, { code: ['a', 'b'] }])(
		'opens the reader for any other return: %p',
		(query) => {
			expect(redirectOf(createSocialCallbackHandler(), query)).toEqual([
				302,
				DEFAULT_READING_PATH,
			]);
		},
	);

	it('opens the path it is given', () => {
		expect(
			redirectOf(createSocialCallbackHandler({ redirectPath: '/bible/X/MAT/1' }), {
				code: forgedCode,
			}),
		).toEqual([302, '/bible/X/MAT/1']);
	});
});
