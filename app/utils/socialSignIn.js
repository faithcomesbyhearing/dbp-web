/**
 * The end of a social sign-in (Google or Facebook), on the server
 *
 * The API's social callback sends the browser back to the site with
 * ?code=<base64 of "user id,email,name">. That code is not a credential:
 * anyone can write one for any user, so the site never signs anyone in from
 * it and never copies what it holds into a URL. It also carries no user
 * token, and a session needs one (see userSession.js), so the reader opens
 * signed out. A social sign-in can only finish here once the API's callback
 * hands the server a user token in a form it can verify.
 */

const DEFAULT_READING_PATH = '/bible/ENGESV/MAT/1';

/**
 * Express handler for the social sign-in return (/oauth)
 * @param {object} [options]
 * @param {string} [options.redirectPath] - where the reader opens
 * @returns {function} (req, res)
 */
function createSocialCallbackHandler({
	redirectPath = DEFAULT_READING_PATH,
} = {}) {
	return function socialCallback(req, res) {
		res.redirect(302, redirectPath);
	};
}

module.exports = {
	DEFAULT_READING_PATH,
	createSocialCallbackHandler,
};
