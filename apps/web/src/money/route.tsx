import { createRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { RouteLoading } from "@/routes/route-loading";
import { workspaceRoute } from "@/routes/workspace-route";

// The /money route (fork-owned add-on, docs/fork-money-tracker.md), kept out of
// router-tree.tsx so that file only gains an import and one entry in the route
// list. The page is a lazy chunk, like the health page.

const MoneyPage = lazy(() =>
  import("./money-page").then((module) => ({ default: module.MoneyPage })),
);

function MoneyRoutePage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <MoneyPage />
    </Suspense>
  );
}

export const moneyRoute = createRoute({
  getParentRoute: () => workspaceRoute,
  path: "/money",
  component: MoneyRoutePage,
});
