import { runEstimation } from "@/lib/estimator";
import { parseJsonBody, validateScenarioInput } from "@/lib/validation";

export async function POST(request: Request) {
  const parsedBody = await parseJsonBody(request);
  if (!parsedBody.ok) {
    return Response.json(
      { error: parsedBody.error },
      { status: 400 }
    );
  }

  const validation = validateScenarioInput(parsedBody.data);
  if (!validation.ok) {
    return Response.json(
      { error: validation.error, details: validation.details },
      { status: 400 }
    );
  }

  const result = runEstimation(validation.data, new Date().toISOString());

  return Response.json(
    {
      input: validation.data,
      result,
    },
    { status: 200 }
  );
}
