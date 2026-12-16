import React from 'react';
import { render } from '@testing-library/react';
import PasswordReset from '..';

const props = {
	popupOpen: false,
	message: 'Success!',
	openPopup: jest.fn(),
	resetPassword: jest.fn(),
	popupCoords: {
		x: 150,
		y: 150,
	},
};

describe('<PasswordReset /> Component', () => {
	it('Should match the previous snapshot', () => {
		const { asFragment } = render(<PasswordReset {...props} />);
		expect(asFragment()).toMatchSnapshot();
	});

	it('shows the error message in its popup', () => {
		if (!document.getElementById('__next')) {
			const root = document.createElement('div');
			root.id = '__next';
			document.body.appendChild(root);
		}
		render(
			<PasswordReset
				{...props}
				popupOpen
				message={'No user found for this email.'}
			/>,
		);
		expect(document.querySelector('#__next .custom-popup').textContent).toBe(
			'No user found for this email.',
		);
	});
});
