/**
 * Mask the API key and user token query values so a URL is safe to log
 * @param {string} url - The URL to redact
 * @returns {string} - The URL with key and api_token values replaced
 */
function redactUrl(url) {
	return String(url).replace(
		/([?&](?:key|api_token)=)[^&#]*/gi,
		'$1[redacted]',
	);
}

module.exports = {
	redactUrl,
};
