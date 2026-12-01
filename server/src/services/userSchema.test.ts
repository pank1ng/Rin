import { describe, expect, it } from 'vitest';
import Elysia from 'elysia';
import { githubCallbackQuerySchema } from './userSchema';

const app = new Elysia({ aot: false }).get(
    '/callback',
    ({ query }) => query,
    { query: githubCallbackQuerySchema },
);

async function request(query: string) {
    return app.handle(new Request(`http://localhost/callback?${query}`));
}

describe('githubCallbackQuerySchema', () => {
    it('accepts the original GitHub callback parameters', async () => {
        const response = await request('state=test-state&code=test-code');
        expect(response.status).toBe(200);
    });

    it('accepts GitHub issuer identification', async () => {
        const response = await request(
            'state=test-state&code=test-code&iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth',
        );
        expect(response.status).toBe(200);
    });

    it('still rejects unknown callback parameters', async () => {
        const response = await request('state=test-state&code=test-code&unexpected=value');
        expect(response.status).toBe(422);
    });

    it('still requires state and code', async () => {
        const response = await request('state=test-state');
        expect(response.status).toBe(422);
    });
});
