import axios from 'axios';
import {
	CACHE_MAX_SIZE,
	clearCache,
	serverCachedFetch,
} from '../serverCachedFetch';

// No network: every axios call in this file answers at once
jest.mock('axios', () => jest.fn());

const axiosResponse = (data) => ({
	status: 200,
	statusText: 'OK',
	headers: { 'content-type': 'application/json' },
	data,
	config: { httpsAgent: {} },
	request: { socket: {} },
});

describe('serverCachedFetch', () => {
	beforeEach(() => {
		clearCache();
		axios.mockReset();
	});

	it('answers from the cache, with the same parts as the first answer', async () => {
		axios.mockResolvedValue(axiosResponse({ data: [1, 2] }));

		const first = await serverCachedFetch({ url: 'https://x/a' });
		const second = await serverCachedFetch({ url: 'https://x/a' });

		expect(axios).toHaveBeenCalledTimes(1);
		expect(first).toEqual({
			status: 200,
			statusText: 'OK',
			headers: { 'content-type': 'application/json' },
			data: { data: [1, 2] },
		});
		expect(second).toEqual(first);
	});

	it('does not keep the request or its connection', async () => {
		axios.mockResolvedValue(axiosResponse('text'));

		await serverCachedFetch({ url: 'https://x/a' });
		const cached = await serverCachedFetch({ url: 'https://x/a' });

		expect(cached).not.toHaveProperty('request');
		expect(cached).not.toHaveProperty('config');
	});

	it('does not cache when asked not to', async () => {
		axios.mockResolvedValue(axiosResponse({}));

		await serverCachedFetch({ url: 'https://x/a' }, false);
		await serverCachedFetch({ url: 'https://x/a' }, false);

		expect(axios).toHaveBeenCalledTimes(2);
	});

	it('caches an answer without a body', async () => {
		axios.mockResolvedValue(axiosResponse(undefined));

		await serverCachedFetch({ url: 'https://x/a' });
		await serverCachedFetch({ url: 'https://x/a' });

		expect(axios).toHaveBeenCalledTimes(1);
	});

	it('passes on an answer larger than the whole cache, without caching it', async () => {
		const large = 'x'.repeat(CACHE_MAX_SIZE);
		axios.mockResolvedValue(axiosResponse(large));

		const first = await serverCachedFetch({ url: 'https://x/large' });
		await serverCachedFetch({ url: 'https://x/large' });

		expect(first.data).toHaveLength(CACHE_MAX_SIZE);
		expect(axios).toHaveBeenCalledTimes(2);
	});

	it('drops the oldest answers when the total is over the limit', async () => {
		const third = 'x'.repeat(Math.ceil(CACHE_MAX_SIZE / 3));
		axios.mockResolvedValue(axiosResponse(third));

		await serverCachedFetch({ url: 'https://x/1' });
		await serverCachedFetch({ url: 'https://x/2' });
		await serverCachedFetch({ url: 'https://x/3' });
		expect(axios).toHaveBeenCalledTimes(3);

		await serverCachedFetch({ url: 'https://x/3' });
		expect(axios).toHaveBeenCalledTimes(3);
		await serverCachedFetch({ url: 'https://x/1' });
		expect(axios).toHaveBeenCalledTimes(4);
	});
});
