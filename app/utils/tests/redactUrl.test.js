import axios from 'axios';
import { redactUrl } from '../redactUrl';
import { retryAxiosCall } from '../retryableRequest';
import { serverCachedFetch } from '../serverCachedFetch';

// No network: every axios call in this file fails at once
jest.mock('axios', () => jest.fn());

// Made-up values, never real ones
const SYNTH_KEY = 'SYNTHKEY0123';
const SYNTH_TOKEN = 'SYNTHTOKEN0123';

describe('redactUrl', () => {
	it('masks the key and the user token, in any case, and keeps the rest', () => {
		expect(redactUrl('https://x/a?key=SYNTH&b=1&API_TOKEN=T2#h')).toBe(
			'https://x/a?key=[redacted]&b=1&API_TOKEN=[redacted]#h',
		);
		expect(
			redactUrl(`https://x/a?b=1&KEY=${SYNTH_KEY}&api_token=${SYNTH_TOKEN}`),
		).toBe('https://x/a?b=1&KEY=[redacted]&api_token=[redacted]');
	});

	it('leaves a URL without them unchanged, and names that only end in key', () => {
		expect(redactUrl('https://x/bibles?language_code=6414&v=4')).toBe(
			'https://x/bibles?language_code=6414&v=4',
		);
		expect(redactUrl('https://x/a?monkey=1')).toBe('https://x/a?monkey=1');
	});

	it('takes any value', () => {
		expect(redactUrl(undefined)).toBe('undefined');
		expect(redactUrl('')).toBe('');
	});
});

describe('logged URLs carry no key', () => {
	const env = { ...process.env };
	let errorSpy;

	beforeEach(() => {
		const failure = new Error('Request failed');
		failure.code = 'ESYNTHETIC';
		axios.mockReset();
		axios.mockRejectedValue(failure);
		errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
	});

	afterEach(() => {
		process.env = { ...env };
		errorSpy.mockRestore();
	});

	const loggedText = () =>
		errorSpy.mock.calls.map((args) => args.map(String).join(' ')).join('\n');

	it('retryAxiosCall logs the URL without the key (development)', async () => {
		process.env.NODE_ENV = 'development';
		await expect(
			retryAxiosCall({ url: `https://x/a?key=${SYNTH_KEY}&b=1` }, 1),
		).rejects.toThrow('Request failed');

		// Both the attempt and the final error are logged
		expect(errorSpy).toHaveBeenCalledTimes(2);
		expect(loggedText()).not.toContain(SYNTH_KEY);
		expect(loggedText()).toContain('key=[redacted]&b=1');
		// The request itself still goes to the full URL
		expect(axios.mock.calls[0][0].url).toBe(`https://x/a?key=${SYNTH_KEY}&b=1`);
	});

	it('serverCachedFetch logs the URL without the key or token (development)', async () => {
		process.env.NODE_ENV = 'development';
		process.env.APP_ENV = 'development';
		await expect(
			serverCachedFetch(
				{ url: `https://x/a?key=${SYNTH_KEY}&api_token=${SYNTH_TOKEN}` },
				false,
			),
		).rejects.toThrow('Request failed');

		expect(errorSpy).toHaveBeenCalled();
		expect(loggedText()).not.toContain(SYNTH_KEY);
		expect(loggedText()).not.toContain(SYNTH_TOKEN);
	});
});
