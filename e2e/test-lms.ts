// Unit checks for handing in: which addresses the server refuses to call
// (anything inside a network), so a typed school address can't reach
// internal services.
//   npx tsx e2e/test-lms.ts
import { isPrivateAddress } from "../src/lib/lms/private";

let passed = 0;
let failed = 0;
function check(label: string, cond: boolean) {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL  ${label}`);
  }
}
for (const ip of [
  "10.1.2.3",
  "127.0.0.1",
  "169.254.169.254",
  "172.16.0.1",
  "172.31.255.255",
  "192.168.1.1",
  "100.64.0.1",
  "0.0.0.0",
  "::1",
  "fd00::1",
  "fe80::1",
  "::ffff:10.0.0.1",
])
  check(`${ip} is private`, isPrivateAddress(ip));
for (const ip of [
  "93.184.216.34",
  "8.8.8.8",
  "172.32.0.1",
  "2606:4700::1111",
  "::ffff:8.8.8.8",
])
  check(`${ip} is public`, !isPrivateAddress(ip));
console.log(`lms: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
