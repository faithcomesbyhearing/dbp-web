import axios from 'axios';
import { getAxiosConfig, retryAxiosCall } from '../retryableRequest';

// No network: every axios call in this file answers at once
jest.mock('axios', () => jest.fn());

describe('getAxiosConfig', () => {
	it('uses one connection agent for every request', () => {
		const first = getAxiosConfig({ url: 'https://x/a' });
		const second = getAxiosConfig({ url: 'https://y/b', method: 'POST' });

		expect(first.httpsAgent).toBeDefined();
		expect(second.httpsAgent).toBe(first.httpsAgent);
	});

	it('keeps connections for reuse, but closes unused ones before the API does', () => {
		const { httpsAgent, timeout } = getAxiosConfig();

		expect(httpsAgent.keepAlive).toBe(true);
		expect(httpsAgent.options.family).toBe(4);
		expect(httpsAgent.options.timeout).toBeLessThan(60000);
		expect(Number.isFinite(httpsAgent.maxFreeSockets)).toBe(true);
		// A slow answer still gets the full 60 seconds
		expect(timeout).toBe(60000);
	});
});

describe('retryAxiosCall', () => {
	beforeEach(() => {
		axios.mockReset();
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('retries a dropped connection on the same agent', async () => {
		const dropped = Object.assign(new Error('socket hang up'), {
			code: 'ECONNRESET',
		});
		axios.mockRejectedValueOnce(dropped).mockResolvedValueOnce({ data: 'ok' });

		const answer = retryAxiosCall({ url: 'https://x/a' });
		await jest.advanceTimersByTimeAsync(2000);

		await expect(answer).resolves.toEqual({ data: 'ok' });
		expect(axios).toHaveBeenCalledTimes(2);
		expect(axios.mock.calls[1][0].httpsAgent).toBe(
			axios.mock.calls[0][0].httpsAgent,
		);
	});
});
