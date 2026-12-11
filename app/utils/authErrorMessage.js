/**
 * The message a sign-in, sign-up or password reset form shows when its
 * request fails. The /api proxy passes on the API's own message for these
 * routes as `apiMessage` (a string, or field names each with a list of
 * strings); see apiProxyMiddleware.js.
 */

export const NETWORK_ERROR_MESSAGE =
	"We couldn't reach the server. Please check your connection and try again.";
export const GENERAL_ERROR_MESSAGE = 'Something went wrong. Please try again.';

function apiMessageText(apiMessage) {
	if (typeof apiMessage === 'string') {
		return apiMessage.trim();
	}
	if (apiMessage && typeof apiMessage === 'object') {
		return Object.values(apiMessage)
			.filter(Array.isArray)
			.reduce((all, texts) => all.concat(texts), [])
			.filter((text) => typeof text === 'string' && text.trim())
			.map((text) => text.trim())
			.join(' ');
	}
	return '';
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
