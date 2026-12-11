import React from 'react';
import { render } from '@testing-library/react';
import SignUp from '..';

jest.mock('../../../containers/GoogleAuthentication', () => () => null);
jest.mock('../../../containers/FacebookAuthentication', () => () => null);

const props = {
	sendSignupForm: jest.fn(),
	socialMediaLogin: jest.fn(),
	viewErrorMessage: jest.fn(),
	readOauthError: jest.fn(),
	activeDriver: '',
	oauthError: false,
	oauthErrorMessage: '',
	socialLoginLink: '',
	errorMessage: '',
	errorMessageViewed: true,
};

describe('<SignUp /> error message', () => {
	it('shows the reason the sign-up was refused', () => {
		const { container } = render(
			<SignUp
				{...props}
				errorMessageViewed={false}
				errorMessage={'The password must be at least 8 characters.'}
			/>,
		);
		expect(container.querySelector('.signup-error-message').textContent).toBe(
			'The password must be at least 8 characters.',
		);
	});

	it('keeps its earlier text when no reason is given', () => {
		const { container } = render(
			<SignUp {...props} errorMessageViewed={false} />,
		);
		expect(container.querySelector('.signup-error-message').textContent).toBe(
			'This email is already registered with an account. Please try a different email or sign in.',
		);
	});

	it('shows no error once it has been seen', () => {
		const { container } = render(
			<SignUp {...props} errorMessage={'Something went wrong.'} />,
		);
		expect(container.querySelector('.signup-error-message')).toBeNull();
	});
});
