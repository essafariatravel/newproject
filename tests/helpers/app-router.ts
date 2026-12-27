import { createElement, type ReactNode } from "react";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

/** Match the provider installed by Next for static render tests. Rendering
 * should never trigger a navigation, so fail on an unexpected router call. */
const noNavigation = () => { throw new Error("Unexpected navigation during server render"); };
const router: AppRouterInstance = {
  back: noNavigation, forward: noNavigation, refresh: noNavigation,
  push: noNavigation, replace: noNavigation, prefetch: noNavigation,
  bfcacheId: "fixture",
};

export function withAppRouter(node: ReactNode) {
  return createElement(AppRouterContext.Provider, {value:router}, node);
}
