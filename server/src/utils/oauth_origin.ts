// One canonical frontend origin. Preview domains must be configured explicitly;
// arbitrary Referer/cookie values are never trusted as token destinations.
export function oauthOrigin(candidate: string | undefined, configured: string): string | null {
    try {
        const allowed = new URL(configured);
        const target = new URL(candidate || '');
        if (!['http:', 'https:'].includes(allowed.protocol) || allowed.username || allowed.password) return null;
        if (target.username || target.password || target.origin !== allowed.origin) return null;
        return allowed.origin;
    } catch { return null; }
}
