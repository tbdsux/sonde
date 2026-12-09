// SSRF guard: resolve first, refuse blocked addresses, then connect to exactly the checked address.
import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import { BlockList, isIP } from "node:net";

// Cloud metadata endpoints: blocked even when private probes are allowed.
const METADATA = new BlockList();

// AWS/GCP/Azure, AWS ECS task credentials (.2) and EKS pod identity (.23), Alibaba, Oracle.
for (const address of ["169.254.169.254", "169.254.170.2", "169.254.170.23", "100.100.100.200", "192.0.0.192"]) {
  METADATA.addAddress(address, "ipv4");
}

METADATA.addAddress("fd00:ec2::254", "ipv6");

const PRIVATE = new BlockList();
const PRIVATE_V4: [string, number][] = [
  ["0.0.0.0", 8], // "this network": 0.0.0.0 reaches localhost on Linux
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["192.0.0.0", 24], // IETF protocol assignments
  ["198.18.0.0", 15], // benchmarking
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, and broadcast
];
const PRIVATE_V6: [string, number][] = [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64: embeds an IPv4 address, private ones included
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["fec0::", 10], // deprecated site-local
  ["ff00::", 8], // multicast
];

for (const [network, prefix] of PRIVATE_V4) {
  PRIVATE.addSubnet(network, prefix, "ipv4");
}

for (const [network, prefix] of PRIVATE_V6) {
  PRIVATE.addSubnet(network, prefix, "ipv6");
}

export class SsrfBlockedError extends Error {}

// BlockList also matches IPv4-mapped IPv6 (::ffff:127.0.0.1) against the IPv4 rules.
export function isBlockedAddress(address: string, allowPrivate: boolean) {
  const family = isIP(address) === 6 ? "ipv6" : "ipv4";

  return METADATA.check(address, family) || (!allowPrivate && PRIVATE.check(address, family));
}

// Every resolved address must pass, so a host can't hide a private address behind a public one.
export async function resolveTarget(hostname: string, allowPrivate: boolean): Promise<LookupAddress> {
  const host = hostname.replace(/^\[(.*)\]$/, "$1");
  const addresses = await lookup(host, { all: true });
  const blocked = addresses.find((entry) => isBlockedAddress(entry.address, allowPrivate));

  if (blocked) {
    throw new SsrfBlockedError(`${host} resolves to blocked address ${blocked.address}`);
  }

  const [first] = addresses;

  if (!first) {
    throw Object.assign(new Error(`${host} did not resolve`), { code: "ENOTFOUND" });
  }

  return first;
}

// A `lookup` for http.request / net.connect that skips DNS and returns the address resolveTarget checked.
export function pinnedLookup(target: LookupAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [target]);

      return;
    }

    callback(null, target.address, target.family);
  };
}
