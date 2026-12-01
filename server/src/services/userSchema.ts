import { t } from 'elysia';

export const githubCallbackQuerySchema = t.Object({
    state: t.String(),
    code: t.String(),
    iss: t.Optional(t.String()),
}, {
    additionalProperties: false,
});
