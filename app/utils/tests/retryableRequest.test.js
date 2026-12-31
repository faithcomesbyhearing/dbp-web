import axios from 'axios';
import { getAxiosConfig, retryAxiosCall } from '../retryableRequest';

// No network: every axios call in this file answers at once
jest.mock('axios', () => jest.fn());

describe('getAxiosConfig', () => {
	it('uses one connection agent for all reads', () => {
		const first = getAxiosConfig({ url: 'https://x/a' });
		const second = getAxiosConfig({ url: 'https://y/b', method: 'get' });

		expect(first.httpsAgent).toBeDefined();
		expect(second.httpsAgent).toBe(first.httpsAgent);
	});

	it('sends writes on new connections that close after the answer', () => {
		const read = getAxiosConfig({ url: 'https://x/a' });
		// The proxy passes the method in lower case
		const first = getAxiosConfig({ url: 'https://x/a', method: 'post' });
		const second = getAxiosConfig({ url: 'https://y/b', method: 'PUT' });

		expect(first.httpsAgent).toBeDefined();
		expect(first.httpsAgent).not.toBe(read.httpsAgent);
		expect(first.httpsAgent.keepAlive).toBe(false);
		expect(first.httpsAgent.options.family).toBe(4);
		expect(second.httpsAgent).toBe(first.httpsAgent);
	});

	it('keeps connections for reuse, but closes unused ones before the API does', () => {
		const { httpsAgent, timeout } = getAxiosConfig();

		expect(httpsAgent.keepAlive).toBe(true);
		expect(httpsAgent.options.family).toBe(4);
		expect(httpsAgent.options.timeout).toBeGreaterThan(0);
		expect(httpsAgent.options.timeout).toBeLessThan(60000);
		expect(httpsAgent.maxFreeSockets).toBe(100);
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

	it('retries a dropped connection on a new one', async () => {
		const dropped = Object.assign(new Error('socket hang up'), {
			code: 'ECONNRESET',
		});
		axios
			.mockRejectedValueOnce(dropped)
			.mockRejectedValueOnce(dropped)
			.mockResolvedValueOnce({ data: 'ok' });

		const answer = retryAxiosCall({ url: 'https://x/a' });
		await jest.advanceTimersByTimeAsync(2000 + 4000);

		await expect(answer).resolves.toEqual({ data: 'ok' });
		expect(axios).toHaveBeenCalledTimes(3);
		const agents = axios.mock.calls.map(([config]) => config.httpsAgent);
		expect(agents[0].keepAlive).toBe(true);
		expect(agents[1].keepAlive).toBe(false);
		expect(agents[2].keepAlive).toBe(false);
	});
});
