import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const STORAGE_BUCKETS = ['generation-assets', 'videos', 'chat-files'];
const STORAGE_PAGE_SIZE = 1000;
const STORAGE_DELETE_BATCH_SIZE = 100;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/**
 * Delete only objects whose path begins with the authenticated user's UUID.
 * Walk nested folders so Video Studio clip/final files are also removed.
 */
async function deleteUserStorage(
  admin: ReturnType<typeof createClient<any>>,
  bucket: string,
  userId: string,
) {
  const folders = [userId];
  const files: string[] = [];

  while (folders.length > 0) {
    const folder = folders.pop()!;
    let offset = 0;

    while (true) {
      const { data, error } = await admin.storage
        .from(bucket)
        .list(folder, { limit: STORAGE_PAGE_SIZE, offset });

      if (error) throw new Error(`Could not list ${bucket} user files: ${error.message}`);

      for (const entry of data ?? []) {
        const path = `${folder}/${entry.name}`;
        if (entry.id === null) folders.push(path);
        else files.push(path);
      }

      if (!data || data.length < STORAGE_PAGE_SIZE) break;
      offset += data.length;
    }
  }

  for (let index = 0; index < files.length; index += STORAGE_DELETE_BATCH_SIZE) {
    const batch = files.slice(index, index + STORAGE_DELETE_BATCH_SIZE);
    const { error } = await admin.storage.from(bucket).remove(batch);
    if (error) throw new Error(`Could not delete ${bucket} user files: ${error.message}`);
  }

  return files.length;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ success: false, error: 'Authentication required' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey =
      Deno.env.get('SUPABASE_ANON_KEY') ??
      Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
      '';
    const serviceRoleKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
      Deno.env.get('SUPABASE_SECRET_KEY') ??
      '';

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error('Supabase server configuration is missing.');
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return json({ success: false, error: 'Invalid authentication' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Remove all user-scoped stored media before deleting the Auth identity.
    // The chat-files bucket is included only for account-erasure cleanup;
    // Chat application behavior and its database policies are unchanged.
    const deletedFiles: Record<string, number> = {};
    for (const bucket of STORAGE_BUCKETS) {
      deletedFiles[bucket] = await deleteUserStorage(admin, bucket, user.id);
    }

    // Paddle event rows are an idempotency ledger, not the merchant's
    // statutory transaction record. Paddle retains its own transaction record.
    // Delete the local ledger row so its RESTRICT FK cannot block account erasure.
    const { error: paymentLedgerError } = await admin
      .from('paddle_payment_events')
      .delete()
      .eq('user_id', user.id);

    if (paymentLedgerError) throw paymentLedgerError;

    // User-owned relational records reference auth.users with ON DELETE CASCADE.
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw deleteError;

    return json({ success: true, deletedFiles });
  } catch (error) {
    console.error('Delete account error:', error);
    return json({
      success: false,
      error: 'Account deletion could not be completed. Please try again or contact privacy support.',
    }, 500);
  }
});
