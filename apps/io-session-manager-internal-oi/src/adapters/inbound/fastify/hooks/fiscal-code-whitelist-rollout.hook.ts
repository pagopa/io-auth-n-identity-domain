import {
  type FiscalCode,
  FiscalCodeSchema,
  GenericError,
  ValidationError,
} from "@pagopa/hexagonal-core";
import { sendErrorResponse } from "@pagopa/hexagonal-fastify";
import type { FastifyReply, FastifyRequest } from "fastify";
import { err, ok, type Result } from "neverthrow";
import type { z } from "zod";

import type { LegacySessionManagerInternalError } from "../../../../domain/ports/outbound/legacy-session-manager-internal.port.js";

type SuccessStatus = 200 | 204;
const DEFAULT_SUCCESS_STATUS: SuccessStatus = 200;

type LegacyRouteResult<Output> = Result<
  Output,
  LegacySessionManagerInternalError
>;

type RouteWithBody<Body, Output> = (
  fiscalCode: FiscalCode,
  body: Body,
) => Promise<LegacyRouteResult<Output>>;

type RouteWithoutBody<Output> = (
  fiscalCode: FiscalCode,
) => Promise<LegacyRouteResult<Output>>;

type FiscalCodeRoute<Body, Output> = {
  successStatus?: SuccessStatus;
} & (
  | {
      bodySchema: z.ZodType<Body>;
      route: RouteWithBody<Body, Output>;
    }
  | {
      bodySchema?: never;
      route: RouteWithoutBody<Output>;
    }
);

/**
 * Extracts the fiscal code from the request parameters.
 * @param request - The Fastify request object containing route parameters.
 * @returns The parsed fiscal code, or a ValidationError if missing or invalid.
 */
const getFiscalCodeFromRequest = (
  request: FastifyRequest,
): Result<FiscalCode, ValidationError> => {
  const params = request.params;
  if (
    typeof params !== "object" ||
    params === null ||
    !("fiscalCode" in params)
  ) {
    return err(new ValidationError("Missing fiscal code"));
  }
  const fiscalCodeResult = FiscalCodeSchema.safeParse(params.fiscalCode);
  if (!fiscalCodeResult.success) {
    return err(new ValidationError(fiscalCodeResult.error.message));
  }
  return ok(fiscalCodeResult.data);
};

/**
 * Creates per-route preHandler hooks for the fiscal-code rollout.
 *
 * Whitelisted users continue to the OI handler. Other users are handled by
 * the awaited legacy callback. Sending and returning the reply prevents the
 * OI handler from running on both legacy success and failure.
 *
 * @param fiscalCodes - Users enabled for OI; an empty list delegates all users.
 * @returns A hook factory taking a legacy callback, an optional body schema,
 * and its success status (200 by default, or 204 for a bodyless response).
 * Body validation runs only for legacy requests; OI handlers validate their own.
 *
 * Errors use the shared Problem JSON mapper, not the original upstream response.
 * Register each hook and its route in the same isolated Fastify scope.
 */
export const createFiscalCodeWhitelistRolloutHook =
  (fiscalCodes: ReadonlyArray<FiscalCode>) =>
  <Body, Output>(options: FiscalCodeRoute<Body, Output>) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    const fiscalCodeResult = getFiscalCodeFromRequest(request);
    if (fiscalCodeResult.isErr()) {
      return sendErrorResponse(reply, fiscalCodeResult.error);
    }
    const fiscalCode = fiscalCodeResult.value;

    if (fiscalCodes.includes(fiscalCode)) {
      return;
    }

    let body: Body | undefined;
    if (options.bodySchema) {
      const parsed = options.bodySchema.safeParse(request.body);
      if (!parsed.success) {
        return sendErrorResponse(
          reply,
          new ValidationError("Missing or invalid body"),
        );
      }
      body = parsed.data;
    }

    let result: LegacyRouteResult<Output>;
    try {
      result = options.bodySchema
        ? await options.route(fiscalCode, body!)
        : await options.route(fiscalCode);
    } catch (error) {
      const requestError = new GenericError(
        "Unexpected failure calling legacy Session Manager Internal",
      );
      requestError.cause = error;
      return sendErrorResponse(reply, requestError);
    }

    if (result.isErr()) {
      return sendErrorResponse(reply, result.error);
    }

    switch (options.successStatus ?? DEFAULT_SUCCESS_STATUS) {
      case 204:
        return reply.code(204).send();
      case 200:
        return reply.code(200).send(result.value);
      default:
        return sendErrorResponse(
          reply,
          new GenericError(
            `Unexpected success status: ${options.successStatus ?? DEFAULT_SUCCESS_STATUS}`,
          ),
        );
    }
  };
