import { randomBytes } from "node:crypto";
import {
  isDatabaseConfigured,
  listScenarios,
  saveScenario,
} from "@/lib/db";
import { runEstimation } from "@/lib/estimator";
import {
  buildDefaultScenarioTitle,
  parseJsonBody,
  validateScenarioInput,
} from "@/lib/validation";

function generateScenarioId(): string {
  return randomBytes(6).toString("base64url");
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        error:
          "Database is not configured. Set DATABASE_URL to list saved scenarios.",
      },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : 50;
  const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;

  try {
    const scenarios = await listScenarios(limit);
    return Response.json({ scenarios }, { status: 200 });
  } catch (error) {
    console.error("[GET /api/scenarios] Database error:", error);
    return Response.json(
      { error: "Failed to load saved scenarios." },
      { status: 500 }
    );
  }
}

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

  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        error:
          "Database is not configured. Set DATABASE_URL to save and share scenarios.",
      },
      { status: 503 }
    );
  }

  const input = validation.data;
  const title = input.title ?? buildDefaultScenarioTitle(input);
  const result = runEstimation(input, new Date().toISOString());
  const id = generateScenarioId();

  try {
    const scenario = await saveScenario({ id, title, input, result });
    return Response.json(
      {
        id: scenario.id,
        url: `/scenario/${scenario.id}`,
        scenario,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/scenarios] Database error:", error);
    return Response.json(
      { error: "Failed to save scenario." },
      { status: 500 }
    );
  }
}
