import React from 'react';
import { render } from '@testing-library/react';
import Login from '../index';

jest.mock(
	'../../../containers/GoogleAuthentication',
	() =>
		function googleAuthenticationMock(props) {
			return (
				<div
					role={'button'}
					id={'google-login'}
					tabIndex={0}
					className={'google'}
					onClick={props.handleSocialLogin}
				>
					Sign in with Google
				</div>
			);
		},
);
jest.mock(
	'../../../containers/FacebookAuthentication',
	() =>
		function facebookAuthenticationMock(props) {
			return (
				<div
					role={'button'}
					id={'facebook-login'}
					tabIndex={0}
					className={'facebook'}
					onClick={props.handleSocialLogin}
				>
					Sign in with Facebook
				</div>
			);
		},
);

const props = {
	sendLoginForm: jest.fn(),
	socialMediaLogin: jest.fn(),
	viewErrorMessage: jest.fn(),
	selectAccountOption: jest.fn(),
	readOauthError: jest.fn(),
	socialLoginLink: 'google',
	oauthErrorMessage: '',
	errorMessage: '',
	activeDriver: 'google',
	oauthError: false,
	errorMessageViewed: false,
};

describe('<Login /> component', () => {
	it('should match snapshot with expected props', () => {
		const { asFragment } = render(<Login {...props} />);
		expect(asFragment()).toMatchSnapshot();
	});

	it('shows no Google or Facebook sign-in while social sign-in is off', () => {
		const { container, queryByText } = render(<Login {...props} />);
		expect(container.querySelector('#google-login')).toBeNull();
		expect(container.querySelector('#facebook-login')).toBeNull();
		expect(queryByText(/Sign in with Google/)).toBeNull();
		expect(queryByText(/Sign in with Facebook/)).toBeNull();
	});

	it('shows the error message it is given', () => {
		const { container } = render(
			<Login
				{...props}
				errorMessage={
					"We couldn't reach the server. Please check your connection and try again."
				}
			/>,
		);
		expect(container.querySelector('.login-error-message').textContent).toBe(
			"We couldn't reach the server. Please check your connection and try again.",
		);
	});

	it('shows no error once it has been seen', () => {
		const { container } = render(
			<Login {...props} errorMessage={'Invalid'} errorMessageViewed />,
		);
		expect(container.querySelector('.login-error-message')).toBeNull();
	});

	it('points Google and Facebook users to the password reset', () => {
		const { container, getByText } = render(<Login {...props} />);
		const note = getByText(/Signed up with Google or Facebook\?/);
		expect(note.textContent).toContain('reset your password');
		// The note sits with the reset link
		expect(
			container.querySelector('.forgot-password .social-sign-in-note'),
		).toBe(note);
		expect(
			container.querySelector('.forgot-password #reset-password-button'),
		).not.toBeNull();
	});
});
