import { serverEnv } from "@/shared/env";

/**
 * Shared / logging
 * ----------------
 * A tiny structured logger. Business events (order created, payment captured)
 * are logged here, never `console.log` scattered through modules, so the shape
 * of a log line stays consistent and greppable.
 *
 * Development prints a readable line; production prints one JSON object per
 * line, which is what log collectors actually want to parse.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MIN_LEVEL: LogLevel = serverEnv.NODE_ENV === "production" ? "info" : "debug";

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  child(scope: string): Logger;
}

function describeError(value: unknown): LogFields | undefined {
  if (value instanceof Error) {
    return { errorName: value.name, errorMessage: value.message, stack: value.stack };
  }
  if (value === undefined) return undefined;
  return { error: value };
}

function emit(scope: string, level: LogLevel, event: string, fields?: LogFields): void {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[MIN_LEVEL]) return;

  const record = {
    time: new Date().toISOString(),
    level,
    scope,
    event,
    ...fields,
  };

  if (serverEnv.NODE_ENV === "production") {
    const line = JSON.stringify(record);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
    return;
  }

  const { time: _time, level: _level, scope: _scope, event: _event, ...rest } = record;
  const details = Object.keys(rest).length > 0 ? ` ${JSON.stringify(rest)}` : "";
  const prefix = `[${scope}] ${event}`;
  const stack = "stack" in rest ? String((rest as LogFields).stack ?? "") : "";

  if (level === "error") console.error(prefix + details, stack);
  else if (level === "warn") console.warn(prefix + details);
  else console.log(prefix + details);
}

function createScopedLogger(scope: string): Logger {
  return {
    debug: (event, fields) => emit(scope, "debug", event, fields),
    info: (event, fields) => emit(scope, "info", event, fields),
    warn: (event, fields) => emit(scope, "warn", event, fields),
    error: (event, fields) => emit(scope, "error", event, fields),
    child: (childScope) => createScopedLogger(`${scope}:${childScope}`),
  };
}

export const logger = createScopedLogger("app");

/** Normalises a caught value so every `catch` logs the same fields. */
export { describeError };

// --- Standard event names -----------------------------------------------------
// Constants instead of loose strings: a typo becomes a type error, and these
// names are what dashboards and alerts will filter on later.
export const LogEvents = {
  orderCreated: "order.created",
  orderCancelled: "order.cancelled",
  orderStatusChanged: "order.status_changed",
  paymentSessionCreated: "payment.session_created",
  paymentSucceeded: "payment.succeeded",
  paymentFailed: "payment.failed",
  stockRestored: "order.stock_restored",
  seedRun: "catalog.seeded",
} as const;
