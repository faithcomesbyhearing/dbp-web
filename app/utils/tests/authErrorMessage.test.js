import authErrorMessage, {
	GENERAL_ERROR_MESSAGE,
	NETWORK_ERROR_MESSAGE,
} from '../authErrorMessage';

function answered(status, data) {
	const error = new Error(`Request failed with status code ${status}`);
	error.request = {};
	error.response = { status, data };
	return error;
}

describe('authErrorMessage', () => {
	it("joins the API's field messages", () => {
		const error = answered(422, {
			apiMessage: {
				email: ['The email has already been taken.'],
				password: ['The password must be at least 8 characters.'],
			},
		});

		expect(authErrorMessage(error)).toBe(
			'The email has already been taken. The password must be at least 8 characters.',
		);
	});

	it("uses the API's string message", () => {
		expect(
			authErrorMessage(
				answered(401, { apiMessage: 'These credentials do not match.' }),
			),
		).toBe('These credentials do not match.');
	});

	it('says the server could not be reached when nothing answered', () => {
		const error = new Error('Network Error');
		error.request = {};

		expect(authErrorMessage(error)).toBe(NETWORK_ERROR_MESSAGE);
	});

	it.each([
		['a server error', answered(500, { apiMessage: 'ignored' })],
		['a refusal with no message', answered(422, { message: 'Request failed' })],
		['a refusal with no text', answered(422, { apiMessage: { email: [7] } })],
		['an error that is not a request', new Error('boom')],
		['nothing', undefined],
	])('says something went wrong for %s', (label, error) => {
		expect(authErrorMessage(error)).toBe(GENERAL_ERROR_MESSAGE);
	});
});
