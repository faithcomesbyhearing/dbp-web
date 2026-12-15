import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { SignInAgainNotice } from '..';
import { TOGGLE_PROFILE } from '../../../containers/HomePage/constants';
import { SELECT_ACCOUNT_OPTION } from '../../../containers/Profile/constants';

jest.mock('react-intl', () => ({
	FormattedMessage: ({ defaultMessage }) => <span>{defaultMessage}</span>,
	defineMessages: (messages) => messages,
}));

const setup = (isProfileActive = false) => {
	const dispatch = jest.fn();
	const onClose = jest.fn();
	const utils = render(
		<SignInAgainNotice
			dispatch={dispatch}
			isProfileActive={isProfileActive}
			onClose={onClose}
		/>,
	);
	return { dispatch, onClose, ...utils };
};

describe('<SignInAgainNotice /> Component', () => {
	it('tells the user to sign in again, with a way for Google and Facebook users', () => {
		const { getByText } = setup();
		expect(
			getByText("We've improved account security. Please sign in again."),
		).toBeTruthy();
		expect(getByText(/signed in with Google or Facebook/)).toBeTruthy();
	});

	it('opens sign-in and closes the notice', () => {
		const { getByText, dispatch, onClose } = setup();
		fireEvent.click(getByText('Sign in'));
		expect(dispatch).toHaveBeenCalledWith({
			type: SELECT_ACCOUNT_OPTION,
			option: 'login',
		});
		expect(dispatch).toHaveBeenCalledWith({ type: TOGGLE_PROFILE });
		expect(onClose).toHaveBeenCalled();
	});

	it('opens password reset', () => {
		const { getByText, dispatch } = setup();
		fireEvent.click(getByText('Reset your password'));
		expect(dispatch).toHaveBeenCalledWith({
			type: SELECT_ACCOUNT_OPTION,
			option: 'password_reset',
		});
	});

	it('does not close the account panel when it is already open', () => {
		const { getByText, dispatch } = setup(true);
		fireEvent.click(getByText('Sign in'));
		expect(dispatch).not.toHaveBeenCalledWith({ type: TOGGLE_PROFILE });
	});

	it('closes without opening the account panel', () => {
		const { getByText, dispatch, onClose } = setup();
		fireEvent.click(getByText('Close'));
		expect(dispatch).not.toHaveBeenCalled();
		expect(onClose).toHaveBeenCalled();
	});
});
