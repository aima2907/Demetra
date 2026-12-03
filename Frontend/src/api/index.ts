import { ENV_CONFIG } from '../config';
import { mockClient } from './mockClient';
import { realClient } from './realClient';
import type { AwdApiClient } from './types';

export const apiClient: AwdApiClient = ENV_CONFIG.USE_MOCK ? mockClient : realClient;
export { mockClient, realClient };
export type { AwdApiClient };
