export async function GET() {
  const rawSha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA?.trim();
  const commit = rawSha ? rawSha.slice(0, 7) : "local";

  return Response.json({
    roll_no: "2503201001254",
    problem: 2,
    commit,
  });
}
