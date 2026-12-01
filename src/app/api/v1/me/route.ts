import { apiAuth, apiJson } from "@/lib/api/http";

/** Whose token this is: a quick way for the MCP server (or a script) to check its token works. */
export async function GET(request: Request) {
  const user = await apiAuth(request);
  if (user instanceof Response) return user;
  return apiJson({ user: { id: user.id, name: user.name } });
}
