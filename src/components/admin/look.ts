/** The back-office design directions the owner can switch between with ?look=… (shared by server and client code). */
export const LOOKS = ['atelier', 'noir', 'dock'] as const;
export type Look = (typeof LOOKS)[number];
