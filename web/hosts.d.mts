// Types for hosts.mjs.
export declare const ALLOWED_DOMAINS: { hostname: string; protocol: string }[];
export declare function formPostAllowed(headers: { get(name: string): string | null }): boolean;
