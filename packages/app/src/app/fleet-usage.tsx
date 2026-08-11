import { HostRouteBootstrapBoundary } from "@/components/host-route-bootstrap-boundary";
import { FleetUsageScreen } from "@/screens/fleet-usage-screen";

export default function FleetUsageRoute() {
  return (
    <HostRouteBootstrapBoundary>
      <FleetUsageScreen />
    </HostRouteBootstrapBoundary>
  );
}
