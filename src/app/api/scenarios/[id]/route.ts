import {
  deleteScenario,
  getScenarioById,
  isDatabaseConfigured,
} from "@/lib/db";

const SCENARIO_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!SCENARIO_ID_PATTERN.test(id)) {
    return Response.json(
      { error: "Invalid scenario ID." },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        error:
          "Database is not configured. Set DATABASE_URL to fetch saved scenarios.",
      },
      { status: 503 }
    );
  }

  try {
    const scenario = await getScenarioById(id);
    if (!scenario) {
      return Response.json(
        { error: "Scenario not found." },
        { status: 404 }
      );
    }

    return Response.json(
      {
        scenario,
        url: `/scenario/${scenario.id}`,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[GET /api/scenarios/[id]] Database error:", error);
    return Response.json(
      { error: "Failed to fetch scenario." },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!SCENARIO_ID_PATTERN.test(id)) {
    return Response.json(
      { error: "Invalid scenario ID." },
      { status: 400 }
    );
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        error:
          "Database is not configured. Set DATABASE_URL to delete saved scenarios.",
      },
      { status: 503 }
    );
  }

  try {
    const deleted = await deleteScenario(id);
    if (!deleted) {
      return Response.json(
        { error: "Scenario not found." },
        { status: 404 }
      );
    }

    return Response.json({ deleted: true, id }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/scenarios/[id]] Database error:", error);
    return Response.json(
      { error: "Failed to delete scenario." },
      { status: 500 }
    );
  }
}
