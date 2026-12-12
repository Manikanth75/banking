import { PlaidClient, PlaidEnvironment } from 'plaid';

export const plaidClient = new PlaidClient({
  environment: PlaidEnvironment.Sandbox,
  clientId: process.env.PLAID_CLIENT_ID,
  secret: process.env.PLAID_SECRET,
});
