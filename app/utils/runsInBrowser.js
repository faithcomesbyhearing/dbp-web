/**
 * Whether the code runs in the browser: false on the server, for example in
 * getInitialProps on a direct page load. In its own module so that tests can
 * stand in for the server.
 * @returns {boolean}
 */
const runsInBrowser = () => typeof window !== 'undefined';

export default runsInBrowser;
