'use server';

import { ID } from 'node-appwrite';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import type { Plaid } from 'plaid';
import { createAdminClient, createSessionClient } from '../appwrite';
import { plaidClient } from '../plaid';
import { parseStringify } from '../utils';

export const signIn = async ({ email, password }: signInProps) => {
  try {
    const { account } = await createAdminClient();

    const response = await account.createEmailPasswordSession({
      email,
      password,
    });

    const cookieStore = await cookies();
    cookieStore.set('appwrite-session', response.secret, {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: true,
    });

    return parseStringify(response);
  } catch (error) {
    console.error('Error', error);
    return null;
  }
};

export const signUp = async (userData: SignUpParams) => {
  const { email, password, firstName, lastName } = userData;

  try {
    const { account } = await createAdminClient();

    const newUserAccount = await account.create({
      userId: ID.unique(),
      email,
      password,
      name: `${firstName} ${lastName}`,
    });

    const session = await account.createEmailPasswordSession({
      email,
      password,
    });

    const cookieStore = await cookies();
    cookieStore.set('appwrite-session', session.secret, {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: true,
    });

    return parseStringify(newUserAccount);
  } catch (error) {
    console.error('Error', error);
    return null;
  }
};

export async function getLoggedInUser() {
  try {
    const { account } = await createSessionClient();
    const user = await account.get();

    return parseStringify(user);
  } catch {
    return null;
  }
}

export const logoutAccount = async () => {
  try {
    const { account } = await createSessionClient();

    const cookieStore = await cookies();
    cookieStore.delete('appwrite-session');

    await account.deleteSession({ sessionId: 'current' });
    return true;
  } catch {
    return null;
  }
};

export const createLinkToken = async (user: User) => {
  try {
    const tokenParams: Plaid.LinkTokenCreateRequest = {
      user: {
        client_user_id: user.$id,
      },
      client_name: user.name || `${user.firstName} ${user.lastName}`,
      products: ['auth'],
      language: 'en',
      country_codes: ['US'],
    };

    const response = await plaidClient.link.createToken(tokenParams);

    return parseStringify({ linkToken: response.link_token });
  } catch (error) {
    console.log(error);
  }
};

export const exchangePublicToken = async ({
  publicToken,
  user,
}: exchangePublicTokenProps) => {
  try {
    // Exchange public token for access token and item ID
    const response = await plaidClient.item.exchangePublicToken({
      public_token: publicToken,
    });

    const accessToken = response.access_token;
    const itemId = response.item_id;

    // Get account information from Plaid using the access token
    const accountsResponse = await plaidClient.accounts.get({
      access_token: accessToken,
    });

    const accountData = accountsResponse.accounts[0];

    // Create a processor token for Dwolla using the access token and account ID
    const request: Plaid.ProcessorTokenCreateRequest = {
      access_token: accessToken,
      account_id: accountData.account_id,
      processor: 'dwolla',
    };

    const processorTokenResponse = await plaidClient.processor.createToken(
      request
    );
    const processorToken = processorTokenResponse.processor_token;

    // Next step: create funding source URL via Dwolla (addFundingSource)
    // and save the bank account document to Appwrite (createBankAccount).
    void user;
    void itemId;
    void processorToken;

    revalidatePath('/');

    return parseStringify({
      publicTokenExchange: 'complete',
    });
  } catch (error) {
    console.error('An error occurred while creating exchanging token:', error);
  }
};
