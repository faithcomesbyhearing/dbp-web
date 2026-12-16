/**
 * The message a sign-in, sign-up or password reset form shows when its
 * request fails. The /api proxy passes on the API's own message for these
 * routes as `apiMessage` (a string, or field names each with a list of
 * strings); see apiProxyMiddleware.js. A few of the API's messages are not
 * written for the person using the form: those are shown in plain words
 * (API_MESSAGE_WORDS); every other message is shown as the API wrote it.
 */

export const NETWORK_ERROR_MESSAGE =
	"We couldn't reach the server. Please check your connection and try again.";
export const GENERAL_ERROR_MESSAGE = 'Something went wrong. Please try again.';
export const UNKNOWN_EMAIL_MESSAGE =
	"We couldn't find an account with that email.";

// The API's exact English text on the sign-in, sign-up and password routes,
// and the words the form shows instead
export const API_MESSAGE_WORDS = new Map([
	// A password reset for an email that has no account
	['No user for the provided param could be found', UNKNOWN_EMAIL_MESSAGE],
	// The site's or the API's set-up, not something the user can fix
	['The Roles table has not been populated', GENERAL_ERROR_MESSAGE],
	['Project Not found', GENERAL_ERROR_MESSAGE],
	['The project id field is required.', GENERAL_ERROR_MESSAGE],
	['The selected project id is invalid.', GENERAL_ERROR_MESSAGE],
	[
		'This user needs to be connected with one of your projects.',
		GENERAL_ERROR_MESSAGE,
	],
	[
		'The social provider id field is required when social provider user id is present.',
		GENERAL_ERROR_MESSAGE,
	],
	[
		'The social provider user id is already taken for an user and social provider ID combination',
		GENERAL_ERROR_MESSAGE,
	],
]);

function apiMessageTexts(apiMessage) {
	if (typeof apiMessage === 'string') {
		return [apiMessage];
	}
	if (apiMessage && typeof apiMessage === 'object') {
		return Object.values(apiMessage)
			.filter(Array.isArray)
			.reduce((all, texts) => all.concat(texts), []);
	}
	return [];
}

function apiMessageText(apiMessage) {
	const texts = apiMessageTexts(apiMessage)
		.filter((text) => typeof text === 'string' && text.trim())
		.map((text) => text.trim())
		.map((text) => API_MESSAGE_WORDS.get(text) || text);
	// A set-up message means the request can't work as sent: say only that
	if (texts.includes(GENERAL_ERROR_MESSAGE)) {
		return GENERAL_ERROR_MESSAGE;
	}
	return texts.join(' ');
}

/**
 * @param {Error} error - the error a request threw (an axios error)
 * @returns {string}
 */
export default function authErrorMessage(error) {
	const response = error && error.response;

	if (!response) {
		// A request that got no answer at all
		return error && error.request
			? NETWORK_ERROR_MESSAGE
			: GENERAL_ERROR_MESSAGE;
	}
	if (response.status >= 400 && response.status < 500) {
		const text = apiMessageText(response.data && response.data.apiMessage);
		if (text) {
			return text;
		}
	}
	return GENERAL_ERROR_MESSAGE;
}
