import { describe, expect, it } from "vitest";
import type { HostProfile } from "@/types/host-connection";
import { defaultHostAppearance } from "@/hosts/appearance";
import { parseFleetManifest, reconcileFleetHosts } from "./fleet-manifest";

function profile(input: {
  serverId: string;
  endpoint: string;
  password?: string;
  label?: string;
}): HostProfile {
  return {
    serverId: input.serverId,
    label: input.label ?? input.serverId,
    appearance: defaultHostAppearance(),
    lifecycle: {},
    connections: [
      {
        id: `direct:${input.endpoint}`,
        type: "directTcp",
        endpoint: input.endpoint,
        useTls: true,
        ...(input.password ? { password: input.password } : {}),
      },
    ],
    preferredConnectionId: `direct:${input.endpoint}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("parseFleetManifest", () => {
  it("accepts a password-free v1 manifest", () => {
    expect(
      parseFleetManifest({
        version: 1,
        generation: 4,
        hosts: [
          {
            serverId: "srv_alice",
            label: "Alice",
            endpoint: "alice.test:443",
            useTls: true,
          },
        ],
      }),
    ).toMatchObject({ version: 1, generation: 4 });
  });

  it("rejects passwords and duplicate endpoints", () => {
    expect(() =>
      parseFleetManifest({
        version: 1,
        hosts: [
          {
            serverId: "srv_alice",
            label: "Alice",
            endpoint: "alice.test:443",
            useTls: true,
            password: "secret",
          },
        ],
      }),
    ).toThrow("Invalid Paseo fleet host");
    expect(() =>
      parseFleetManifest({
        version: 1,
        hosts: [
          {
            serverId: "srv_a",
            label: "A",
            endpoint: "same.test:443",
            useTls: true,
          },
          {
            serverId: "srv_b",
            label: "B",
            endpoint: "same.test:443",
            useTls: true,
          },
        ],
      }),
    ).toThrow("Duplicate Paseo fleet host");
  });
});

describe("reconcileFleetHosts", () => {
  it("keeps locally entered passwords while updating fleet labels", () => {
    const result = reconcileFleetHosts({
      profiles: [
        profile({
          serverId: "srv_alice",
          endpoint: "alice.test:443",
          password: "pw",
        }),
      ],
      previousManagedServerIds: ["srv_alice"],
      manifest: {
        version: 1,
        hosts: [
          {
            serverId: "srv_alice",
            label: "Alice Course",
            endpoint: "alice.test:443",
            useTls: true,
          },
        ],
      },
      now: "2026-08-02T00:00:00.000Z",
    });

    expect(result.profiles).toHaveLength(1);
    expect(result.profiles[0]?.label).toBe("Alice Course");
    expect(result.profiles[0]?.connections[0]).toMatchObject({
      password: "pw",
    });
  });

  it("absorbs a manually added endpoint and removes retired managed hosts", () => {
    const result = reconcileFleetHosts({
      profiles: [
        profile({ serverId: "srv_old", endpoint: "old.test:443" }),
        profile({
          serverId: "manual:alice",
          endpoint: "alice.test:443",
          password: "pw",
        }),
        profile({ serverId: "srv_personal", endpoint: "personal.test:443" }),
      ],
      previousManagedServerIds: ["srv_old"],
      manifest: {
        version: 1,
        hosts: [
          {
            serverId: "srv_alice",
            label: "Alice",
            endpoint: "alice.test:443",
            useTls: true,
          },
        ],
      },
    });

    expect(result.profiles.map((entry) => entry.serverId).sort()).toEqual([
      "srv_alice",
      "srv_personal",
    ]);
    expect(
      result.profiles.find((entry) => entry.serverId === "srv_alice")?.connections[0],
    ).toMatchObject({ password: "pw" });
  });
});

describe("fleet manifest owner", () => {
  const manifest = (extra: Record<string, unknown>) => ({
    version: 1,
    hosts: [
      {
        serverId: "srv_a",
        label: "paseo-worker-01",
        endpoint: "a.gadder.live:443",
        useTls: true,
        ...extra,
      },
    ],
  });

  it("parses owner when present", () => {
    expect(parseFleetManifest(manifest({ owner: "jialin@meetquinn.ai" })).hosts[0].owner).toBe(
      "jialin@meetquinn.ai",
    );
  });

  it("omits owner when absent", () => {
    expect(parseFleetManifest(manifest({})).hosts[0].owner).toBeUndefined();
  });

  it("omits owner when empty or blank", () => {
    expect(parseFleetManifest(manifest({ owner: "   " })).hosts[0].owner).toBeUndefined();
  });

  it("ignores a non-string owner rather than throwing", () => {
    expect(parseFleetManifest(manifest({ owner: 42 })).hosts[0].owner).toBeUndefined();
  });

  it("carries owner onto the reconciled profile", () => {
    const { profiles } = reconcileFleetHosts({
      profiles: [],
      previousManagedServerIds: [],
      manifest: parseFleetManifest(manifest({ owner: "bo@lunapark.com" })),
      now: "2026-08-03T00:00:00.000Z",
    });
    expect(profiles[0].owner).toBe("bo@lunapark.com");
  });
});
