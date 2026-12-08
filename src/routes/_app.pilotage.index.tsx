import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/pilotage/")({
  beforeLoad: () => {
    throw redirect({ to: "/pilotage/demandes", replace: true });
  },
});
