import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Components asking for the same data together share one request, and
        // coming back to the tab does not reload everything on screen.
        staleTime: 5_000,
        refetchOnWindowFocus: false,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Start downloading a page when its link is pointed at or touched.
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  return router;
};
