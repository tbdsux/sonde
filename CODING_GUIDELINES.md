# Sonde Coding Guidelines

These rules apply to every app and package (`apps/web`, `apps/worker`, `packages/*`). Most of them are enforced by `eslint.config.mjs` and `tsconfig.base.json`; the rest are review rules. Run `pnpm lint` and `pnpm typecheck` before every commit.

| Rule | Enforced by |
| :--- | :--- |
| Hook rules | `react-hooks/rules-of-hooks`, `react-hooks/exhaustive-deps` (error) |
| Blank lines between logical blocks | `@stylistic/padding-line-between-statements` |
| No `any` | `@typescript-eslint/no-explicit-any` + `strictTypeChecked` preset |
| No unhandled promises | `@typescript-eslint/no-floating-promises`, `no-misused-promises` |
| Flat control flow | `max-depth: 3` |
| No `console.*` | `no-console` (use the `pino` logger) |
| Strict types | `strict`, `noUncheckedIndexedAccess` in `tsconfig.base.json` |
| Everything else below | Code review |

## 1. React hooks

- Never call hooks conditionally, inside loops, or after an early return.
- Custom hooks start with `use` and do one thing.
- Don't use `useEffect` for derived state or event logic. Compute derived values during render, handle mutations in event handlers, and load data with TanStack Router loaders or TanStack Query.

## 2. React Context over prop drilling

- Don't pass a prop through more than **2 component levels** just to reach a nested child.
- Use small, feature-scoped contexts (`MonitorDetailContext`, `DashboardFiltersContext`, TanStack Form's `fieldContext` / `formContext`).
- Pair each context with a hook (`useMonitorDetail()`) that throws when called outside its provider.

## 3. Blank lines between logical blocks

Put an empty line before `if`, `for`, `while`, `switch`, `try` and `return`, after any block, and after a run of `const` / `let` declarations.

```ts
// ❌ No
const user = await getUser(id);
if (!user) {
  throw new ORPCError("NOT_FOUND");
}
if (!user.isActive) {
  throw new ORPCError("FORBIDDEN");
}
return user;

// ✅ Yes
const user = await getUser(id);

if (!user) {
  throw new ORPCError("NOT_FOUND");
}

if (!user.isActive) {
  throw new ORPCError("FORBIDDEN");
}

return user;
```

## 4. Strict type safety

- `strict: true` and `noUncheckedIndexedAccess: true` everywhere. `exactOptionalPropertyTypes` stays off for Radix / shadcn / TanStack Form compatibility.
- No `any`. Use `unknown` and parse it with Zod at every boundary (HTTP input, env, job payloads, DB JSON, external APIs).

## 5. oRPC routers

- One feature per folder, one procedure per file: `src/orpc/routers/[feature]/[action].ts`, aggregated by `routers/[feature]/_route.ts`.
- Every procedure declares a Zod `.input(...)` and returns a plain DTO. Never return raw Drizzle rows, password hashes or encrypted fields.
- Keep procedures thin: validate → authorize → call a domain helper → return the DTO.

## 6. Guard clauses

Prefer early returns over nested `if` / `else`. Nesting deeper than 3 levels fails lint.

## 7. Server / client boundary

- Never import `@sonde/db`, `@sonde/clickhouse`, `@sonde/queue` or server env vars from client components.
- Validate all env vars with Zod at startup.

## 8. Forms

Every form uses `@tanstack/react-form` with the shared context field components and the Zod schema of the oRPC procedure it calls.

## 9. Naming

| What | Style |
| :--- | :--- |
| Files and folders | `kebab-case` (except router files: `$monitorId.tsx`, `_route.ts`, `__root.tsx`) |
| Components and types | `PascalCase` |
| Functions, variables, hooks | `camelCase` |
| Constants | `UPPER_SNAKE_CASE` |

## 10. Async UI states

Every data-fetching view handles loading (skeleton), empty, error (with retry) and populated states.

## 11. Worker reliability (`apps/worker`)

- Every outbound HTTP / TCP / DB call has an explicit timeout. Cap response body reads at 1 MB and close sockets in `finally`.
- Log structured JSON with `pino` and context fields (`monitorId`, `jobId`, `durationMs`, `err`). No `console.*`.
- No floating or misused promises (lint-enforced).

## Shared standards

- **Commits**: Conventional Commits (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`).
- **Secrets**: `.env` is gitignored; keep `.env.example` up to date.
- **Migrations**: additive only. Never edit a Postgres or ClickHouse migration that has already been applied.
