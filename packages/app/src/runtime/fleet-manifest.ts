import { normalizeHostPort } from "@getpaseo/protocol/daemon-endpoints";
import { defaultHostAppearance } from "@/hosts/appearance";
import type { DirectTcpHostConnection, HostProfile } from "@/types/host-connection";

export interface FleetManifestHost {
  serverId: string;
  label: string;
  owner?: string;
  endpoint: string;
  useTls: boolean;
}

export interface FleetManifest {
  version: 1;
  generation?: number;
  generatedAt?: string;
  hosts: FleetManifestHost[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parseFleetManifest(value: unknown): FleetManifest {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.hosts)) {
    throw new Error("Unsupported Paseo fleet manifest");
  }

  const seenServerIds = new Set<string>();
  const seenEndpoints = new Set<string>();
  const hosts = value.hosts.map((entry): FleetManifestHost => {
    if (!isRecord(entry) || "password" in entry) {
      throw new Error("Invalid Paseo fleet host");
    }
    const serverId = typeof entry.serverId === "string" ? entry.serverId.trim() : "";
    const label = typeof entry.label === "string" ? entry.label.trim() : "";
    const endpoint = normalizeHostPort(
      typeof entry.endpoint === "string" ? entry.endpoint.trim() : "",
    );
    const owner = typeof entry.owner === "string" ? entry.owner.trim() : "";
    if (!serverId || !label || entry.useTls !== true) {
      throw new Error("Invalid Paseo fleet host fields");
    }
    if (seenServerIds.has(serverId) || seenEndpoints.has(endpoint)) {
      throw new Error("Duplicate Paseo fleet host");
    }
    seenServerIds.add(serverId);
    seenEndpoints.add(endpoint);
    return {
      serverId,
      label,
      endpoint,
      useTls: true,
      ...(owner ? { owner } : {}),
    };
  });

  return {
    version: 1,
    hosts,
    ...(typeof value.generation === "number" ? { generation: value.generation } : {}),
    ...(typeof value.generatedAt === "string" ? { generatedAt: value.generatedAt } : {}),
  };
}

function directConnectionForHost(
  host: FleetManifestHost,
  matchedProfiles: HostProfile[],
): DirectTcpHostConnection {
  const existing = matchedProfiles
    .flatMap((profile) => profile.connections)
    .find(
      (connection) =>
        connection.type === "directTcp" && normalizeHostPort(connection.endpoint) === host.endpoint,
    );
  return {
    id: `direct:${host.endpoint}`,
    type: "directTcp",
    endpoint: host.endpoint,
    useTls: true,
    ...(existing?.type === "directTcp" && existing.password ? { password: existing.password } : {}),
  };
}

export function reconcileFleetHosts(input: {
  profiles: HostProfile[];
  previousManagedServerIds: Iterable<string>;
  manifest: FleetManifest;
  now?: string;
}): { profiles: HostProfile[]; managedServerIds: string[] } {
  const now = input.now ?? new Date().toISOString();
  const currentManagedIds = new Set(input.manifest.hosts.map((host) => host.serverId));
  const previousManagedIds = new Set(input.previousManagedServerIds);
  let profiles = input.profiles.filter(
    (profile) =>
      !previousManagedIds.has(profile.serverId) || currentManagedIds.has(profile.serverId),
  );

  for (const manifestHost of input.manifest.hosts) {
    const matchingIndexes = profiles.reduce<number[]>((indexes, profile, index) => {
      const matchesEndpoint = profile.connections.some(
        (connection) =>
          connection.type === "directTcp" &&
          normalizeHostPort(connection.endpoint) === manifestHost.endpoint,
      );
      if (profile.serverId === manifestHost.serverId || matchesEndpoint) indexes.push(index);
      return indexes;
    }, []);
    const matchedProfiles = matchingIndexes.map((index) => profiles[index]).filter(Boolean);
    const fleetConnection = directConnectionForHost(manifestHost, matchedProfiles);
    const retainedConnections = matchedProfiles
      .flatMap((profile) => profile.connections)
      .filter((connection) => connection.id !== fleetConnection.id);
    const previous =
      matchedProfiles.find((profile) => profile.serverId === manifestHost.serverId) ??
      matchedProfiles[0];
    const nextProfile: HostProfile = {
      serverId: manifestHost.serverId,
      label: manifestHost.label,
      appearance: previous?.appearance ?? defaultHostAppearance(),
      ...(manifestHost.owner ? { owner: manifestHost.owner } : {}),
      lifecycle: previous?.lifecycle ?? {},
      connections: [...retainedConnections, fleetConnection],
      preferredConnectionId: fleetConnection.id,
      createdAt: previous?.createdAt ?? now,
      updatedAt: now,
    };

    if (matchingIndexes.length === 0) {
      profiles.push(nextProfile);
    } else {
      const firstIndex = matchingIndexes[0] ?? profiles.length;
      const matchingSet = new Set(matchingIndexes);
      profiles = profiles.filter((_profile, index) => !matchingSet.has(index));
      profiles.splice(firstIndex, 0, nextProfile);
    }
  }

  return {
    profiles,
    managedServerIds: [...currentManagedIds].sort(),
  };
}
