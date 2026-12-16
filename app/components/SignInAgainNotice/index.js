/**
 *
 * SignInAgainNotice
 *
 * Shown once, when a sign-in kept from before the user token is cleared,
 * so the user knows why they were signed out and how to get back in.
 *
 */

import React from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { FormattedMessage } from 'react-intl';
import { toggleProfile } from '../../containers/HomePage/actions';
import { selectAccountOption } from '../../containers/Profile/actions';
import messages from './messages';

export function SignInAgainNotice({ dispatch, isProfileActive, onClose }) {
	const openProfile = (option) => {
		dispatch(selectAccountOption(option));
		if (!isProfileActive) {
			dispatch(toggleProfile());
		}
		onClose();
	};

	return (
		<div className="sign-in-again-notice" role="status">
			<p>
				<FormattedMessage {...messages.signInAgain} />
			</p>
			<p>
				<FormattedMessage {...messages.socialUsers} />
			</p>
			<div className="sign-in-again-actions">
				<button
					type="button"
					className="sign-in-again-link"
					onClick={() => openProfile('login')}
				>
					<FormattedMessage {...messages.signIn} />
				</button>
				<button
					type="button"
					className="sign-in-again-link"
					onClick={() => openProfile('password_reset')}
				>
					<FormattedMessage {...messages.resetPassword} />
				</button>
				<button type="button" className="sign-in-again-close" onClick={onClose}>
					<FormattedMessage {...messages.close} />
				</button>
			</div>
		</div>
	);
}

SignInAgainNotice.propTypes = {
	dispatch: PropTypes.func.isRequired,
	isProfileActive: PropTypes.bool,
	onClose: PropTypes.func.isRequired,
};

const mapStateToProps = (state) => ({
	isProfileActive: !!state?.homepage?.isProfileActive,
});

function mapDispatchToProps(dispatch) {
	return {
		dispatch,
	};
}

export default connect(mapStateToProps, mapDispatchToProps)(SignInAgainNotice);
