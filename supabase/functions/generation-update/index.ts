import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import {
  createClient,
} from "npm:@supabase/supabase-js@2";

const SUPABASE_URL =
  Deno.env.get("SUPABASE_URL") ?? "";

const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get(
    "SUPABASE_SERVICE_ROLE_KEY",
  ) ??
  Deno.env.get(
    "SUPABASE_SECRET_KEY",
  ) ??
  "";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":
    "POST, OPTIONS",
  "Content-Type":
    "application/json",
};

const TERMINAL_STATUSES = [
  "completed",
  "failed",
  "cancelled",
] as const;

const ALL_STATUSES = [
  "queued",
  "processing",
  "completed",
  "failed",
  "cancelled",
] as const;

type GenerationStatus =
  (typeof ALL_STATUSES)[number];

function response(
  body: Record<string, unknown>,
  status = 200,
) {
  return new Response(
    JSON.stringify(body),
    {
      status,
      headers:
        CORS_HEADERS,
    },
  );
}

function getAdminClient(): any {
  if (
    !SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY
  ) {
    throw new Error(
      "Supabase server configuration is missing.",
    );
  }

  return createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

async function requireUser(
  req: Request,
) {
  const authorization =
    req.headers.get(
      "Authorization",
    );

  if (
    !authorization?.startsWith(
      "Bearer ",
    )
  ) {
    return null;
  }

  const token =
    authorization
      .slice(7)
      .trim();

  if (!token) {
    return null;
  }

  const supabase =
    getAdminClient();

  const {
    data,
    error,
  } =
    await supabase.auth.getUser(
      token,
    );

  if (
    error ||
    !data.user
  ) {
    return null;
  }

  return data.user;
}

function isValidStatus(
  value: unknown,
): value is GenerationStatus {
  return (
    typeof value === "string" &&
    ALL_STATUSES.includes(
      value as GenerationStatus,
    )
  );
}

function canTransition(
  current: GenerationStatus,
  next: GenerationStatus,
) {
  if (current === next) {
    return true;
  }

  if (
    TERMINAL_STATUSES.includes(
      current as (typeof TERMINAL_STATUSES)[number],
    )
  ) {
    return false;
  }

  if (current === "queued") {
    return [
      "processing",
      "completed",
      "failed",
      "cancelled",
    ].includes(next);
  }

  if (current === "processing") {
    return [
      "completed",
      "failed",
      "cancelled",
    ].includes(next);
  }

  return false;
}

Deno.serve(
  async (req) => {
    if (
      req.method === "OPTIONS"
    ) {
      return new Response(
        "ok",
        {
          headers:
            CORS_HEADERS,
        },
      );
    }

    if (
      req.method !== "POST"
    ) {
      return response(
        {
          success: false,
          error:
            "Method not allowed.",
        },
        405,
      );
    }

    try {
      const user =
        await requireUser(
          req,
        );

      if (!user) {
        return response(
          {
            success: false,
            error:
              "Authentication required.",
          },
          401,
        );
      }

      const body =
        (await req.json()) as Record<
          string,
          unknown
        >;

      const generationId =
        typeof body.generationId ===
        "string"
          ? body.generationId.trim()
          : "";

      const requestedStatus =
        body.status;
      const action = body.action;

      if (!generationId) {
        return response(
          {
            success: false,
            error:
              "Generation ID is required.",
          },
          400,
        );
      }

      if (
        action !== "recover" &&
        !isValidStatus(
          requestedStatus as GenerationStatus,
        )
      ) {
        return response(
          {
            success: false,
            error:
              "Invalid generation status.",
          },
          400,
        );
      }

      if (
        action !== "recover" &&
        TERMINAL_STATUSES.includes(
          requestedStatus as (typeof TERMINAL_STATUSES)[number],
        )
      ) {
        return response(
          {
            success: false,
            error:
              "Terminal generation status is server-controlled.",
          },
          403,
        );
      }

      const supabase =
        getAdminClient();

      const {
        data: generation,
        error: readError,
      } =
        await supabase
          .from("generation_history")
          .select("*")
          .eq("id", generationId)
          .eq(
            "user_id",
            user.id,
          )
          .maybeSingle();

      if (action === "recover") {
        if (readError) throw readError;
        if (!generation) {
          return response({ success: false, error: "Generation not found." }, 404);
        }

        // Chat remains untouched. Recovery applies to paid non-chat generation types.
        if (generation.type === "chat") {
          return response({ success: false, error: "Chat recovery is not handled by this endpoint." }, 403);
        }

        const staleMinutes =
          generation.type === "video" ? 90 :
          generation.type === "music" ? 10 :
          generation.type === "voice" ? 10 : 10;

        const lastActivity = new Date(
          generation.updated_at ?? generation.started_at ?? generation.created_at,
        ).getTime();
        const stale = Number.isFinite(lastActivity) &&
          Date.now() - lastActivity >= staleMinutes * 60 * 1000;

        if (
          (generation.status === "queued" || generation.status === "processing") &&
          stale
        ) {
          const { data: failed, error: failError } = await supabase
            .from("generation_history")
            .update({
              status: "failed",
              error_message: "Generation timed out or the connection was interrupted. Coins are being refunded.",
              completed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", generationId)
            .eq("user_id", user.id)
            .eq("status", generation.status)
            .select("id,status")
            .maybeSingle();

          if (failError) throw failError;
          if (failed) generation.status = "failed";
        }

        if (generation.status === "completed") {
          return response({ success: true, generationId, status: "completed", refunded: false });
        }

        if (generation.status === "failed" || generation.status === "cancelled") {
          const { data: debit, error: debitError } = await supabase
            .from("coin_transactions")
            .select("amount")
            .eq("user_id", user.id)
            .eq("reference_id", generationId)
            .eq("transaction_type", "debit")
            .eq("reason", "generation")
            .maybeSingle();

          if (debitError) throw debitError;
          if (!debit) {
            return response({ success: true, generationId, status: generation.status, refunded: false, reason: "No generation debit exists." });
          }

          const amount = Math.abs(Number(debit.amount));
          if (!Number.isSafeInteger(amount) || amount <= 0) {
            throw new Error("Original generation charge is invalid; refund was not issued.");
          }

          const { error: refundError } = await (supabase.rpc as any)("change_wallet_balance", {
            p_user_id: user.id,
            p_amount: amount,
            p_transaction_type: "credit",
            p_reason: "refund",
            p_reference_id: generationId,
            p_description: "Automatic refund after failed or interrupted generation",
            p_metadata: { generation_id: generationId, source: "generation-update-recovery" },
          });
          if (refundError) throw refundError;

          return response({ success: true, generationId, status: generation.status, refunded: true, amount });
        }

        return response({
          success: true,
          generationId,
          status: generation.status,
          refunded: false,
          retryAfterSeconds: Math.max(0, staleMinutes * 60 - Math.floor((Date.now() - lastActivity) / 1000)),
        });
      }

      if (readError) {
        throw readError;
      }

      if (!generation) {
        return response(
          {
            success: false,
            error:
              "Generation not found.",
          },
          404,
        );
      }

      const currentStatus =
        generation.status;

      if (
        !isValidStatus(
          currentStatus,
        )
      ) {
        throw new Error(
          "Stored generation status is invalid.",
        );
      }

      if (
        !canTransition(
          currentStatus,
          requestedStatus as GenerationStatus,
        )
      ) {
        return response(
          {
            success: false,
            error:
              `Invalid status transition: ${currentStatus} -> ${String(requestedStatus)}.`,
          },
          409,
        );
      }

      const { data, error } =
        await supabase
          .from("generation_history")
          .update({
            status:
              requestedStatus as GenerationStatus,
            started_at:
              requestedStatus ===
                "processing" &&
              !generation.started_at
                ? new Date().toISOString()
                : generation.started_at,
            updated_at:
              new Date().toISOString(),
          })
          .eq(
            "id",
            generationId,
          )
          .eq(
            "user_id",
            user.id,
          )
          .select()
          .single();

      if (error) {
        throw error;
      }

      return response({
        success: true,
        generationId,
        status:
          data.status,
        generation:
          data,
      });
    } catch (error) {
      console.error(
        "generation-update error:",
        error,
      );

      return response(
        {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "Generation update failed.",
        },
        500,
      );
    }
  },
);
