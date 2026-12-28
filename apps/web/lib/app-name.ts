// Brand name, centralized so a future rename touches one place plus .env.
// `||`, not `??`: the image build passes the build arg even when it is unset,
// as an empty string, and an empty name left every title as " | ".
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Camic Health";
