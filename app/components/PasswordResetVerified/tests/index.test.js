import React from 'react';
import { render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import PasswordResetVerified from '..';

const props = {
	sendPasswordReset: jest.fn(),
	openPopup: jest.fn(),
	popupOpen: false,
	popupCoords: { x: 0, y: 0 },
};

const renderForm = (extra = {}) =>
	render(
		<IntlProvider locale={'en'}>
			<PasswordResetVerified {...props} {...extra} />
		</IntlProvider>,
	);

describe('<PasswordResetVerified /> error message', () => {
	it('shows why setting the new password failed, as plain text', () => {
		const { container } = renderForm({
			errorMessage: 'The token is not valid. <b>Try again</b>',
		});
		const shown = container.querySelectorAll('form > .signup-error-message');

		expect(shown).toHaveLength(1);
		expect(shown[0].textContent).toBe(
			'The token is not valid. <b>Try again</b>',
		);
		expect(shown[0].querySelector('b')).toBeNull();
	});

	it('shows nothing extra without a message', () => {
		const { container } = renderForm({ errorMessage: '' });

		expect(container.querySelector('.signup-error-message')).toBeNull();
	});
});
