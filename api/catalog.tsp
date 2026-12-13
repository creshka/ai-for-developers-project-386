using TypeSpec.Http;
using TypeSpec.OpenAPI;

namespace Slotly;

model EventType {
  id: Id;
  @minLength(1) title: string;
  @minLength(1) description: string;
  durationMinutes: 15 | 30 | 45 | 60 | 75 | 90 | 105 | 120;
}

@route("/api/event-types")
@get
@operationId("listEventTypes")
op listEventTypes(): EventType[] | InternalError;
