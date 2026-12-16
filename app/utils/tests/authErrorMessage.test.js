import authErrorMessage, {
	API_MESSAGE_WORDS,
	GENERAL_ERROR_MESSAGE,
	NETWORK_ERROR_MESSAGE,
	UNKNOWN_EMAIL_MESSAGE,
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

	it('says plainly that no account has the email on a password reset request', () => {
		const error = answered(404, {
			apiMessage: 'No user for the provided param could be found',
		});

		expect(authErrorMessage(error)).toBe(UNKNOWN_EMAIL_MESSAGE);
		expect(UNKNOWN_EMAIL_MESSAGE).toBe(
			"We couldn't find an account with that email.",
		);
	});

	it.each([
		[404, 'The Roles table has not been populated'],
		[404, 'Project Not found'],
		[401, 'This user needs to be connected with one of your projects.'],
		[
			422,
			'The social provider user id is already taken for an user and social provider ID combination',
		],
	])('shows the general message for the set-up message (%s) %s', (status, text) => {
		expect(authErrorMessage(answered(status, { apiMessage: text }))).toBe(
			GENERAL_ERROR_MESSAGE,
		);
	});

	it.each([
		['project_id', 'The project id field is required.'],
		['project_id', 'The selected project id is invalid.'],
		[
			'social_provider_id',
			'The social provider id field is required when social provider user id is present.',
		],
	])(
		'shows only the general message when a field message (%s) is a set-up one',
		(field, text) => {
			const error = answered(422, {
				apiMessage: {
					email: ['The email has already been taken.'],
					[field]: [text],
				},
			});

			expect(authErrorMessage(error)).toBe(GENERAL_ERROR_MESSAGE);
		},
	);

	it('maps every listed text to the unknown-email or the general message', () => {
		API_MESSAGE_WORDS.forEach((words) => {
			expect([UNKNOWN_EMAIL_MESSAGE, GENERAL_ERROR_MESSAGE]).toContain(words);
		});
		expect(API_MESSAGE_WORDS.size).toBe(8);
	});

	it.each([
		['a field message', { password: ['The password must be at least 8 characters.'] }],
		['a sign-in refusal', 'These credentials do not match our records.'],
		['an expired reset link', { token_id: ['The selected token id is invalid.'] }],
		['a near match', 'Project Not found here'],
		['a name the map has as a key', 'constructor'],
	])("passes the API's other text through as it is: %s", (label, apiMessage) => {
		const expected =
			typeof apiMessage === 'string'
				? apiMessage
				: Object.values(apiMessage)[0][0];

		expect(authErrorMessage(answered(422, { apiMessage }))).toBe(expected);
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
