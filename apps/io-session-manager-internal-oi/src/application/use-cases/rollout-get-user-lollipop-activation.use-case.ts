import type {
  FiscalCode,
  GenericError,
  NotFoundError,
  UseCase,
} from "@pagopa/hexagonal-core";
import type {
  LollipopActivation,
  LollipopActivationPort,
} from "@pagopa/io-auth-n-identity-session";

export type RolloutGetUserLollipopActivationUseCase = UseCase<
  { fiscalCode: FiscalCode },
  Pick<LollipopActivation, "assertionRef">,
  GenericError | NotFoundError
>;

type RolloutGetUserLollipopActivationDeps = {
  lollipopActivationPort: Pick<LollipopActivationPort, "getByFiscalCode">;
};

export const makeRolloutGetUserLollipopActivationUseCase =
  (
    deps: RolloutGetUserLollipopActivationDeps,
  ): RolloutGetUserLollipopActivationUseCase =>
  async ({ fiscalCode }) =>
    (await deps.lollipopActivationPort.getByFiscalCode(fiscalCode)).map(
      ({ assertionRef }) => ({ assertionRef }),
    );
