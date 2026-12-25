/** Options accepted by {@link RulixError}. */
export interface RulixErrorOptions {
  /** Stable, machine-readable identifier of the failure. */
  readonly code: string;
  /** Original error that caused this one. */
  readonly cause?: Error;
}

/**
 * Base error for every failure raised by a Rulix package.
 *
 * @example
 * ```ts
 * try {
 *   run();
 * } catch (error) {
 *   if (error instanceof RulixError) {
 *     console.error(error.code, error.message);
 *   }
 * }
 * ```
 */
export class RulixError extends Error {
  override readonly name: string = "RulixError";

  /** Stable, machine-readable identifier of the failure. */
  readonly code: string;

  constructor(message: string, options: RulixErrorOptions) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = options.code;
  }
}
