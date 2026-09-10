export function isRealDatabaseConfigured(): boolean {
    const url = process.env.DATABASE_URL;
    if (!url) return false;
    if (url.includes('YOUR-PROJECT-REF') || url.includes('YOUR-PASSWORD') || url.includes('[') || url.includes(']')) {
        return false;
    }
    return true;
}
