/*
 * SignInAgainNotice Messages
 *
 * This contains all the text for the SignInAgainNotice component.
 */
import { defineMessages } from 'react-intl';

export default defineMessages({
	signInAgain: {
		id: 'app.components.SignInAgainNotice.signInAgain',
		defaultMessage: "We've improved account security. Please sign in again.",
	},
	socialUsers: {
		id: 'app.components.SignInAgainNotice.socialUsers',
		defaultMessage:
			'If you signed in with Google or Facebook, reset your password to sign in with your email.',
	},
	signIn: {
		id: 'app.components.SignInAgainNotice.signIn',
		defaultMessage: 'Sign in',
	},
	resetPassword: {
		id: 'app.components.SignInAgainNotice.resetPassword',
		defaultMessage: 'Reset your password',
	},
	close: {
		id: 'app.components.SignInAgainNotice.close',
		defaultMessage: 'Close',
	},
});
