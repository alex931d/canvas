import { isIP } from "node:net";

/** Addresses inside a network rather than on the public internet (IPv4 and IPv6, and IPv4 written as IPv6). */
const privateV4 = (ip: string) => {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
};
const privateV6 = (ip: string) => {
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateV4(v.slice(7));
  return v === "::1" || v === "::" || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
};

export const isPrivateAddress = (ip: string) =>
  isIP(ip) === 6 ? privateV6(ip) : privateV4(ip);
